import { MinimaxAdapter } from './minimax.js';
/**
 * One registry entry per implemented provider. A future provider adds an
 * adapter here; context, persistence, tools and ledger remain unchanged.
 */
export function createProvider(config, fetchImpl) {
    if (config.providerId === 'minimax')
        return new MinimaxAdapter(config, fetchImpl);
    throw new Error(`dsh-other-model-advice: no adapter registered for providerId ${String(config.providerId)}`);
}
export function supportsProtocol(adapter, api) {
    return adapter.api === api;
}
