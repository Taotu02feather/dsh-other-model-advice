import { asFiniteNonNegativeInt, isRecord, ZERO_USAGE } from '../model.js';
import { ProviderHttpError } from './types.js';
export function messagesEndpoint(baseUrl) {
    const base = baseUrl.replace(/\/+$/, '');
    return base.endsWith('/v1') ? `${base}/messages` : `${base}/v1/messages`;
}
function messageText(error) {
    if (error instanceof Error)
        return error.message;
    if (typeof error === 'string')
        return error;
    return 'Unknown error';
}
function parseJson(text) {
    try {
        return JSON.parse(text);
    }
    catch {
        return undefined;
    }
}
async function httpError(response) {
    let text = '';
    try {
        text = await response.text();
    }
    catch {
        // Keep only the safe status fallback.
    }
    const parsed = parseJson(text);
    let providerCode = null;
    let detail = '';
    if (isRecord(parsed)) {
        const nested = isRecord(parsed.error) ? parsed.error : undefined;
        if (nested) {
            providerCode = typeof nested.type === 'string' ? nested.type : (typeof nested.code === 'string' ? nested.code : null);
            detail = typeof nested.message === 'string' ? nested.message : JSON.stringify(nested);
        }
        else if (typeof parsed.error === 'string') {
            detail = parsed.error;
        }
        else if (typeof parsed.message === 'string') {
            detail = parsed.message;
        }
    }
    if (!detail)
        detail = text.trim().slice(0, 2000) || response.statusText || 'request failed';
    const prefix = providerCode ? `MiniMax ${providerCode}` : 'MiniMax request failed';
    return new ProviderHttpError(response.status, providerCode, `${prefix} (HTTP ${response.status}): ${detail.slice(0, 2000)}`);
}
function addCacheControl(messages) {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index];
        if (!message || message.role !== 'user' || message.content.length === 0)
            continue;
        const last = message.content[message.content.length - 1];
        if (last)
            last.cache_control = { type: 'ephemeral' };
        return;
    }
}
export function toUsage(raw) {
    if (!isRecord(raw))
        return { ...ZERO_USAGE };
    return {
        input: asFiniteNonNegativeInt(raw.input_tokens),
        output: asFiniteNonNegativeInt(raw.output_tokens),
        cacheRead: asFiniteNonNegativeInt(raw.cache_read_input_tokens),
        cacheCreate: asFiniteNonNegativeInt(raw.cache_creation_input_tokens),
    };
}
/** Convert a MiniMax remains_percent response to used percentages and normalized reset times. */
export function parseMiniMaxQuota(payload, fetchedAt) {
    if (!isRecord(payload))
        throw new Error('MiniMax quota response is not an object');
    const base = isRecord(payload.base_resp) ? payload.base_resp : undefined;
    if (base && typeof base.status_code === 'number' && base.status_code !== 0) {
        const msg = typeof base.status_msg === 'string' ? base.status_msg : 'unknown status';
        throw new Error(`MiniMax quota API status ${base.status_code}: ${msg}`);
    }
    const rows = Array.isArray(payload.model_remains) ? payload.model_remains.filter(isRecord) : [];
    if (rows.length === 0)
        throw new Error('MiniMax quota response has no model_remains entries');
    const picked = rows.find((row) => row.model_name === 'general') ?? rows[0];
    const weekly = percent(picked.current_weekly_used_percent);
    const interval = percent(picked.current_interval_used_percent);
    return {
        source: 'subscription',
        fetchedAt,
        usedPercent: weekly,
        weeklyUsedPercent: weekly,
        weeklyResetAt: resetTime(picked.weekly_end_time),
        intervalUsedPercent: interval,
        intervalResetAt: resetTime(picked.end_time),
        weeklyStatus: statusValue(picked.current_weekly_status),
        intervalStatus: statusValue(picked.current_interval_status) ?? statusValue(picked.current_interval_status_code),
        rawModelName: typeof picked.model_name === 'string' ? picked.model_name : null,
        stale: false,
        error: null,
    };
}
function percent(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw))
        return Math.max(0, raw);
    if (typeof raw !== 'string')
        return null;
    const value = Number.parseFloat(raw.trim().replace(/%/g, ''));
    return Number.isFinite(value) ? Math.max(0, value) : null;
}
function resetTime(raw) {
    if (raw === undefined || raw === null || raw === '')
        return null;
    let millis = null;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        millis = raw > 1e12 ? raw : raw * 1000;
    }
    else if (typeof raw === 'string') {
        const numeric = Number(raw);
        if (Number.isFinite(numeric) && raw.trim() !== '')
            millis = numeric > 1e12 ? numeric : numeric * 1000;
        else {
            const parsed = Date.parse(raw);
            if (Number.isFinite(parsed))
                millis = parsed;
        }
    }
    if (millis === null || millis <= 0)
        return null;
    const date = new Date(millis);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function statusValue(raw) {
    return typeof raw === 'number' || typeof raw === 'string' ? raw : null;
}
export class MinimaxAdapter {
    config;
    fetchImpl;
    id = 'minimax';
    api = 'anthropic-messages';
    baseUrl;
    credentialRef;
    capabilities = {
        explicitCacheControl: true,
        automaticPrefixCache: true,
        effort: true,
    };
    constructor(config, fetchImpl = globalThis.fetch.bind(globalThis)) {
        this.config = config;
        this.fetchImpl = fetchImpl;
        this.baseUrl = config.baseUrl;
        this.credentialRef = config.credentialRef;
    }
    async call(request) {
        const apiKey = request.apiKey;
        const messages = structuredClone(request.messages);
        if (request.explicitCacheControl)
            addCacheControl(messages);
        const body = {
            model: request.model,
            max_tokens: request.maxOutputTokens,
            system: request.system,
            messages,
        };
        if (request.effort !== undefined)
            body.output_config = { effort: request.effort };
        let response;
        try {
            response = await this.fetchImpl(messagesEndpoint(this.baseUrl), {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    accept: 'application/json',
                    authorization: `Bearer ${apiKey}`,
                    'x-api-key': apiKey,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify(body),
                signal: request.signal,
            });
        }
        catch (error) {
            throw new Error(`Cannot reach MiniMax messages endpoint: ${messageText(error)}`);
        }
        await throwIfBadResponse(response);
        let payload;
        try {
            payload = await response.json();
        }
        catch {
            throw new Error('MiniMax returned a non-JSON messages response');
        }
        if (!isRecord(payload))
            throw new Error('MiniMax returned an invalid messages response');
        if (payload.type === 'error')
            throw new Error('MiniMax returned an error payload');
        let content;
        if (typeof payload.content === 'string')
            content = [{ type: 'text', text: payload.content }];
        else if (Array.isArray(payload.content))
            content = payload.content.filter(isRecord);
        else
            throw new Error('MiniMax messages response has no content array');
        return {
            content,
            usage: toUsage(payload.usage),
            stopReason: typeof payload.stop_reason === 'string' ? payload.stop_reason : null,
            model: typeof payload.model === 'string' ? payload.model : request.model,
        };
    }
    async quotaSnapshot(apiKey, signal) {
        let response;
        try {
            response = await this.fetchImpl(this.config.quotaUrl, {
                method: 'GET',
                headers: { accept: 'application/json', authorization: `Bearer ${apiKey}` },
                signal,
            });
        }
        catch (error) {
            throw new Error(`Cannot reach MiniMax quota endpoint: ${messageText(error)}`);
        }
        await throwIfBadResponse(response);
        let payload;
        try {
            payload = await response.json();
        }
        catch {
            throw new Error('MiniMax quota endpoint returned non-JSON data');
        }
        return parseMiniMaxQuota(payload, new Date().toISOString());
    }
}
async function throwIfBadResponse(response) {
    if (!response.ok)
        throw await httpError(response);
}
