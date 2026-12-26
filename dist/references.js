import { clipCodePoints, codePointLength, redactSecret } from './model.js';
export function parseReference(raw) {
    const value = raw.trim();
    const match = /^(.*):(\d+)(?:-(\d+))?$/.exec(value);
    if (!match)
        return { path: value, start: null, end: null };
    const path = match[1] ?? '';
    const start = Number(match[2]);
    const end = match[3] === undefined ? start : Number(match[3]);
    return { path, start, end };
}
const FORBIDDEN_NAMES = new Set([
    '.credentials.yaml', '.credentials.yml', '.credentials', '.git-credentials', '.npmrc', '.netrc',
    'id_rsa', 'id_dsa', 'id_ed25519', 'id_ecdsa', 'authorized_keys',
]);
const FORBIDDEN_EXTENSIONS = ['.pem', '.key', '.p8', '.p12', '.pfx', '.ppk', '.jks', '.kdbx'];
function normalizeGuardPath(input) {
    return input.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase();
}
/** Lexical credential guard for referenced files; it is applied to requested and resolved real paths before readText. */
export function isForbiddenReferencePath(input, dshHome) {
    const clean = normalizeGuardPath(input);
    const base = clean.split('/').filter(Boolean).pop() ?? '';
    if (FORBIDDEN_NAMES.has(base))
        return true;
    if (base === '.env' || base.startsWith('.env.'))
        return true;
    if (base.startsWith('.credentials.'))
        return true;
    if (FORBIDDEN_EXTENSIONS.some((extension) => base.endsWith(extension)))
        return true;
    if (/(^|\/)\.git\/(config|credentials)$/.test(clean))
        return true;
    if (/(^|\/)\.git-credentials$/.test(clean))
        return true;
    if (/(^|\/)\.ssh\/(id_[^/]+|authorized_keys)$/.test(clean))
        return true;
    if (dshHome) {
        const homeClean = normalizeGuardPath(dshHome);
        if (homeClean && clean.startsWith(`${homeClean}/`)) {
            const rel = clean.slice(homeClean.length + 1);
            if (rel.startsWith('.credentials') || rel.startsWith('.env'))
                return true;
        }
    }
    return false;
}
function remaining(maxChars, used) {
    return Math.max(0, maxChars - used);
}
export async function collectContext(input) {
    const excerpts = [];
    const snippets = [];
    const notes = [];
    let usedChars = 0;
    const maxChars = Math.max(0, input.maxChars);
    for (let index = 0; index < (input.excerpts?.length ?? 0); index += 1) {
        const raw = input.excerpts?.[index] ?? '';
        const text = redactSecret(raw, input.secret).trim();
        if (!text)
            continue;
        const room = remaining(maxChars, usedChars);
        if (room === 0) {
            notes.push(`context_excerpts 超出 maxRefChars=${maxChars}，后续摘录已省略。`);
            break;
        }
        const clipped = clipCodePoints(text, room);
        excerpts.push(clipped);
        usedChars += codePointLength(clipped);
        if (codePointLength(text) > codePointLength(clipped) || room < codePointLength(text)) {
            notes.push(`context_excerpts 已截断至 maxRefChars=${maxChars}；如需精简，请由主模型减少摘录。`);
        }
    }
    const refs = input.refs ?? [];
    if (refs.length > 0 && !input.fs) {
        notes.push('DSH 文件服务不可用，context_refs 已跳过；请改在 context_excerpts 中给必要片段。');
    }
    else if (input.fs) {
        for (const rawRef of refs) {
            const ref = rawRef.trim();
            if (!ref)
                continue;
            if (remaining(maxChars, usedChars) === 0) {
                notes.push(`context_refs 超出 maxRefChars=${maxChars}，后续引用已省略。`);
                break;
            }
            const parsed = parseReference(ref);
            if (!parsed.path) {
                notes.push('context_refs 含空路径，已跳过。');
                continue;
            }
            if (parsed.start !== null && (parsed.start < 1 || (parsed.end !== null && parsed.end < parsed.start))) {
                notes.push(`context_refs 行号无效：${ref}，已跳过。`);
                continue;
            }
            if (isForbiddenReferencePath(parsed.path, input.dshHome)) {
                notes.push(`context_refs 拒绝读取疑似凭据或私钥文件：${parsed.path}。请由主模型自行挑必要、非敏感的片段。`);
                continue;
            }
            try {
                const target = await input.fs.resolve(parsed.path, { cwd: input.cwd, signal: input.signal });
                const resolvedPaths = [
                    target.displayPath,
                    target.targetKey,
                    input.fs.processPath?.(target),
                ].filter((candidate) => typeof candidate === 'string' && candidate.trim() !== '');
                if (resolvedPaths.some((candidate) => isForbiddenReferencePath(candidate, input.dshHome))) {
                    const shown = target.displayPath ?? parsed.path;
                    notes.push(`context_refs 拒绝读取疑似凭据或私钥文件：${shown}。未读取内容。`);
                    continue;
                }
                const text = await input.fs.readText(target, input.signal);
                let selected;
                let label = parsed.path;
                if (parsed.start !== null) {
                    const lines = text.split(/\r?\n/);
                    const end = parsed.end ?? parsed.start;
                    if (parsed.start > lines.length) {
                        notes.push(`context_refs 起始行超出文件长度：${ref}，已跳过。`);
                        continue;
                    }
                    selected = lines.slice(parsed.start - 1, Math.min(end, lines.length)).join('\n');
                    label = `${parsed.path}:${parsed.start}${end !== parsed.start ? `-${end}` : ''}`;
                }
                else {
                    selected = text;
                }
                selected = redactSecret(selected, input.secret).trim();
                if (!selected) {
                    notes.push(`context_refs 内容为空或不可读：${ref}。`);
                    continue;
                }
                const room = remaining(maxChars, usedChars);
                if (room === 0) {
                    notes.push(`context_refs 超出 maxRefChars=${maxChars}，后续引用已省略。`);
                    break;
                }
                const clipped = clipCodePoints(selected, room);
                snippets.push(`--- ${label} ---\n${clipped}`);
                usedChars += codePointLength(clipped);
                if (codePointLength(selected) > codePointLength(clipped)) {
                    notes.push(`引用 ${label} 已截断至 maxRefChars=${maxChars}。`);
                }
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                notes.push(`context_refs 读取失败：${parsed.path}（${redactSecret(message, input.secret).slice(0, 300)}）。`);
            }
        }
    }
    return { excerpts, snippets, notes, usedChars };
}
