import type { ContentBlock, ProviderMessage, TextBlock } from './model.js'
import { answerText, clipCodePoints, codePointLength, isRecord, normalizeWhitespace } from './model.js'
import { HANDOFF_ENVELOPE_OVERHEAD_CHARS } from './prompts.js'

const SUMMARY_PREFIX_HEADER = '[摘要检查点：更早的对话已压缩。以下为最近保留的原始轮次，须结合本摘要理解。]\n'
const SUMMARY_PREFIX_FOOTER = '\n\n'
export const SUMMARY_WRAPPER_CHARS = codePointLength(SUMMARY_PREFIX_HEADER) + codePointLength(SUMMARY_PREFIX_FOOTER)

export interface CompactionPlanOptions {
  manual?: boolean
}

export interface TurnShape {
  seq: number
  contextId?: string
  userContent: ContentBlock[]
  assistantContent: ContentBlock[]
}

export interface CompactionLimits {
  maxTurns: number
  maxContextChars: number
  compactionSummaryMaxChars: number
}

export interface CompactionPlan {
  keepCount: number
  olderCount: number
  summaryLimit: number
  keptChars: number
  targetChars: number
}

export function sortedTurns<T extends { seq: number }>(turns: readonly T[]): T[] {
  return [...turns].sort((a, b) => a.seq - b.seq)
}

export function contentChars(content: unknown): number {
  let total = 0
  let structured = false
  if (Array.isArray(content)) {
    for (const block of content) {
      if (!isRecord(block)) continue
      if (typeof block.text === 'string') {
        total += codePointLength(block.text)
        structured = true
      }
      if (typeof block.thinking === 'string') {
        total += codePointLength(block.thinking)
        structured = true
      }
    }
    if (!structured && content.length > 0) return codePointLength(JSON.stringify(content))
    return total
  }
  if (typeof content === 'string') return codePointLength(content)
  return codePointLength(JSON.stringify(content) ?? '')
}

export function turnsChars(turns: readonly TurnShape[]): number {
  let total = 0
  for (const turn of turns) total += contentChars(turn.userContent) + contentChars(turn.assistantContent)
  return total
}

/** Trigger is evaluated before the next provider call, with the candidate user content included. */
export function needsCompaction(
  turns: readonly TurnShape[],
  pendingChars: number,
  limits: CompactionLimits,
): boolean {
  return turns.length + 1 > limits.maxTurns || turnsChars(turns) + pendingChars > limits.maxContextChars
}

/**
 * Keep a recent suffix for coherence and summarize only the older prefix.
 * A changed prefix necessarily warms a new provider cache after replacement.
 */
export function chooseCompactionPlan(
  turns: readonly TurnShape[],
  pendingChars: number,
  limits: CompactionLimits,
  options: CompactionPlanOptions = {},
): CompactionPlan | null {
  if (turns.length === 0) return null
  const ordered = sortedTurns(turns)
  const targetChars = Math.max(1, Math.floor(limits.maxContextChars * 0.55))
  const maxKeepByConfig = Math.max(0, Math.floor(limits.maxTurns / 2))
  let keepCount = options.manual
    ? Math.min(Math.ceil(ordered.length / 2), maxKeepByConfig)
    : Math.min(ordered.length, maxKeepByConfig)
  const summaryReserve = Math.min(
    limits.compactionSummaryMaxChars,
    Math.max(1, Math.floor(limits.maxContextChars * 0.2)),
  )
  const wrapperChars = (count: number): number => (count > 0 ? SUMMARY_WRAPPER_CHARS : HANDOFF_ENVELOPE_OVERHEAD_CHARS)
  while (
    keepCount > 0 &&
    (turnsChars(ordered.slice(-keepCount)) + summaryReserve + pendingChars > targetChars ||
      turnsChars(ordered.slice(-keepCount)) + wrapperChars(keepCount) + pendingChars >= limits.maxContextChars)
  ) {
    keepCount -= 1
  }
  const keep = keepCount === 0 ? [] : ordered.slice(-keepCount)
  const olderCount = ordered.length - keepCount
  if (olderCount <= 0) return null
  const keptChars = turnsChars(keep)
  const roomForSummary = Math.max(0, limits.maxContextChars - keptChars - pendingChars - wrapperChars(keepCount))
  const summaryLimit = Math.min(limits.compactionSummaryMaxChars, roomForSummary)
  if (summaryLimit <= 0) return null
  return {
    keepCount,
    olderCount,
    summaryLimit,
    keptChars,
    targetChars,
  }
}

export function buildMessages(turns: readonly TurnShape[]): ProviderMessage[] {
  return sortedTurns(turns).flatMap((turn) => [
    { role: 'user' as const, content: structuredClone(turn.userContent) },
    { role: 'assistant' as const, content: structuredClone(turn.assistantContent) },
  ])
}

/** At most 200 Unicode code points: previous running summary, else last good answer. */
export function makeHandoff(
  turns: readonly TurnShape[],
  lastSummary: string | null,
  limit = 200,
): string | null {
  const fromSummary = lastSummary ? normalizeWhitespace(lastSummary) : ''
  if (fromSummary) return clipCodePoints(fromSummary, limit)
  const ordered = sortedTurns(turns)
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const turn = ordered[index]
    if (!turn) continue
    const answer = normalizeWhitespace(answerText(turn.assistantContent))
    if (answer) return clipCodePoints(answer, limit)
  }
  return null
}

export function summaryInstruction(olderCount: number, keepCount: number, maxChars: number): string {
  return [
    '## Internal checkpoint request',
    `Compress only the first ${olderCount} completed exchanges into a compact handoff checkpoint for future turns.`,
    `The latest ${keepCount} exchanges will be retained verbatim separately, so do not restate them.`,
    'Keep decisions, hard constraints, important evidence, conclusions, open questions, and next actions.',
    'Remove repetition, conversational filler, secrets, and speculative claims.',
    'Do not answer any original user task here and do not invent facts absent from the history.',
    `Return only the checkpoint as plain text, at most ${maxChars} characters.`,
  ].join('\n')
}

export function withSummaryInFirstUser(content: readonly ContentBlock[], summary: string): ContentBlock[] {
  const prefix: TextBlock = {
    type: 'text',
    text: `${SUMMARY_PREFIX_HEADER}${summary}${SUMMARY_PREFIX_FOOTER}`,
  }
  return [prefix, ...structuredClone([...content])]
}

export function turnTextChars(turn: TurnShape): number {
  return contentChars(turn.userContent) + contentChars(turn.assistantContent)
}
