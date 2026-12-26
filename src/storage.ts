import { createHash } from 'node:crypto'
import { z } from 'zod'
import { EFFORTS, MODES, type ContentBlock, type Effort, type Mode, type ModelRef, type Stats, type Usage } from './model.js'

export const DOMAIN_NAME = 'dsh_other_model_advice'
export const DOMAIN_VERSION = 1

const usageSchema = z.object({
  input: z.number().int().nonnegative(),
  output: z.number().int().nonnegative(),
  cacheRead: z.number().int().nonnegative(),
  cacheCreate: z.number().int().nonnegative(),
})

const statsSchema = usageSchema.extend({
  calls: z.number().int().nonnegative(),
})

const contentSchema = z.array(z.record(z.string(), z.unknown()))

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
})
export type TurnRecord = z.infer<typeof turnSchema>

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
})
export type ContextRecord = z.infer<typeof contextSchema>

export const sessionSchema = z.object({
  ownerSessionId: z.string().min(1),
  currentContextKey: z.string().nullable(),
  currentContextId: z.string().nullable(),
  recentModels: z.array(z.object({
    providerId: z.string().min(1),
    model: z.string().min(1),
  })),
  updatedAt: z.string().min(1),
})
export type SessionRecord = z.infer<typeof sessionSchema>

export const globalSchema = z.object({
  defaultModel: z.string().nullable(),
  updatedAt: z.string().nullable(),
})
export type GlobalRecord = z.infer<typeof globalSchema>

export const DOMAIN_SPEC = {
  name: DOMAIN_NAME,
  version: DOMAIN_VERSION,
  layout: 'per-record' as const,
  global: {
    schema: globalSchema,
    initial: { defaultModel: null, updatedAt: null } as GlobalRecord,
  },
  tables: {
    contexts: { valueSchema: contextSchema },
    turns: { valueSchema: turnSchema },
    sessions: { valueSchema: sessionSchema },
  },
}

export interface KvTableLike<V> {
  get(key: string): V | undefined
  entries(): IterableIterator<[string, V]>
  keys(): IterableIterator<string>
  readonly size: number
  put(key: string, value: V): Promise<void>
  delete(key: string): Promise<boolean>
  deleteMany(keys: readonly string[]): Promise<number>
}

export interface AdvisorDomain {
  readonly global: {
    get(): GlobalRecord
    set(value: GlobalRecord): Promise<void>
  }
  table(name: 'contexts'): KvTableLike<ContextRecord>
  table(name: 'turns'): KvTableLike<TurnRecord>
  table(name: 'sessions'): KvTableLike<SessionRecord>
  close(): Promise<void>
}

export interface StorageDomainFacility {
  open(spec: typeof DOMAIN_SPEC): Promise<AdvisorDomain>
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

export function sessionKey(ownerSessionId: string): string {
  return sha256Hex(ownerSessionId)
}

export function turnKey(contextId: string, seq: number): string {
  return `${contextId}_${String(seq).padStart(6, '0')}`
}

export function emptyStats(): Stats {
  return { calls: 0, input: 0, output: 0, cacheRead: 0, cacheCreate: 0 }
}

export function emptySession(ownerSessionId: string, now: string): SessionRecord {
  return {
    ownerSessionId,
    currentContextKey: null,
    currentContextId: null,
    recentModels: [],
    updatedAt: now,
  }
}

export class AdvisorStore {
  constructor(private readonly domain: AdvisorDomain) {}

  static async open(facility: StorageDomainFacility): Promise<AdvisorStore> {
    return new AdvisorStore(await facility.open(DOMAIN_SPEC))
  }

  async close(): Promise<void> {
    await this.domain.close()
  }

  getGlobal(): GlobalRecord {
    return structuredClone(this.domain.global.get())
  }

  async setDefaultModel(model: string, now: string): Promise<GlobalRecord> {
    const next: GlobalRecord = { defaultModel: model, updatedAt: now }
    await this.domain.global.set(next)
    return structuredClone(next)
  }

  getSession(ownerSessionId: string): SessionRecord | undefined {
    const record = this.domain.table('sessions').get(sessionKey(ownerSessionId))
    return record === undefined ? undefined : structuredClone(record)
  }

  async putSession(record: SessionRecord): Promise<void> {
    await this.domain.table('sessions').put(sessionKey(record.ownerSessionId), structuredClone(record))
  }

  getContext(id: string): ContextRecord | undefined {
    const record = this.domain.table('contexts').get(id)
    return record === undefined ? undefined : structuredClone(record)
  }

  async putContext(record: ContextRecord): Promise<void> {
    await this.domain.table('contexts').put(record.id, structuredClone(record))
  }

  allContexts(): ContextRecord[] {
    return Array.from(this.domain.table('contexts').entries(), ([, record]) => structuredClone(record))
  }

  contextsForSession(ownerSessionId: string): ContextRecord[] {
    return this.allContexts()
      .filter((record) => record.ownerSessionId === ownerSessionId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  activeFor(ownerSessionId: string, contextKey: string): ContextRecord | undefined {
    return this.contextsForSession(ownerSessionId)
      .find((record) => record.contextKey === contextKey && record.status === 'active')
  }

  turnsFor(contextId: string): TurnRecord[] {
    const turns: TurnRecord[] = []
    for (const [, turn] of this.domain.table('turns').entries()) {
      if (turn.contextId === contextId) turns.push(structuredClone(turn))
    }
    return turns.sort((a, b) => a.seq - b.seq)
  }

  async appendTurn(turn: TurnRecord): Promise<void> {
    const key = turnKey(turn.contextId, turn.seq)
    if (this.domain.table('turns').get(key) !== undefined) {
      throw new Error(`Turn sequence collision for ${turn.contextId} seq ${turn.seq}`)
    }
    await this.domain.table('turns').put(key, structuredClone(turn))
  }

  async deleteContext(contextId: string): Promise<void> {
    const keys = Array.from(this.domain.table('turns').entries())
      .filter(([, turn]) => turn.contextId === contextId)
      .map(([key]) => key)
    if (keys.length > 0) await this.domain.table('turns').deleteMany(keys)
    await this.domain.table('contexts').delete(contextId)
  }

  async pruneArchived(ownerSessionId: string, maxArchived: number): Promise<number> {
    const archived = this.contextsForSession(ownerSessionId)
      .filter((record) => record.status === 'archived')
      .sort((a, b) => (a.archivedAt ?? a.updatedAt).localeCompare(b.archivedAt ?? b.updatedAt))
    let removed = 0
    while (archived.length > Math.max(0, maxArchived)) {
      const oldest = archived.shift()
      if (!oldest) break
      await this.deleteContext(oldest.id)
      removed += 1
    }
    return removed
  }
}

export type { ContentBlock, Effort, Mode, ModelRef, Stats, Usage }
