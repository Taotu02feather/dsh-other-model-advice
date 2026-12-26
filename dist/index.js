import { loadCharter, renderCharter, charterFile } from './charter.js';
import { resolveConfig } from './config.js';
import { LedgerWriter } from './ledger.js';
import { createProvider } from './providers/registry.js';
import { QuotaService } from './quota.js';
import { AdvisorRuntime } from './runtime.js';
import { AdvisorStore } from './storage.js';
import { registerAdvisorTools } from './tools.js';
export const name = 'dsh-other-model-advice';
export const inject = ['tools', 'systemPrompt', 'credentials', 'storageDomain'];
function resolveFsService(ctx) {
    const fsCandidate = ctx.get('fs');
    return fsCandidate && typeof fsCandidate === 'object'
        && typeof fsCandidate.resolve === 'function'
        && typeof fsCandidate.readText === 'function'
        ? fsCandidate
        : undefined;
}
/**
 * Host-only bundle entry. Async effects are awaited by DSH before activation,
 * and all registered resources are torn down in reverse order on unload/HMR.
 */
export async function apply(ctx, rawConfig) {
    const config = resolveConfig(rawConfig);
    const adapter = createProvider(config);
    const resolveCredential = async (ref) => {
        const hit = await ctx.credentials.resolve(ref);
        const value = typeof hit?.value === 'string' ? hit.value.trim() : '';
        return value !== '' ? value : undefined;
    };
    const store = await AdvisorStore.open(ctx.storageDomain);
    const cleanups = [];
    let quota;
    let cleaned = false;
    const cleanup = async () => {
        if (cleaned)
            return;
        cleaned = true;
        try {
            quota?.stop();
        }
        catch {
            // Cleanup continues so the storage handle is always released.
        }
        for (const dispose of cleanups.reverse()) {
            try {
                await dispose();
            }
            catch {
                // A failing disposer must not prevent releasing remaining resources.
            }
        }
        try {
            await store.close();
        }
        catch {
            // Unmount is already in progress; the facility also closes leaked domains.
        }
    };
    try {
        ctx.effect(() => cleanup);
        const quotaService = new QuotaService({
            config,
            adapter,
            resolveCredential: () => resolveCredential(config.credentialRef),
        });
        quota = quotaService;
        const ledger = new LedgerWriter(config.ledgerPath);
        const runtime = new AdvisorRuntime({
            config,
            store,
            adapter,
            ledger,
            quota: quotaService,
            getFs: () => resolveFsService(ctx),
            resolveCredential,
        });
        const toolDisposer = registerAdvisorTools(ctx, runtime);
        cleanups.push(toolDisposer);
        if (config.injectCharter) {
            const path = charterFile(config.charterPath);
            const loaded = await loadCharter(path, runtime.getDefaultModel());
            if (loaded.fallback)
                ctx.logger?.warn?.('dsh-other-model-advice: charter file is missing or empty; using the built-in fallback charter.');
            const dispose = ctx.systemPrompt.section({
                name: 'dsh-other-model-advice-charter',
                order: config.promptOrder,
                interpolate: false,
                text: () => renderCharter(loaded.template, runtime.getDefaultModel()),
            });
            cleanups.push(dispose);
        }
        if (config.injectQuota) {
            const dispose = ctx.systemPrompt.context({
                name: 'dsh-other-model-advice-quota',
                order: config.promptOrder + 1,
                interpolate: false,
                required: true,
                text: () => runtime.getQuotaText(),
            });
            cleanups.push(dispose);
        }
        quotaService.start();
    }
    catch (error) {
        await cleanup();
        throw error;
    }
}
