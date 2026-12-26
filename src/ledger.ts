import { appendFile, chmod, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { clipCodePoints, redactSecret } from './model.js'

export interface LedgerEntry {
  ts: string
  callId: string
  kind: 'ask' | 'compaction' | 'adoption'
  provider: string | null
  model: string | null
  contextKey: string | null
  weeklyUsedPercent: number | null
  input: number
  output: number
  cacheRead: number
  cacheCreate: number
  purpose: string | null
  adopted: boolean | null
  note: string
}

export type NewLedgerEntry = Omit<LedgerEntry, 'ts'> & { ts?: string }

export const LEDGER_TEXT_LIMIT = 500

export function sanitizeLedgerText(value: string | null | undefined, redact?: string): string | null {
  if (value === undefined || value === null) return null
  let clean = value.trim()
  clean = redactSecret(clean, redact)
  return clipCodePoints(clean, LEDGER_TEXT_LIMIT)
}

/** Append-only JSONL writer: it never reads or rewrites earlier lines. */
export class LedgerWriter {
  private chain: Promise<void> = Promise.resolve()
  private readonly now: () => Date

  constructor(readonly path: string, now: () => Date = () => new Date()) {
    this.now = now
  }

  append(entry: NewLedgerEntry): Promise<LedgerEntry> {
    const record: LedgerEntry = {
      ts: entry.ts ?? this.now().toISOString(),
      callId: entry.callId,
      kind: entry.kind,
      provider: entry.provider,
      model: entry.model,
      contextKey: entry.contextKey,
      weeklyUsedPercent: entry.weeklyUsedPercent,
      input: entry.input,
      output: entry.output,
      cacheRead: entry.cacheRead,
      cacheCreate: entry.cacheCreate,
      purpose: entry.purpose,
      adopted: entry.adopted,
      note: entry.note,
    }
    const operation = this.chain.then(async () => {
      const directory = dirname(this.path)
      await mkdir(directory, { recursive: true, mode: 0o700 })
      await appendFile(this.path, `${JSON.stringify(record)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'a' })
      if (process.platform !== 'win32') await chmod(this.path, 0o600).catch(() => undefined)
      return structuredClone(record)
    })
    this.chain = operation.then(() => undefined, () => undefined)
    return operation
  }
}

export function makeCallId(prefix = 'adv'): string {
  return `${prefix}_${randomUUID()}`
}
