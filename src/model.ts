export const EFFORTS = ['low', 'medium', 'high', 'max'] as const
export type Effort = (typeof EFFORTS)[number]

export const MODES = ['解读', '方案', '推导', '评审', '补丁'] as const
export type Mode = (typeof MODES)[number]

export interface SuggestedEdit {
  path: string
  target: string | null
  replacement: string | null
  diff: string | null
  format: 'replace' | 'unified-diff'
}

export interface Usage {
  input: number
  output: number
  cacheRead: number
  cacheCreate: number
}

export interface Stats extends Usage {
  calls: number
}

export const ZERO_USAGE: Usage = { input: 0, output: 0, cacheRead: 0, cacheCreate: 0 }

export interface ModelRef {
  providerId: string
  model: string
}

export interface ModelMetaEntry {
  contextWindow?: number
  reasoning?: boolean | string
  note?: string
  [key: string]: unknown
}

export type ModelMeta = Record<string, ModelMetaEntry>

export interface TextBlock {
  type: 'text'
  text: string
  [key: string]: unknown
}

/** Provider response content is replayed losslessly, including thinking signatures. */
export type ContentBlock = Record<string, unknown>

export interface ProviderMessage {
  role: 'user' | 'assistant'
  content: ContentBlock[]
}

export type QuotaSource = 'subscription' | 'estimated' | 'no-credential' | 'error' | 'unavailable'

export interface BudgetEstimate {
  budgetUsd: number | null
  spentUsd: number | null
  budgetTokens: number | null
  usedTokens: number | null
  usedPercent: number | null
  estimated: true
}

export interface QuotaSnapshot {
  source: QuotaSource
  fetchedAt: string | null
  /** Headline pressure for the active quota semantic: subscription or local estimate. */
  usedPercent: number | null
  weeklyUsedPercent: number | null
  weeklyResetAt: string | null
  intervalUsedPercent: number | null
  intervalResetAt: string | null
  weeklyStatus: number | string | null
  intervalStatus: number | string | null
  rawModelName: string | null
  stale: boolean
  error: string | null
  estimated?: boolean
  budget?: BudgetEstimate
}

export interface QuotaAdvice {
  level: 'normal' | 'caution' | 'warning' | 'critical' | 'unknown'
  headline: string
  details: string[]
}

export function emptyUsage(): Usage {
  return { ...ZERO_USAGE }
}

export function addUsage(left: Usage, right: Usage): Usage {
  return {
    input: left.input + right.input,
    output: left.output + right.output,
    cacheRead: left.cacheRead + right.cacheRead,
    cacheCreate: left.cacheCreate + right.cacheCreate,
  }
}

export function addStats(left: Stats, right: Usage, calls = 1): Stats {
  return {
    calls: left.calls + calls,
    input: left.input + right.input,
    output: left.output + right.output,
    cacheRead: left.cacheRead + right.cacheRead,
    cacheCreate: left.cacheCreate + right.cacheCreate,
  }
}

/** Disjoint Anthropic usage: input excludes cache reads and cache writes. */
export function cacheHitRate(usage: Usage | Stats): number {
  const denominator = usage.input + usage.cacheRead + usage.cacheCreate
  return denominator <= 0 ? 0 : usage.cacheRead / denominator
}

export function roundRate(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 10000) / 10000
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function answerText(content: readonly unknown[]): string {
  const parts: string[] = []
  for (const block of content) {
    if (!isRecord(block) || block.type !== 'text' || typeof block.text !== 'string') continue
    const text = block.text.trim()
    if (text) parts.push(text)
  }
  return parts.join('\n\n').trim()
}

/** Count Unicode code points, so truncation never splits a surrogate pair. */
export function codePointLength(text: string): number {
  return Array.from(text).length
}

export function clipCodePoints(text: string, max: number): string {
  if (max <= 0) return ''
  const points = Array.from(text)
  if (points.length <= max) return text
  if (max === 1) return '…'
  return `${points.slice(0, max - 1).join('')}…`
}

export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return 'Unknown error'
  }
}

/**
 * Avoid reflecting a resolved credential in anything model-visible or persisted.
 * We remove the exact value and common bearer-token forms without echoing a key fragment.
 */
export function redactSecret(text: string, secret?: string): string {
  let out = text
  if (secret) out = out.split(secret).join('[redacted]')
  out = out.replace(/(["']?authorization["']?\s*[:=]\s*["']?)?bearer\s+[A-Za-z0-9._~+/=-]+/gi, '[redacted bearer token]')
  out = out.replace(/((?:["']?(?:x-api-key|api[_-]?key|token|secret)["']?)\s*[:=]\s*["']?)[^\s,;'"\}]+/gi, '$1[redacted]')
  return out
}

export function safeErrorText(error: unknown, secret?: string): string {
  return redactSecret(errorMessage(error), secret)
}

export function asFiniteNonNegativeInt(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : fallback
}
