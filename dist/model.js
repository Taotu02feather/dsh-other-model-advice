export const EFFORTS = ['low', 'medium', 'high', 'max'];
export const MODES = ['解读', '方案', '推导', '评审', '补丁'];
export const ZERO_USAGE = { input: 0, output: 0, cacheRead: 0, cacheCreate: 0 };
export function emptyUsage() {
    return { ...ZERO_USAGE };
}
export function addUsage(left, right) {
    return {
        input: left.input + right.input,
        output: left.output + right.output,
        cacheRead: left.cacheRead + right.cacheRead,
        cacheCreate: left.cacheCreate + right.cacheCreate,
    };
}
export function addStats(left, right, calls = 1) {
    return {
        calls: left.calls + calls,
        input: left.input + right.input,
        output: left.output + right.output,
        cacheRead: left.cacheRead + right.cacheRead,
        cacheCreate: left.cacheCreate + right.cacheCreate,
    };
}
/** Disjoint Anthropic usage: input excludes cache reads and cache writes. */
export function cacheHitRate(usage) {
    const denominator = usage.input + usage.cacheRead + usage.cacheCreate;
    return denominator <= 0 ? 0 : usage.cacheRead / denominator;
}
export function roundRate(value) {
    return Math.round(Math.max(0, Math.min(1, value)) * 10000) / 10000;
}
export function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function answerText(content) {
    const parts = [];
    for (const block of content) {
        if (!isRecord(block) || block.type !== 'text' || typeof block.text !== 'string')
            continue;
        const text = block.text.trim();
        if (text)
            parts.push(text);
    }
    return parts.join('\n\n').trim();
}
/** Count Unicode code points, so truncation never splits a surrogate pair. */
export function codePointLength(text) {
    return Array.from(text).length;
}
export function clipCodePoints(text, max) {
    if (max <= 0)
        return '';
    const points = Array.from(text);
    if (points.length <= max)
        return text;
    if (max === 1)
        return '…';
    return `${points.slice(0, max - 1).join('')}…`;
}
export function normalizeWhitespace(text) {
    return text.replace(/\s+/g, ' ').trim();
}
export function errorMessage(error) {
    if (error instanceof Error)
        return error.message || error.name;
    if (typeof error === 'string')
        return error;
    try {
        return JSON.stringify(error);
    }
    catch {
        return 'Unknown error';
    }
}
/**
 * Avoid reflecting a resolved credential in anything model-visible or persisted.
 * We remove the exact value and common bearer-token forms without echoing a key fragment.
 */
export function redactSecret(text, secret) {
    let out = text;
    if (secret)
        out = out.split(secret).join('[redacted]');
    out = out.replace(/(["']?authorization["']?\s*[:=]\s*["']?)?bearer\s+[A-Za-z0-9._~+/=-]+/gi, '[redacted bearer token]');
    out = out.replace(/((?:["']?(?:x-api-key|api[_-]?key|token|secret)["']?)\s*[:=]\s*["']?)[^\s,;'"\}]+/gi, '$1[redacted]');
    return out;
}
export function safeErrorText(error, secret) {
    return redactSecret(errorMessage(error), secret);
}
export function asFiniteNonNegativeInt(value, fallback = 0) {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : fallback;
}
