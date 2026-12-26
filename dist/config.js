import { homedir } from 'node:os';
import { isAbsolute, join, normalize, resolve } from 'node:path';
import { EFFORTS } from './model.js';
export const REGIONS = ['cn', 'global'];
export const CN_BASE_URL = 'https://api.minimax.cn/anthropic';
export const GLOBAL_BASE_URL = 'https://api.minimax.io/anthropic';
export const CN_QUOTA_URL = 'https://api.minimax.cn/backend/account/token_plan/remains_percent';
export const GLOBAL_QUOTA_URL = 'https://api.minimax.io/backend/account/token_plan/remains_percent';
const CREDENTIAL_REF_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const VOLATILE_WRITE = Symbol.for('cosmokit.volatile.write');
function freezeSnapshot(value) {
    if (value === null || typeof value !== 'object')
        return value;
    if (Array.isArray(value))
        return Object.freeze(value.map((item) => freezeSnapshot(item)));
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([k, v]) => [k, freezeSnapshot(v)])));
}
export function createVolatileRef(initial) {
    let current = freezeSnapshot(structuredClone(initial));
    return Object.freeze({
        get: () => current,
        [VOLATILE_WRITE]: (next) => {
            current = freezeSnapshot(structuredClone(next));
        },
    });
}
export function isVolatileRef(value) {
    return typeof value === 'object' && value !== null && typeof Reflect.get(value, 'get') === 'function';
}
/** Unwrap any Cordis/Cosmokit volatile references into plain config data. */
export function unwrapVolatileConfig(raw) {
    if (isVolatileRef(raw))
        return unwrapVolatileConfig(raw.get());
    if (Array.isArray(raw))
        return raw.map((item) => unwrapVolatileConfig(item));
    if (typeof raw === 'object' && raw !== null) {
        return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, unwrapVolatileConfig(value)]));
    }
    return raw;
}
export const VOLATILE_CONFIG_KEYS = [
    'region',
    'defaultModel',
    'allowedModels',
    'credentialRef',
    'baseUrl',
    'quotaUrl',
    'explicitCacheControl',
    'injectCharter',
    'injectQuota',
    'defaultEffort',
    'backgroundByDefault',
    'maxOutputChars',
    'requestTimeoutMs',
    'mediumTimeoutMs',
    'highTimeoutMs',
    'maxTimeoutMs',
];
const SCHEMASTERY_SYMBOL = Symbol.for('schemastery');
function serializeSchemaNode(root) {
    const refs = {};
    const visit = (node) => {
        const key = String(node.uid);
        if (refs[key] !== undefined)
            return node.uid;
        const entry = {
            type: node.type,
            meta: structuredClone(node.meta),
        };
        refs[key] = entry;
        if (node.value !== undefined)
            entry.value = structuredClone(node.value);
        if (node.inner !== undefined)
            entry.inner = visit(node.inner);
        if (node.list !== undefined)
            entry.list = node.list.map(visit);
        if (node.dict !== undefined) {
            const dict = {};
            for (const [field, child] of Object.entries(node.dict))
                dict[field] = visit(child);
            entry.dict = dict;
        }
        return node.uid;
    };
    const uid = visit(root);
    return { uid, refs };
}
function createSchemaNode(uid, spec) {
    const node = {
        type: spec.type,
        meta: spec.meta,
    };
    if (spec.value !== undefined)
        node.value = spec.value;
    if (spec.inner !== undefined)
        node.inner = spec.inner;
    if (spec.list !== undefined)
        node.list = spec.list;
    if (spec.dict !== undefined)
        node.dict = spec.dict;
    Object.defineProperties(node, {
        [SCHEMASTERY_SYMBOL]: { value: true },
        uid: { value: uid },
        toJSON: {
            value: () => serializeSchemaNode(node),
        },
    });
    return node;
}
const configDict = {
    region: createSchemaNode(6, {
        type: 'union',
        meta: { default: 'cn', volatile: true },
        list: [
            createSchemaNode(2, { type: 'const', meta: { required: true }, value: 'cn' }),
            createSchemaNode(4, { type: 'const', meta: { required: true }, value: 'global' }),
        ],
    }),
    defaultModel: createSchemaNode(9, { type: 'string', meta: { default: 'MiniMax-M4', volatile: true } }),
    allowedModels: createSchemaNode(13, {
        type: 'array',
        meta: { default: ['MiniMax-M4'], volatile: true },
        inner: createSchemaNode(10, { type: 'string', meta: {} }),
    }),
    credentialRef: createSchemaNode(16, { type: 'string', meta: { default: 'MINIMAX_M_PLAN_API_KEY', volatile: true } }),
    baseUrl: createSchemaNode(19, { type: 'string', meta: { default: '', volatile: true } }),
    quotaUrl: createSchemaNode(22, { type: 'string', meta: { default: '', volatile: true } }),
    explicitCacheControl: createSchemaNode(25, { type: 'boolean', meta: { default: true, volatile: true } }),
    injectCharter: createSchemaNode(28, { type: 'boolean', meta: { default: true, volatile: true } }),
    injectQuota: createSchemaNode(31, { type: 'boolean', meta: { default: true, volatile: true } }),
    defaultEffort: createSchemaNode(35, {
        type: 'union',
        meta: { default: 'high', volatile: true },
        list: [
            createSchemaNode(36, { type: 'const', meta: { required: true }, value: 'low' }),
            createSchemaNode(37, { type: 'const', meta: { required: true }, value: 'medium' }),
            createSchemaNode(38, { type: 'const', meta: { required: true }, value: 'high' }),
            createSchemaNode(39, { type: 'const', meta: { required: true }, value: 'max' }),
        ],
    }),
    backgroundByDefault: createSchemaNode(41, { type: 'boolean', meta: { default: true, volatile: true } }),
    maxOutputChars: createSchemaNode(43, { type: 'number', meta: { default: 4000, volatile: true } }),
    requestTimeoutMs: createSchemaNode(45, { type: 'number', meta: { default: 30000, volatile: true } }),
    mediumTimeoutMs: createSchemaNode(47, { type: 'number', meta: { default: 90000, volatile: true } }),
    highTimeoutMs: createSchemaNode(49, { type: 'number', meta: { default: 180000, volatile: true } }),
    maxTimeoutMs: createSchemaNode(51, { type: 'number', meta: { default: 300000, volatile: true } }),
};
/**
 * Schemastery- and Standard-Schema-compatible live Config descriptor consumed
 * by DSH's Cordis Loader, dsh-settings, dsh-client-modules, and the plugin's
 * browser config UI. Every child node carries its own Schemastery marker and
 * toJSON() serializer so volatileForm()/plainSchema() can rehydrate any subtree.
 * Never carries secrets: credentialRef stores only the reference name.
 */
export const Config = (() => {
    const root = createSchemaNode(32, {
        type: 'object',
        meta: { default: {} },
        dict: configDict,
    });
    Object.defineProperties(root, {
        simplify: {
            value: (value) => unwrapVolatileConfig(value),
        },
        '~standard': {
            value: {
                version: 1,
                vendor: 'schemastery',
                validate(raw) {
                    const plain = unwrapVolatileConfig(raw);
                    try {
                        const resolved = resolveConfig(plain);
                        const base = plain && typeof plain === 'object' && !Array.isArray(plain)
                            ? structuredClone(plain)
                            : {};
                        const rawBaseUrl = typeof base.baseUrl === 'string' ? base.baseUrl.trim() : '';
                        const rawQuotaUrl = typeof base.quotaUrl === 'string' ? base.quotaUrl.trim() : '';
                        return {
                            value: {
                                ...base,
                                region: createVolatileRef(resolved.region),
                                defaultModel: createVolatileRef(resolved.defaultModel),
                                allowedModels: createVolatileRef(resolved.allowedModels),
                                credentialRef: createVolatileRef(resolved.credentialRef),
                                baseUrl: createVolatileRef(rawBaseUrl),
                                quotaUrl: createVolatileRef(rawQuotaUrl),
                                explicitCacheControl: createVolatileRef(resolved.explicitCacheControl),
                                injectCharter: createVolatileRef(resolved.injectCharter),
                                injectQuota: createVolatileRef(resolved.injectQuota),
                                defaultEffort: createVolatileRef(resolved.defaultEffort),
                                backgroundByDefault: createVolatileRef(resolved.backgroundByDefault),
                                maxOutputChars: createVolatileRef(resolved.maxOutputChars),
                                requestTimeoutMs: createVolatileRef(resolved.requestTimeoutMs),
                                mediumTimeoutMs: createVolatileRef(resolved.mediumTimeoutMs),
                                highTimeoutMs: createVolatileRef(resolved.highTimeoutMs),
                                maxTimeoutMs: createVolatileRef(resolved.maxTimeoutMs),
                            },
                        };
                    }
                    catch (error) {
                        return {
                            issues: [{ message: error instanceof Error ? error.message : String(error) }],
                        };
                    }
                },
            },
        },
    });
    return root;
})();
export class ConfigError extends Error {
    constructor(message) {
        super(`dsh-other-model-advice configuration: ${message}`);
        this.name = 'ConfigError';
    }
}
export function expandHomePath(value, homeDir = homedir()) {
    if (value === '~')
        return homeDir;
    if (value.startsWith('~/') || value.startsWith('~\\'))
        return join(homeDir, value.slice(2));
    return value;
}
/** DSH_HOME is authoritative; otherwise use the per-user default ~/.dsh, never cwd. */
export function resolveDshHome(env = process.env, homeDir = homedir()) {
    const raw = env.DSH_HOME;
    if (typeof raw === 'string' && raw.trim() !== '') {
        const expanded = expandHomePath(raw.trim(), homeDir);
        return isAbsolute(expanded) ? normalize(expanded) : resolve(homeDir, expanded);
    }
    return resolve(homeDir, '.dsh');
}
export function defaultLedgerPath(dshHome) {
    return join(dshHome, 'data', 'dsh-other-model-advice', 'ledger.jsonl');
}
function objectValue(value, label) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new ConfigError(`${label} must be an object`);
    }
    return value;
}
function textValue(value, fallback, label, allowEmpty = false) {
    if (value === undefined)
        return fallback;
    if (typeof value !== 'string')
        throw new ConfigError(`${label} must be a string`);
    const trimmed = value.trim();
    if (!allowEmpty && trimmed === '')
        throw new ConfigError(`${label} must not be empty`);
    return trimmed;
}
function booleans(source, key, fallback) {
    const value = source[key];
    if (value === undefined)
        return fallback;
    if (typeof value !== 'boolean')
        throw new ConfigError(`${key} must be a boolean`);
    return value;
}
function integer(source, key, fallback, minimum) {
    const value = source[key] ?? fallback;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum) {
        throw new ConfigError(`${key} must be an integer >= ${minimum}`);
    }
    return value;
}
function urlValue(value, label) {
    let url;
    try {
        url = new URL(value);
    }
    catch {
        throw new ConfigError(`${label} must be an absolute http(s) URL`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new ConfigError(`${label} must use http or https`);
    }
    if (url.username || url.password)
        throw new ConfigError(`${label} must not contain credentials`);
    return value.replace(/\/+$/, '');
}
function copyModelMeta(raw) {
    if (raw === undefined)
        return {};
    const input = objectValue(raw, 'modelMeta');
    const out = {};
    for (const [model, value] of Object.entries(input)) {
        const item = objectValue(value, `modelMeta.${model}`);
        if (item.contextWindow !== undefined && (typeof item.contextWindow !== 'number' || !Number.isFinite(item.contextWindow) || item.contextWindow <= 0)) {
            throw new ConfigError(`modelMeta.${model}.contextWindow must be a positive number`);
        }
        if (item.reasoning !== undefined && typeof item.reasoning !== 'boolean' && typeof item.reasoning !== 'string') {
            throw new ConfigError(`modelMeta.${model}.reasoning must be a boolean, string, or omitted`);
        }
        if (item.note !== undefined && typeof item.note !== 'string') {
            throw new ConfigError(`modelMeta.${model}.note must be a string`);
        }
        out[model] = structuredClone(item);
    }
    return out;
}
export function resolveConfig(raw, deps = {}) {
    const input = raw === undefined || raw === null ? {} : objectValue(raw, 'config');
    const regionRaw = textValue(input.region, 'cn', 'region');
    if (regionRaw !== 'cn' && regionRaw !== 'global')
        throw new ConfigError("region must be 'cn' or 'global'");
    const region = regionRaw;
    const defaultEffortRaw = textValue(input.defaultEffort, 'high', 'defaultEffort');
    if (!EFFORTS.includes(defaultEffortRaw)) {
        throw new ConfigError(`defaultEffort must be one of ${EFFORTS.join(', ')}`);
    }
    const defaultEffort = defaultEffortRaw;
    if (input.providerId !== undefined && input.providerId !== 'minimax') {
        throw new ConfigError("providerId 'minimax' is the only implemented adapter in this version; other providers need a new adapter");
    }
    if (input.api !== undefined && input.api !== 'anthropic-messages') {
        throw new ConfigError("api 'anthropic-messages' is the only implemented protocol in this version");
    }
    const defaultModel = textValue(input.defaultModel, 'MiniMax-M4', 'defaultModel');
    let allowed;
    if (input.allowedModels === undefined) {
        allowed = ['MiniMax-M4'];
    }
    else if (!Array.isArray(input.allowedModels) || input.allowedModels.length === 0 || input.allowedModels.some((v) => typeof v !== 'string' || v.trim() === '')) {
        throw new ConfigError('allowedModels must be a non-empty array of non-empty model ids');
    }
    else {
        allowed = input.allowedModels.map((v) => v.trim());
    }
    if (new Set(allowed).size !== allowed.length)
        throw new ConfigError('allowedModels must not contain duplicates');
    if (!allowed.includes(defaultModel))
        throw new ConfigError('defaultModel must be included in allowedModels');
    const credentialRef = textValue(input.credentialRef, 'MINIMAX_M_PLAN_API_KEY', 'credentialRef');
    if (!CREDENTIAL_REF_RE.test(credentialRef)) {
        throw new ConfigError('credentialRef must be an environment-variable style reference name, never a raw key');
    }
    const base = region === 'cn' ? CN_BASE_URL : GLOBAL_BASE_URL;
    const quota = region === 'cn' ? CN_QUOTA_URL : GLOBAL_QUOTA_URL;
    const baseUrl = urlValue(textValue(input.baseUrl, '', 'baseUrl', true) || base, 'baseUrl');
    const quotaUrl = urlValue(textValue(input.quotaUrl, '', 'quotaUrl', true) || quota, 'quotaUrl');
    const homeDir = deps.homeDir ?? homedir();
    const dshHome = resolveDshHome(deps.env ?? process.env, homeDir);
    const configuredLedger = textValue(input.ledgerPath, '', 'ledgerPath', true);
    let ledgerPath;
    if (configuredLedger === '') {
        ledgerPath = defaultLedgerPath(dshHome);
    }
    else {
        const expanded = expandHomePath(configuredLedger, homeDir);
        ledgerPath = isAbsolute(expanded) ? normalize(expanded) : resolve(dshHome, expanded);
    }
    const promptOrder = input.promptOrder ?? 900;
    if (typeof promptOrder !== 'number' || !Number.isFinite(promptOrder)) {
        throw new ConfigError('promptOrder must be a finite number');
    }
    return {
        providerId: 'minimax',
        region,
        baseUrl,
        api: 'anthropic-messages',
        defaultModel,
        allowedModels: allowed,
        modelMeta: copyModelMeta(input.modelMeta),
        credentialRef,
        quotaUrl,
        refreshMs: integer(input, 'refreshMs', 60000, 5000),
        charterPath: textValue(input.charterPath, 'docs/advisor-charter.md', 'charterPath'),
        ledgerPath,
        injectCharter: booleans(input, 'injectCharter', true),
        injectQuota: booleans(input, 'injectQuota', true),
        promptOrder,
        maxTurns: integer(input, 'maxTurns', 40, 2),
        maxContextChars: integer(input, 'maxContextChars', 12000, 200),
        maxRefChars: integer(input, 'maxRefChars', 4000, 0),
        maxOutputChars: integer(input, 'maxOutputChars', 4000, 100),
        requestTimeoutMs: integer(input, 'requestTimeoutMs', 30000, 1000),
        mediumTimeoutMs: integer(input, 'mediumTimeoutMs', 90000, 1000),
        highTimeoutMs: integer(input, 'highTimeoutMs', 180000, 1000),
        maxTimeoutMs: integer(input, 'maxTimeoutMs', 300000, 1000),
        defaultEffort,
        backgroundByDefault: booleans(input, 'backgroundByDefault', true),
        maxArchivedContexts: integer(input, 'maxArchivedContexts', 20, 0),
        compactionSummaryMaxChars: integer(input, 'compactionSummaryMaxChars', 800, 64),
        nearResetHours: integer(input, 'nearResetHours', 24, 1),
        explicitCacheControl: booleans(input, 'explicitCacheControl', true),
        dshHome,
    };
}
/** Per-effort request budget. `requestTimeoutMs` remains the low-effort/legacy value. */
export function timeoutForEffort(config, effort) {
    switch (effort) {
        case 'low': return config.requestTimeoutMs;
        case 'medium': return config.mediumTimeoutMs;
        case 'high': return config.highTimeoutMs;
        case 'max': return config.maxTimeoutMs;
    }
}
export function maxTimeoutForEffort(config) {
    return Math.max(config.requestTimeoutMs, config.mediumTimeoutMs, config.highTimeoutMs, config.maxTimeoutMs);
}
