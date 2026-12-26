import type { AdvisorConfig } from '../config.js'
import { MinimaxAdapter, type FetchLike } from './minimax.js'
import type { ProviderAdapter } from './types.js'

/**
 * One registry entry per implemented provider. A future provider adds an
 * adapter here; context, persistence, tools and ledger remain unchanged.
 */
export function createProvider(config: AdvisorConfig, fetchImpl?: FetchLike): ProviderAdapter {
  if (config.providerId === 'minimax') return new MinimaxAdapter(config, fetchImpl)
  throw new Error(`dsh-other-model-advice: no adapter registered for providerId ${String(config.providerId)}`)
}

export function supportsProtocol(adapter: ProviderAdapter, api: string): boolean {
  return adapter.api === api
}
