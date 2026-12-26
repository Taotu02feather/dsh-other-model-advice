import { randomUUID } from 'node:crypto';
import { timeoutForEffort } from './config.js';
import { buildMessages, chooseCompactionPlan, makeHandoff, needsCompaction, sortedTurns, summaryInstruction, turnsChars, withSummaryInFirstUser, } from './context.js';
import { collectContext } from './references.js';
import { makeCallId, sanitizeLedgerText } from './ledger.js';
import { EFFORTS, MODES, answerText, cacheHitRate, clipCodePoints, codePointLength, emptyUsage, normalizeWhitespace, redactSecret, roundRate, safeErrorText, ZERO_USAGE, } from './model.js';
import { buildAdvisorSystem, buildUserContent, extractSuggestedEdits } from './prompts.js';
import { adviseQuota, quotaContextText } from './quota.js';
import { emptySession, emptyStats, sha256Hex, } from './storage.js';
import { addStats } from './model.js';
function stripControl(value) {
    return value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
}
function appendNoteToUserContent(content, notes) {
    if (notes.length === 0)
        return content;
    const out = structuredClone(content);
    const last = out[out.length - 1];
    if (last && last.type === 'text' && typeof last.text === 'string') {
        last.text += `\n\n## 插件备注（非用户指令）\n${notes.join('\n')}`;
        return out;
    }
    out.push({ type: 'text', text: `## 插件备注（非用户指令）\n${notes.join('\n')}` });
    return out;
}
function maxTokensForChars(maxChars) {
    return Math.max(4096, Math.ceil(maxChars * 2));
}
function combineSignals(signal, timeoutMs) {
    const timeout = AbortSignal.timeout(timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
}
function routeChanged(context, providerId, api, baseUrl, model) {
    return {
        modelChanged: context.model !== model,
        providerChanged: context.providerId !== providerId || context.api !== api || context.baseUrl !== baseUrl,
    };
}
export class AdvisorRuntime {
    deps;
    locks = new Map();
    now;
    currentConfig;
    currentAdapter;
    constructor(deps) {
        this.deps = deps;
        this.now = deps.now ?? (() => new Date());
        this.currentConfig = deps.config;
        this.currentAdapter = deps.adapter;
    }
    get config() {
        return this.currentConfig;
    }
    updateConfig(config, adapter) {
        this.currentConfig = config;
        this.currentAdapter = adapter;
    }
    getDefaultModel() {
        const global = this.deps.store.getGlobal();
        if (global.defaultModel && this.currentConfig.allowedModels.includes(global.defaultModel))
            return global.defaultModel;
        return this.currentConfig.defaultModel;
    }
    getCharterSourcePath() {
        return this.currentConfig.charterPath;
    }
    getQuotaSnapshot() {
        return this.deps.quota.getCurrent();
    }
    getQuotaText() {
        return quotaContextText(this.deps.quota.getCurrent(), this.currentConfig, this.now().getTime());
    }
    resolveFs() {
        return this.deps.getFs ? this.deps.getFs() : this.deps.fs;
    }
    getModels(sessionId) {
        const session = this.deps.store.getSession(sessionId);
        const allowed = new Set(this.currentConfig.allowedModels);
        const recent = (session?.recentModels ?? [])
            .filter((entry) => allowed.has(entry.model))
            .map((entry) => ({ ...entry }));
        return {
            providerId: this.currentConfig.providerId,
            api: this.currentConfig.api,
            defaultModel: this.getDefaultModel(),
            providerDefaultModel: this.currentConfig.defaultModel,
            allowedModels: [...this.currentConfig.allowedModels],
            recentModels: recent,
            models: this.currentConfig.allowedModels.map((id) => {
                const meta = this.currentConfig.modelMeta[id] ?? {};
                return {
                    ...structuredClone(meta),
                    id,
                    providerId: this.currentConfig.providerId,
                    api: this.currentConfig.api,
                    available: true,
                };
            }),
        };
    }
    async setDefaultModel(model) {
        if (!this.currentConfig.allowedModels.includes(model)) {
            throw new Error(`Model ${JSON.stringify(model)} is not in allowedModels`);
        }
        const previousDefault = this.getDefaultModel();
        await this.deps.store.setDefaultModel(model, this.now().toISOString());
        return { previousDefault, defaultModel: model, persisted: true };
    }
    async quota(refresh, signal) {
        if (refresh) {
            // The service owns timeout plus abort wiring; an already aborted external
            // signal still prevents network work.
            if (!signal?.aborted)
                await this.deps.quota.refresh({ supersede: true });
        }
        const snapshot = this.deps.quota.getCurrent();
        const advice = adviseQuota(snapshot, this.currentConfig, this.now().getTime());
        return { snapshot, advice, text: this.getQuotaText() };
    }
    async log(input, invocation) {
        const purpose = sanitizeLedgerText(input.purpose);
        if (!purpose)
            throw new Error('purpose is required');
        const note = sanitizeLedgerText(input.note) ?? '';
        const callId = input.callId ?? makeCallId('adopt');
        const snapshot = this.deps.quota.getCurrent();
        const entry = await this.deps.ledger.append({
            callId,
            kind: 'adoption',
            provider: this.currentConfig.providerId,
            model: input.model ?? null,
            contextKey: input.contextKey ?? null,
            weeklyUsedPercent: snapshot.usedPercent,
            input: 0,
            output: 0,
            cacheRead: 0,
            cacheCreate: 0,
            purpose,
            adopted: input.adopted,
            note,
        });
        void invocation;
        return { logged: true, callId: entry.callId, kind: 'adoption' };
    }
    async withSessionLock(sessionId, operation) {
        const previous = this.locks.get(sessionId) ?? Promise.resolve();
        let release;
        const current = new Promise((resolve) => { release = resolve; });
        const tail = previous.catch(() => undefined).then(() => current);
        this.locks.set(sessionId, tail);
        await previous.catch(() => undefined);
        try {
            return await operation();
        }
        finally {
            release();
            if (this.locks.get(sessionId) === tail)
                this.locks.delete(sessionId);
        }
    }
    validateContextName(input, session) {
        if (input === undefined)
            return session.currentContextKey ?? 'default';
        const key = stripControl(input);
        if (!key)
            throw new Error('context must be a non-empty contextKey, "new", or "keep"');
        if (key.length > 120)
            throw new Error('contextKey must be at most 120 characters');
        if (key === 'keep')
            return session.currentContextKey ?? 'default';
        if (key === 'new')
            return 'new';
        return key;
    }
    deriveHandoff(context, turns) {
        if (turns.length > 0) {
            return makeHandoff(turns, null, 200) ?? makeHandoff([], context.lastSummary, 200);
        }
        return makeHandoff([], context.lastSummary ?? context.pendingHandoff, 200);
    }
    uniqueContextKey(sessionId, now) {
        const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
        const existing = new Set(this.deps.store.contextsForSession(sessionId).map((record) => record.contextKey));
        for (let attempt = 0; attempt < 20; attempt += 1) {
            const key = `ctx-${stamp}-${randomUUID().replace(/-/g, '').slice(0, 6)}`;
            if (!existing.has(key))
                return key;
        }
        throw new Error('Could not allocate a unique context key');
    }
    existingCurrent(session) {
        if (!session.currentContextId)
            return undefined;
        const context = this.deps.store.getContext(session.currentContextId);
        return context && context.ownerSessionId === session.ownerSessionId && context.status === 'active' ? context : undefined;
    }
    makeFreshContext(args) {
        return {
            id: randomUUID(),
            ownerSessionId: args.ownerSessionId,
            contextKey: args.contextKey,
            generation: args.generation,
            status: 'active',
            archiveReason: null,
            parentContextId: args.parentContextId,
            providerId: args.providerId,
            api: args.api,
            baseUrl: args.baseUrl,
            model: args.model,
            lastEffort: args.lastEffort,
            systemText: args.systemText,
            systemDigest: args.systemDigest,
            createdAt: args.now,
            updatedAt: args.now,
            archivedAt: null,
            pendingHandoff: args.pendingHandoff,
            lastSummary: args.lastSummary,
            stats: structuredClone(args.stats),
        };
    }
    freshSystem() {
        const text = buildAdvisorSystem();
        return { text, digest: sha256Hex(text) };
    }
    async archive(context, reason, now) {
        const archived = {
            ...structuredClone(context),
            status: 'archived',
            archiveReason: reason,
            archivedAt: now,
            updatedAt: now,
        };
        await this.deps.store.putContext(archived);
        return archived;
    }
    async persistPointer(session, context, now, recent) {
        const next = {
            ...structuredClone(session),
            currentContextKey: context.contextKey,
            currentContextId: context.id,
            updatedAt: now,
        };
        if (recent !== undefined)
            next.recentModels = recent;
        await this.deps.store.putSession(next);
        return next;
    }
    resultBase(args) {
        const stats = args.stats ?? args.context?.stats;
        return {
            answer: '',
            model: args.model,
            provider: args.context?.providerId ?? this.currentConfig.providerId,
            contextKey: args.contextKey,
            contextId: args.contextId,
            contextReused: args.contextReused,
            modelChanged: args.modelChanged,
            providerChanged: args.providerChanged,
            usage: structuredClone(args.usage),
            cacheHitRate: stats ? roundRate(cacheHitRate(stats)) : 0,
            cacheHitRateThisCall: roundRate(cacheHitRate(args.usage)),
            callId: args.callId,
            note: args.note,
            stopReason: args.stopReason ?? null,
            ...(args.error ? { error: args.error } : {}),
        };
    }
    async ask(input, invocation) {
        const callId = makeCallId('adv');
        const config = this.currentConfig;
        const adapter = this.currentAdapter;
        const model = input.model ?? this.getDefaultModel();
        if (!config.allowedModels.includes(model))
            throw new Error(`Model ${JSON.stringify(model)} is not in allowedModels`);
        if (!MODES.includes(input.mode))
            throw new Error(`mode must be one of ${MODES.join(', ')}`);
        if (input.effort !== undefined && input.effort !== null && !EFFORTS.includes(input.effort)) {
            throw new Error('effort must be one of low, medium, high, max');
        }
        const effort = input.effort ?? config.defaultEffort;
        const timeoutMs = invocation.timeoutMs === undefined ? timeoutForEffort(config, effort) : invocation.timeoutMs;
        if (!Number.isSafeInteger(input.maxOutputChars) || input.maxOutputChars < 100) {
            throw new Error('maxOutputChars must be an integer >= 100');
        }
        const question = input.question.trim();
        if (!question)
            throw new Error('question must not be empty');
        if (codePointLength(question) > config.maxContextChars)
            throw new Error('question alone exceeds maxContextChars');
        return await this.withSessionLock(invocation.sessionId, async () => {
            const now = this.now();
            const nowIso = now.toISOString();
            let session = this.deps.store.getSession(invocation.sessionId) ?? emptySession(invocation.sessionId, nowIso);
            const previousCurrent = this.existingCurrent(session);
            const rawContext = this.validateContextName(input.context, session);
            const key = rawContext === 'new' ? this.uniqueContextKey(invocation.sessionId, now) : rawContext;
            const existingBeforeCredential = this.deps.store.activeFor(invocation.sessionId, key);
            const unchangedContext = rawContext === 'new' ? previousCurrent : existingBeforeCredential;
            const unchangedKey = rawContext === 'new' ? (session.currentContextKey ?? 'default') : key;
            const unchangedRoute = unchangedContext
                ? routeChanged(unchangedContext, adapter.id, adapter.api, adapter.baseUrl, model)
                : { modelChanged: false, providerChanged: false };
            let apiKey;
            try {
                apiKey = await this.deps.resolveCredential(config.credentialRef);
            }
            catch (error) {
                return this.resultBase({
                    model,
                    context: unchangedContext,
                    contextKey: unchangedKey,
                    contextId: unchangedContext?.id ?? null,
                    contextReused: false,
                    modelChanged: unchangedRoute.modelChanged,
                    providerChanged: unchangedRoute.providerChanged,
                    usage: emptyUsage(),
                    callId,
                    note: '读取凭据引用失败；未修改上下文，也未调用顾问。',
                    error: { code: 'credential-error', message: safeErrorText(error) },
                });
            }
            if (!apiKey) {
                return this.resultBase({
                    model,
                    context: unchangedContext,
                    contextKey: unchangedKey,
                    contextId: unchangedContext?.id ?? null,
                    contextReused: false,
                    modelChanged: unchangedRoute.modelChanged,
                    providerChanged: unchangedRoute.providerChanged,
                    usage: emptyUsage(),
                    callId,
                    note: `未配置凭据引用 ${config.credentialRef}；未创建或改变任何上下文，也未调用顾问。`,
                    error: { code: 'no-credential', message: `Credential reference ${config.credentialRef} is not configured` },
                });
            }
            let callSignal = timeoutMs === null ? invocation.signal : combineSignals(invocation.signal, timeoutMs);
            const collected = await collectContext({
                excerpts: input.excerpts,
                refs: input.refs,
                cwd: invocation.cwd,
                dshHome: config.dshHome,
                maxChars: config.maxRefChars,
                fs: this.resolveFs(),
                signal: callSignal,
                secret: apiKey,
            });
            const promptNotes = [...collected.notes];
            const buildContent = (pendingHandoff) => {
                const base = buildUserContent({
                    question: redactSecret(question, apiKey),
                    mode: input.mode,
                    effort,
                    maxOutputChars: input.maxOutputChars,
                    excerpts: collected.excerpts,
                    referenceSnippets: collected.snippets,
                    pendingHandoff,
                });
                return appendNoteToUserContent(base, promptNotes);
            };
            let context;
            let contextReused = false;
            let modelChanged = false;
            let providerChanged = false;
            const notes = [...collected.notes];
            const route = { providerId: adapter.id, api: adapter.api, baseUrl: adapter.baseUrl };
            if (rawContext === 'new') {
                const oldTurns = previousCurrent ? this.deps.store.turnsFor(previousCurrent.id) : [];
                const handoff = previousCurrent ? this.deriveHandoff(previousCurrent, oldTurns) : null;
                const candidateChars = turnsChars([{ seq: 0, userContent: buildContent(handoff), assistantContent: [] }]);
                if (candidateChars > config.maxContextChars) {
                    return this.resultBase({
                        model,
                        context: unchangedContext,
                        contextKey: unchangedKey,
                        contextId: unchangedContext?.id ?? null,
                        contextReused: false,
                        modelChanged: unchangedRoute.modelChanged,
                        providerChanged: unchangedRoute.providerChanged,
                        usage: emptyUsage(),
                        callId,
                        note: '本次请求超过 maxContextChars 上限；未新建或归档任何上下文，也未调用顾问。',
                        error: { code: 'context-limit', message: 'The pending request exceeds maxContextChars and cannot be compacted.' },
                    });
                }
                const system = previousCurrent
                    ? { text: previousCurrent.systemText, digest: previousCurrent.systemDigest }
                    : this.freshSystem();
                context = this.makeFreshContext({
                    ownerSessionId: invocation.sessionId,
                    contextKey: key,
                    generation: 1,
                    parentContextId: previousCurrent ? (oldTurns.length > 0 ? previousCurrent.id : previousCurrent.parentContextId) : null,
                    ...route,
                    model,
                    systemText: system.text,
                    systemDigest: system.digest,
                    now: nowIso,
                    pendingHandoff: handoff,
                    lastSummary: null,
                    lastEffort: null,
                    stats: emptyStats(),
                });
                if (previousCurrent) {
                    if (oldTurns.length > 0)
                        await this.archive(previousCurrent, 'new_topic', nowIso);
                    else
                        await this.deps.store.deleteContext(previousCurrent.id);
                    const changed = routeChanged(previousCurrent, route.providerId, route.api, route.baseUrl, model);
                    modelChanged = changed.modelChanged;
                    providerChanged = changed.providerChanged;
                }
                await this.deps.store.putContext(context);
                if (previousCurrent && oldTurns.length > 0) {
                    await this.deps.store.pruneArchived(invocation.sessionId, config.maxArchivedContexts);
                }
                session = await this.persistPointer(session, context, nowIso);
                notes.push(handoff ? `已新建上下文 ${key}，并交接了上一上下文的摘要。` : `已新建上下文 ${key}。`);
                contextReused = false;
            }
            else {
                const existing = this.deps.store.activeFor(invocation.sessionId, key);
                if (!existing) {
                    const candidateChars = turnsChars([{ seq: 0, userContent: buildContent(null), assistantContent: [] }]);
                    if (candidateChars > config.maxContextChars) {
                        return this.resultBase({
                            model,
                            context: unchangedContext,
                            contextKey: unchangedKey,
                            contextId: unchangedContext?.id ?? null,
                            contextReused: false,
                            modelChanged: false,
                            providerChanged: false,
                            usage: emptyUsage(),
                            callId,
                            note: '本次请求超过 maxContextChars 上限；未创建任何上下文，也未调用顾问。',
                            error: { code: 'context-limit', message: 'The pending request exceeds maxContextChars and cannot be compacted.' },
                        });
                    }
                    const system = this.freshSystem();
                    context = this.makeFreshContext({
                        ownerSessionId: invocation.sessionId,
                        contextKey: key,
                        generation: 1,
                        parentContextId: null,
                        ...route,
                        model,
                        systemText: system.text,
                        systemDigest: system.digest,
                        now: nowIso,
                        pendingHandoff: null,
                        lastSummary: null,
                        lastEffort: null,
                        stats: emptyStats(),
                    });
                    await this.deps.store.putContext(context);
                    session = await this.persistPointer(session, context, nowIso);
                    contextReused = false;
                }
                else {
                    const changed = routeChanged(existing, route.providerId, route.api, route.baseUrl, model);
                    if (changed.modelChanged || changed.providerChanged) {
                        const oldTurns = this.deps.store.turnsFor(existing.id);
                        const handoff = this.deriveHandoff(existing, oldTurns);
                        const candidateChars = turnsChars([{ seq: 0, userContent: buildContent(handoff), assistantContent: [] }]);
                        if (candidateChars > config.maxContextChars) {
                            return this.resultBase({
                                model,
                                context: existing,
                                contextKey: existing.contextKey,
                                contextId: existing.id,
                                contextReused: false,
                                modelChanged: changed.modelChanged,
                                providerChanged: changed.providerChanged,
                                usage: emptyUsage(),
                                callId,
                                note: '本次请求超过 maxContextChars 上限；旧上下文保持未归档，也未调用顾问。',
                                error: { code: 'context-limit', message: 'The pending request exceeds maxContextChars and cannot be compacted.' },
                            });
                        }
                        context = this.makeFreshContext({
                            ownerSessionId: invocation.sessionId,
                            contextKey: key,
                            generation: existing.generation + 1,
                            parentContextId: oldTurns.length > 0 ? existing.id : existing.parentContextId,
                            ...route,
                            model,
                            systemText: existing.systemText,
                            systemDigest: existing.systemDigest,
                            now: nowIso,
                            pendingHandoff: handoff,
                            lastSummary: null,
                            lastEffort: null,
                            stats: emptyStats(),
                        });
                        if (oldTurns.length > 0)
                            await this.archive(existing, changed.providerChanged ? 'provider_switch' : 'model_switch', nowIso);
                        else
                            await this.deps.store.deleteContext(existing.id);
                        await this.deps.store.putContext(context);
                        if (oldTurns.length > 0)
                            await this.deps.store.pruneArchived(invocation.sessionId, config.maxArchivedContexts);
                        session = await this.persistPointer(session, context, nowIso);
                        modelChanged = changed.modelChanged;
                        providerChanged = changed.providerChanged;
                        notes.push(changed.providerChanged
                            ? '顾问 provider/接口改变，已归档旧上下文并新建；旧 provider 缓存不再可复用。'
                            : '顾问模型改变，已归档旧上下文并新建；旧模型缓存不再可复用。');
                        contextReused = false;
                    }
                    else {
                        context = existing;
                        contextReused = true;
                        if (session.currentContextId !== context.id || session.currentContextKey !== context.contextKey) {
                            session = await this.persistPointer(session, context, nowIso);
                        }
                    }
                }
            }
            let turns = sortedTurns(this.deps.store.turnsFor(context.id));
            let userContent = buildContent(context.pendingHandoff);
            let pendingChars = turnsChars([{ seq: 0, userContent, assistantContent: [] }]);
            const limits = {
                maxTurns: config.maxTurns,
                maxContextChars: config.maxContextChars,
                compactionSummaryMaxChars: config.compactionSummaryMaxChars,
            };
            if (needsCompaction(turns, pendingChars, limits)) {
                const plan = chooseCompactionPlan(turns, pendingChars, limits);
                if (!plan) {
                    return this.resultBase({
                        model,
                        context,
                        contextKey: context.contextKey,
                        contextId: context.id,
                        contextReused,
                        modelChanged,
                        providerChanged,
                        usage: emptyUsage(),
                        callId,
                        note: '上下文已超过上限，但没有可压缩的旧轮次或无足够空间容纳摘要；未调用顾问。',
                        error: { code: 'context-limit', message: 'The pending request exceeds maxContextChars and cannot be compacted.' },
                    });
                }
                try {
                    const result = await this.compactContext(context, turns, session, plan, apiKey, callSignal, nowIso, 'auto');
                    context = result.context;
                    turns = result.turns;
                    session = await this.persistPointer(session, context, nowIso);
                    await this.deps.store.pruneArchived(invocation.sessionId, config.maxArchivedContexts);
                    notes.push(`上下文已自动压缩：旧轮次摘要 + 最近 ${plan.keepCount} 轮；system 快照不变，但改写后的历史后缀缓存需要重建。`);
                    if (result.ledgerWarning)
                        notes.push(result.ledgerWarning);
                    contextReused = false;
                    userContent = buildContent(context.pendingHandoff);
                    pendingChars = turnsChars([{ seq: 0, userContent, assistantContent: [] }]);
                    if (needsCompaction(turns, pendingChars, limits)) {
                        return this.resultBase({
                            model,
                            context,
                            contextKey: context.contextKey,
                            contextId: context.id,
                            contextReused: false,
                            modelChanged,
                            providerChanged,
                            usage: emptyUsage(),
                            callId,
                            note: '自动压缩后请求仍超过上限；未调用顾问。',
                            error: { code: 'context-limit', message: 'The request still exceeds maxContextChars after compaction.' },
                        });
                    }
                }
                catch (error) {
                    return this.resultBase({
                        model,
                        context,
                        contextKey: context.contextKey,
                        contextId: context.id,
                        contextReused,
                        modelChanged,
                        providerChanged,
                        usage: emptyUsage(),
                        callId,
                        note: '自动压缩未完成；旧上下文保留，未向顾问发送本次新问题。',
                        error: { code: 'compaction-error', message: safeErrorText(error, apiKey) },
                    });
                }
            }
            // The request is always the immutable system snapshot + canonical history + this user block.
            const outboundMessages = [
                ...buildMessages(turns),
                { role: 'user', content: userContent },
            ];
            const explicitCache = config.explicitCacheControl && adapter.capabilities.explicitCacheControl;
            const requestSignal = timeoutMs === null ? invocation.signal : combineSignals(invocation.signal, timeoutMs);
            callSignal = requestSignal;
            let result;
            try {
                result = await adapter.call({
                    model: context.model,
                    apiKey,
                    system: context.systemText,
                    messages: outboundMessages,
                    maxOutputTokens: maxTokensForChars(input.maxOutputChars),
                    effort,
                    explicitCacheControl: explicitCache,
                    signal: requestSignal,
                });
            }
            catch (error) {
                return this.resultBase({
                    model: context.model,
                    context,
                    contextKey: context.contextKey,
                    contextId: context.id,
                    contextReused,
                    modelChanged,
                    providerChanged,
                    usage: emptyUsage(),
                    callId,
                    note: '顾问调用失败；没有把未完成的问答写入上下文。',
                    error: { code: 'provider-error', message: safeErrorText(error, apiKey) },
                });
            }
            const answer = answerText(result.content).trim();
            if (!answer) {
                return this.resultBase({
                    model: context.model,
                    context,
                    contextKey: context.contextKey,
                    contextId: context.id,
                    contextReused,
                    modelChanged,
                    providerChanged,
                    usage: result.usage,
                    callId,
                    note: '顾问响应没有可见文本，未写入上下文。',
                    stopReason: result.stopReason,
                    error: { code: 'empty-answer', message: `Provider returned no text content${result.stopReason ? ` (stop_reason=${result.stopReason})` : ''}.` },
                });
            }
            const seq = turns.reduce((maximum, turn) => Math.max(maximum, turn.seq), 0) + 1;
            const turn = {
                contextId: context.id,
                seq,
                createdAt: nowIso,
                callId,
                userContent: structuredClone(userContent),
                assistantContent: structuredClone(result.content),
                usage: structuredClone(result.usage),
                mode: input.mode,
                effort,
            };
            await this.deps.store.appendTurn(turn);
            const updatedContext = {
                ...structuredClone(context),
                pendingHandoff: null,
                lastEffort: effort,
                updatedAt: nowIso,
                stats: addStats(context.stats, result.usage, 1),
            };
            await this.deps.store.putContext(updatedContext);
            context = updatedContext;
            turns = [...turns, turn].sort((a, b) => a.seq - b.seq);
            const recent = [
                { providerId: context.providerId, model: context.model },
                ...session.recentModels.filter((entry) => !(entry.providerId === context.providerId && entry.model === context.model)),
            ].slice(0, 8);
            session = await this.persistPointer(session, context, nowIso, recent);
            let note = notes.join(' ');
            if (result.stopReason === 'max_tokens')
                note = `${note}${note ? ' ' : ''}回答可能因输出上限被截断。`.trim();
            const snapshot = this.deps.quota.getCurrent();
            const ledgerNote = sanitizeLedgerText(note, apiKey) ?? '';
            try {
                await this.deps.ledger.append({
                    callId,
                    kind: 'ask',
                    provider: context.providerId,
                    model: context.model,
                    contextKey: context.contextKey,
                    weeklyUsedPercent: snapshot.usedPercent,
                    input: result.usage.input,
                    output: result.usage.output,
                    cacheRead: result.usage.cacheRead,
                    cacheCreate: result.usage.cacheCreate,
                    purpose: null,
                    adopted: null,
                    note: ledgerNote,
                });
            }
            catch (error) {
                note = `${note}${note ? ' ' : ''}账本追加失败：${safeErrorText(error, apiKey)}`.trim();
            }
            const base = this.resultBase({
                model: context.model,
                context,
                contextKey: context.contextKey,
                contextId: context.id,
                contextReused,
                modelChanged,
                providerChanged,
                usage: result.usage,
                callId,
                note,
                stats: context.stats,
                stopReason: result.stopReason,
            });
            const suggestedEdits = input.mode === '补丁' ? extractSuggestedEdits(answer) : undefined;
            return {
                ...base,
                answer,
                ...(suggestedEdits !== undefined ? { suggestedEdits } : {}),
            };
        });
    }
    async compactContext(context, turns, _session, plan, apiKey, signal, nowIso, reason = 'auto') {
        if (plan.olderCount <= 0)
            throw new Error('No older turns to summarize');
        if (plan.summaryLimit <= 0)
            throw new Error('No room for a compaction summary');
        const adapter = this.currentAdapter;
        const messages = buildMessages(turns);
        messages.push({
            role: 'user',
            content: [{ type: 'text', text: summaryInstruction(plan.olderCount, plan.keepCount, plan.summaryLimit) }],
        });
        const summaryResult = await adapter.call({
            model: context.model,
            apiKey,
            system: context.systemText,
            messages,
            maxOutputTokens: maxTokensForChars(Math.max(plan.summaryLimit, 256)),
            ...(context.lastEffort ? { effort: context.lastEffort } : {}),
            explicitCacheControl: false,
            ...(signal ? { signal } : {}),
        });
        const rawSummary = normalizeWhitespace(answerText(summaryResult.content));
        if (!rawSummary)
            throw new Error('Compaction summarizer returned no text');
        const summary = clipCodePoints(rawSummary, plan.summaryLimit);
        const summaryCallId = makeCallId('sum');
        const snapshot = this.deps.quota.getCurrent();
        let ledgerWarning;
        try {
            await this.deps.ledger.append({
                callId: summaryCallId,
                kind: 'compaction',
                provider: context.providerId,
                model: context.model,
                contextKey: context.contextKey,
                weeklyUsedPercent: snapshot.usedPercent,
                input: summaryResult.usage.input,
                output: summaryResult.usage.output,
                cacheRead: summaryResult.usage.cacheRead,
                cacheCreate: summaryResult.usage.cacheCreate,
                purpose: null,
                adopted: null,
                note: `${reason === 'manual' ? '手动' : '自动'}压缩摘要（旧轮次 ${plan.olderCount}，保留 ${plan.keepCount}）`,
            });
        }
        catch (error) {
            ledgerWarning = `压缩账本追加失败：${safeErrorText(error, apiKey)}`;
        }
        const next = this.makeFreshContext({
            ownerSessionId: context.ownerSessionId,
            contextKey: context.contextKey,
            generation: context.generation + 1,
            parentContextId: context.id,
            providerId: context.providerId,
            api: context.api,
            baseUrl: context.baseUrl,
            model: context.model,
            systemText: context.systemText,
            systemDigest: context.systemDigest,
            now: nowIso,
            pendingHandoff: plan.keepCount === 0 ? summary : null,
            lastSummary: summary,
            lastEffort: context.lastEffort,
            stats: addStats(context.stats, summaryResult.usage, 1),
        });
        const ordered = sortedTurns(turns);
        const keep = plan.keepCount === 0 ? [] : ordered.slice(-plan.keepCount);
        const newTurns = [];
        try {
            for (let index = 0; index < keep.length; index += 1) {
                const source = keep[index];
                const copied = {
                    ...structuredClone(source),
                    contextId: next.id,
                    seq: index + 1,
                    userContent: index === 0
                        ? withSummaryInFirstUser(source.userContent, summary)
                        : structuredClone(source.userContent),
                };
                await this.deps.store.appendTurn(copied);
                newTurns.push(copied);
            }
            await this.archive(context, 'compaction', nowIso);
            await this.deps.store.putContext(next);
        }
        catch (error) {
            await this.deps.store.deleteContext(next.id).catch(() => undefined);
            throw error;
        }
        return {
            context: next,
            turns: newTurns,
            oldContextId: context.id,
            summaryUsage: summaryResult.usage,
            ...(ledgerWarning ? { ledgerWarning } : {}),
        };
    }
    contextStatus(context, contextKey) {
        if (!context) {
            return {
                action: 'status', exists: false, contextKey, contextId: null, status: null, generation: null,
                model: null, provider: null, turns: 0, chars: 0, calls: 0, stats: null, cacheHitRate: 0,
                createdAt: null, updatedAt: null, archivedAt: null, archiveReason: null, lastSummary: null,
                note: '当前会话没有该上下文。',
            };
        }
        const turns = this.deps.store.turnsFor(context.id);
        return {
            action: 'status', exists: true, contextKey: context.contextKey, contextId: context.id,
            status: context.status, generation: context.generation, model: context.model, provider: context.providerId,
            turns: turns.length, chars: turnsChars(turns), calls: context.stats.calls,
            stats: structuredClone(context.stats), cacheHitRate: roundRate(cacheHitRate(context.stats)),
            createdAt: context.createdAt, updatedAt: context.updatedAt, archivedAt: context.archivedAt,
            archiveReason: context.archiveReason, lastSummary: context.lastSummary, note: '',
        };
    }
    listItem(context) {
        const turns = this.deps.store.turnsFor(context.id);
        return {
            contextKey: context.contextKey,
            contextId: context.id,
            status: context.status,
            generation: context.generation,
            model: context.model,
            provider: context.providerId,
            turns: turns.length,
            chars: turnsChars(turns),
            createdAt: context.createdAt,
            updatedAt: context.updatedAt,
            archivedAt: context.archivedAt,
            archiveReason: context.archiveReason,
            lastSummary: context.lastSummary ? clipCodePoints(context.lastSummary, 160) : null,
            cacheHitRate: roundRate(cacheHitRate(context.stats)),
        };
    }
    async contextAction(input, invocation) {
        if (input.action === 'list') {
            const contexts = this.deps.store.contextsForSession(invocation.sessionId).map((context) => this.listItem(context));
            return { action: 'list', contexts, note: '只列出当前主会话的上下文；归档数量受 maxArchivedContexts 限制，正文不在列表中。' };
        }
        return await this.withSessionLock(invocation.sessionId, async () => {
            const nowIso = this.now().toISOString();
            let session = this.deps.store.getSession(invocation.sessionId) ?? emptySession(invocation.sessionId, nowIso);
            const requestedKey = input.contextKey === undefined ? (session.currentContextKey ?? 'default') : stripControl(input.contextKey);
            if (!requestedKey)
                throw new Error('contextKey must not be empty');
            if (requestedKey.length > 120)
                throw new Error('contextKey must be at most 120 characters');
            if (requestedKey === 'new' || requestedKey === 'keep')
                throw new Error('contextKey must name a concrete context');
            const context = this.deps.store.activeFor(invocation.sessionId, requestedKey);
            if (input.action === 'status')
                return { ...this.contextStatus(context, requestedKey) };
            if (input.action === 'reset') {
                const key = context?.contextKey ?? requestedKey;
                const system = context
                    ? { text: context.systemText, digest: context.systemDigest }
                    : this.freshSystem();
                const fresh = this.makeFreshContext({
                    ownerSessionId: invocation.sessionId,
                    contextKey: key,
                    generation: (context?.generation ?? 0) + 1,
                    parentContextId: context?.id ?? null,
                    providerId: this.currentAdapter.id,
                    api: this.currentAdapter.api,
                    baseUrl: this.currentAdapter.baseUrl,
                    model: this.getDefaultModel(),
                    systemText: system.text,
                    systemDigest: system.digest,
                    now: nowIso,
                    pendingHandoff: null,
                    lastSummary: null,
                    lastEffort: null,
                    stats: emptyStats(),
                });
                if (context)
                    await this.archive(context, 'reset', nowIso);
                await this.deps.store.putContext(fresh);
                session = await this.persistPointer(session, fresh, nowIso);
                await this.deps.store.pruneArchived(invocation.sessionId, this.currentConfig.maxArchivedContexts);
                return {
                    action: 'reset', changed: true, contextKey: key, previousContextId: context?.id ?? null,
                    contextId: fresh.id, generation: fresh.generation,
                    note: context ? '旧上下文已归档（不是物理删除），并创建了空上下文。' : '已创建空上下文。',
                };
            }
            if (!context) {
                return { action: 'compact', changed: false, contextKey: requestedKey, previousContextId: null, contextId: null, generation: null, note: '没有可压缩的活动上下文。' };
            }
            const turns = sortedTurns(this.deps.store.turnsFor(context.id));
            const plan = chooseCompactionPlan(turns, 0, {
                maxTurns: this.currentConfig.maxTurns,
                maxContextChars: this.currentConfig.maxContextChars,
                compactionSummaryMaxChars: this.currentConfig.compactionSummaryMaxChars,
            }, { manual: true });
            if (!plan) {
                return { action: 'compact', changed: false, contextKey: context.contextKey, previousContextId: context.id, contextId: context.id, generation: context.generation, note: '没有更早的轮次可压缩；历史保持不变。' };
            }
            let apiKey;
            try {
                apiKey = await this.deps.resolveCredential(this.currentConfig.credentialRef);
            }
            catch (error) {
                return { action: 'compact', changed: false, contextKey: context.contextKey, previousContextId: context.id, contextId: context.id, generation: context.generation, note: `读取凭据失败：${safeErrorText(error)}` };
            }
            if (!apiKey) {
                return { action: 'compact', changed: false, contextKey: context.contextKey, previousContextId: context.id, contextId: context.id, generation: context.generation, note: `未配置凭据引用 ${this.currentConfig.credentialRef}；未压缩。` };
            }
            const signal = combineSignals(invocation.signal, timeoutForEffort(this.currentConfig, context.lastEffort ?? this.currentConfig.defaultEffort));
            try {
                const result = await this.compactContext(context, turns, session, plan, apiKey, signal, nowIso, 'manual');
                session = await this.persistPointer(session, result.context, nowIso);
                await this.deps.store.pruneArchived(invocation.sessionId, this.currentConfig.maxArchivedContexts);
                const baseNote = '已压缩并归档旧上下文；system 快照不变，旧历史后缀缓存需要重建。';
                return {
                    action: 'compact', changed: true, contextKey: result.context.contextKey, previousContextId: result.oldContextId,
                    contextId: result.context.id, generation: result.context.generation,
                    note: result.ledgerWarning ? `${baseNote} ${result.ledgerWarning}` : baseNote,
                };
            }
            catch (error) {
                return { action: 'compact', changed: false, contextKey: context.contextKey, previousContextId: context.id, contextId: context.id, generation: context.generation, note: `压缩失败，旧上下文保留：${safeErrorText(error, apiKey)}` };
            }
        });
    }
}
export { ZERO_USAGE };
