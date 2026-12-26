import { createHash } from 'node:crypto';
import { z } from 'zod';
import { EFFORTS, MODES } from './model.js';
export const DOMAIN_NAME = 'dsh_other_model_advice';
export const DOMAIN_VERSION = 1;
const usageSchema = z.object({
    input: z.number().int().nonnegative(),
    output: z.number().int().nonnegative(),
    cacheRead: z.number().int().nonnegative(),
    cacheCreate: z.number().int().nonnegative(),
});
const statsSchema = usageSchema.extend({
    calls: z.number().int().nonnegative(),
});
const contentSchema = z.array(z.record(z.string(), z.unknown()));
export const turnSchema = z.object({
    contextId: z.string().min(1),
    seq: z.number().int().positive(),
    createdAt: z.string().min(1),
    callId: z.string().min(1),
    userContent: contentSchema,
    assistantContent: contentSchema,
    usage: usageSchema,
    mode: z.enum(MODES).nullable(),
    effort: z.enum(EFFORTS).nullable(),
});
export const contextSchema = z.object({
    id: z.string().min(1),
    ownerSessionId: z.string().min(1),
    contextKey: z.string().min(1),
    generation: z.number().int().positive(),
    status: z.enum(['active', 'archived']),
    archiveReason: z.enum(['model_switch', 'provider_switch', 'compaction', 'reset', 'new_topic']).nullable(),
    parentContextId: z.string().nullable(),
    providerId: z.string().min(1),
    api: z.string().min(1),
    baseUrl: z.string().min(1),
    model: z.string().min(1),
    lastEffort: z.enum(EFFORTS).nullable(),
    systemText: z.string().min(1),
    systemDigest: z.string().min(1),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
    archivedAt: z.string().nullable(),
    pendingHandoff: z.string().nullable(),
    lastSummary: z.string().nullable(),
    stats: statsSchema,
});
export const sessionSchema = z.object({
    ownerSessionId: z.string().min(1),
    currentContextKey: z.string().nullable(),
    currentContextId: z.string().nullable(),
    recentModels: z.array(z.object({
        providerId: z.string().min(1),
        model: z.string().min(1),
    })),
    updatedAt: z.string().min(1),
});
export const globalSchema = z.object({
    defaultModel: z.string().nullable(),
    updatedAt: z.string().nullable(),
});
export const DOMAIN_SPEC = {
    name: DOMAIN_NAME,
    version: DOMAIN_VERSION,
    layout: 'per-record',
    global: {
        schema: globalSchema,
        initial: { defaultModel: null, updatedAt: null },
    },
    tables: {
        contexts: { valueSchema: contextSchema },
        turns: { valueSchema: turnSchema },
        sessions: { valueSchema: sessionSchema },
    },
};
export function sha256Hex(text) {
    return createHash('sha256').update(text, 'utf8').digest('hex');
}
export function sessionKey(ownerSessionId) {
    return sha256Hex(ownerSessionId);
}
export function turnKey(contextId, seq) {
    return `${contextId}_${String(seq).padStart(6, '0')}`;
}
export function emptyStats() {
    return { calls: 0, input: 0, output: 0, cacheRead: 0, cacheCreate: 0 };
}
export function emptySession(ownerSessionId, now) {
    return {
        ownerSessionId,
        currentContextKey: null,
        currentContextId: null,
        recentModels: [],
        updatedAt: now,
    };
}
export class AdvisorStore {
    domain;
    constructor(domain) {
        this.domain = domain;
    }
    static async open(facility) {
        return new AdvisorStore(await facility.open(DOMAIN_SPEC));
    }
    async close() {
        await this.domain.close();
    }
    getGlobal() {
        return structuredClone(this.domain.global.get());
    }
    async setDefaultModel(model, now) {
        const next = { defaultModel: model, updatedAt: now };
        await this.domain.global.set(next);
        return structuredClone(next);
    }
    getSession(ownerSessionId) {
        const record = this.domain.table('sessions').get(sessionKey(ownerSessionId));
        return record === undefined ? undefined : structuredClone(record);
    }
    async putSession(record) {
        await this.domain.table('sessions').put(sessionKey(record.ownerSessionId), structuredClone(record));
    }
    getContext(id) {
        const record = this.domain.table('contexts').get(id);
        return record === undefined ? undefined : structuredClone(record);
    }
    async putContext(record) {
        await this.domain.table('contexts').put(record.id, structuredClone(record));
    }
    allContexts() {
        return Array.from(this.domain.table('contexts').entries(), ([, record]) => structuredClone(record));
    }
    contextsForSession(ownerSessionId) {
        return this.allContexts()
            .filter((record) => record.ownerSessionId === ownerSessionId)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    activeFor(ownerSessionId, contextKey) {
        return this.contextsForSession(ownerSessionId)
            .find((record) => record.contextKey === contextKey && record.status === 'active');
    }
    turnsFor(contextId) {
        const turns = [];
        for (const [, turn] of this.domain.table('turns').entries()) {
            if (turn.contextId === contextId)
                turns.push(structuredClone(turn));
        }
        return turns.sort((a, b) => a.seq - b.seq);
    }
    async appendTurn(turn) {
        const key = turnKey(turn.contextId, turn.seq);
        if (this.domain.table('turns').get(key) !== undefined) {
            throw new Error(`Turn sequence collision for ${turn.contextId} seq ${turn.seq}`);
        }
        await this.domain.table('turns').put(key, structuredClone(turn));
    }
    async deleteContext(contextId) {
        const keys = Array.from(this.domain.table('turns').entries())
            .filter(([, turn]) => turn.contextId === contextId)
            .map(([key]) => key);
        if (keys.length > 0)
            await this.domain.table('turns').deleteMany(keys);
        await this.domain.table('contexts').delete(contextId);
    }
    async pruneArchived(ownerSessionId, maxArchived) {
        const archived = this.contextsForSession(ownerSessionId)
            .filter((record) => record.status === 'archived')
            .sort((a, b) => (a.archivedAt ?? a.updatedAt).localeCompare(b.archivedAt ?? b.updatedAt));
        let removed = 0;
        while (archived.length > Math.max(0, maxArchived)) {
            const oldest = archived.shift();
            if (!oldest)
                break;
            await this.deleteContext(oldest.id);
            removed += 1;
        }
        return removed;
    }
}
