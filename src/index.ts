import { loadCharter, renderCharter, charterFile } from './charter.js'
import { resolveConfig } from './config.js'
import { LedgerWriter } from './ledger.js'
import type { ProviderAdapter } from './providers/types.js'
import { createProvider } from './providers/registry.js'
import { QuotaService } from './quota.js'
import type { FsLike } from './references.js'
import { AdvisorRuntime } from './runtime.js'
import { AdvisorStore, type StorageDomainFacility } from './storage.js'
import { registerAdvisorTools, type ToolsHostLike } from './tools.js'

export const name = 'dsh-other-model-advice'
export const inject = ['tools', 'systemPrompt', 'credentials', 'storageDomain']

interface CredentialsHostLike {
  resolve(ref: unknown): Promise<{ value?: unknown; source?: unknown } | undefined>
}

interface PromptTextHostLike {
  section(section: { name: string; order: number; text: string | (() => string); interpolate?: boolean }): () => void
  context(context: { name: string; order: number; text: string | (() => string); interpolate?: boolean; required?: boolean }): () => void
}

export interface PluginContextLike extends ToolsHostLike {
  systemPrompt: PromptTextHostLike
  credentials: CredentialsHostLike
  storageDomain: StorageDomainFacility
  get(name: string): unknown
  effect(execute: () => (() => void | Promise<void>)): unknown
  logger?: { warn?(message: string): void; info?(message: string): void }
}

function resolveFsService(ctx: PluginContextLike): FsLike | undefined {
  const fsCandidate = ctx.get('fs')
  return fsCandidate && typeof fsCandidate === 'object'
    && typeof (fsCandidate as FsLike).resolve === 'function'
    && typeof (fsCandidate as FsLike).readText === 'function'
    ? (fsCandidate as FsLike)
    : undefined
}

/**
 * Host-only bundle entry. Async effects are awaited by DSH before activation,
 * and all registered resources are torn down in reverse order on unload/HMR.
 */
export async function apply(ctx: PluginContextLike, rawConfig?: unknown): Promise<void> {
  const config = resolveConfig(rawConfig)
  const adapter: ProviderAdapter = createProvider(config)
  const resolveCredential = async (ref: string): Promise<string | undefined> => {
    const hit = await ctx.credentials.resolve(ref)
    const value = typeof hit?.value === 'string' ? hit.value.trim() : ''
    return value !== '' ? value : undefined
  }

  const store = await AdvisorStore.open(ctx.storageDomain)
  const cleanups: Array<() => void | Promise<void>> = []
  let quota: QuotaService | undefined
  let cleaned = false
  const cleanup = async (): Promise<void> => {
    if (cleaned) return
    cleaned = true
    try {
      quota?.stop()
    } catch {
      // Cleanup continues so the storage handle is always released.
    }
    for (const dispose of cleanups.reverse()) {
      try {
        await dispose()
      } catch {
        // A failing disposer must not prevent releasing remaining resources.
      }
    }
    try {
      await store.close()
    } catch {
      // Unmount is already in progress; the facility also closes leaked domains.
    }
  }

  try {
    ctx.effect(() => cleanup)
    const quotaService = new QuotaService({
      config,
      adapter,
      resolveCredential: () => resolveCredential(config.credentialRef),
    })
    quota = quotaService
    const ledger = new LedgerWriter(config.ledgerPath)
    const runtime = new AdvisorRuntime({
      config,
      store,
      adapter,
      ledger,
      quota: quotaService,
      getFs: () => resolveFsService(ctx),
      resolveCredential,
    })

    const toolDisposer = registerAdvisorTools(ctx, runtime)
    cleanups.push(toolDisposer)

    if (config.injectCharter) {
      const path = charterFile(config.charterPath)
      const loaded = await loadCharter(path, runtime.getDefaultModel())
      if (loaded.fallback) ctx.logger?.warn?.('dsh-other-model-advice: charter file is missing or empty; using the built-in fallback charter.')
      const dispose = ctx.systemPrompt.section({
        name: 'dsh-other-model-advice-charter',
        order: config.promptOrder,
        interpolate: false,
        text: () => renderCharter(loaded.template, runtime.getDefaultModel()),
      })
      cleanups.push(dispose)
    }

    if (config.injectQuota) {
      const dispose = ctx.systemPrompt.context({
        name: 'dsh-other-model-advice-quota',
        order: config.promptOrder + 1,
        interpolate: false,
        required: true,
        text: () => runtime.getQuotaText(),
      })
      cleanups.push(dispose)
    }

    quotaService.start()
  } catch (error) {
    await cleanup()
    throw error
  }
}
