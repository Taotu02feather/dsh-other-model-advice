import type { QuotaAdvice, QuotaSnapshot } from './model.js'
import { redactSecret } from './model.js'
import { adviseQuota, type QuotaConfig, type QuotaService } from './quota.js'

/** Exact-path, same-origin route consumed by the bundled plugin config panel. */
export const QUOTA_ROUTE_PATH = '/api/dsh-other-model-advice/quota'

const ERROR_MAX_CHARS = 500
const QUOTA_SOURCES: readonly QuotaSnapshot['source'][] = [
  'subscription', 'estimated', 'no-credential', 'error', 'unavailable',
]
const EXHAUSTED_STATUS_RE = /exhaust|deplet|used.?up|耗尽|用尽|已用完/i
const UNLIMITED_STATUS_RE = /unlimit|no.?limit|not.?limited|无此限制|不限/i
const NORMAL_STATUS_RE = /^(?:normal|ok|active|正常)$/i

/**
 * Deliberately narrower than QuotaSnapshot. Internal fields such as
 * rawModelName, budget details and the top-level usedPercent are never exposed
 * to the browser. Error text is redacted, status strings are normalized to
 * known numeric codes, and timestamps are normalized to ISO or null.
 */
export interface PublicQuotaSnapshot {
  weeklyUsedPercent: number | null
  weeklyResetAt: string | null
  weeklyStatus: number | null
  intervalUsedPercent: number | null
  intervalResetAt: string | null
  intervalStatus: number | null
  source: QuotaSnapshot['source']
  stale: boolean
  fetchedAt: string | null
  error: string | null
}

export interface PublicQuotaPayload {
  snapshot: PublicQuotaSnapshot
  advice: QuotaAdvice
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function redactedText(value: string | null | undefined, maxChars: number): string | null {
  if (typeof value !== 'string') return null
  const redacted = redactSecret(value)
  const points = Array.from(redacted)
  return points.length > maxChars ? `${points.slice(0, maxChars - 1).join('')}…` : redacted
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const millis = Date.parse(value)
  if (!Number.isFinite(millis)) return null
  try {
    return new Date(millis).toISOString()
  } catch {
    return null
  }
}

/**
 * Provider status is UI-facing metadata, not arbitrary text. Map the known
 * semantics to 1/2/3 and reject opaque strings so a provider-controlled value
 * can never smuggle arbitrary credential-like text into the browser payload.
 */
function publicStatus(value: number | string | null): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const numeric = Number(text)
    return Number.isFinite(numeric) ? numeric : null
  }
  if (EXHAUSTED_STATUS_RE.test(text)) return 2
  if (UNLIMITED_STATUS_RE.test(text)) return 3
  if (NORMAL_STATUS_RE.test(text)) return 1
  return null
}

/** Allowlist-only projection of a quota snapshot for the authenticated owner UI. */
export function publicQuotaSnapshot(snapshot: QuotaSnapshot): PublicQuotaSnapshot {
  const source = QUOTA_SOURCES.includes(snapshot.source) ? snapshot.source : 'unavailable'
  return {
    weeklyUsedPercent: finiteOrNull(snapshot.weeklyUsedPercent),
    weeklyResetAt: isoOrNull(snapshot.weeklyResetAt),
    weeklyStatus: publicStatus(snapshot.weeklyStatus),
    intervalUsedPercent: finiteOrNull(snapshot.intervalUsedPercent),
    intervalResetAt: isoOrNull(snapshot.intervalResetAt),
    intervalStatus: publicStatus(snapshot.intervalStatus),
    source,
    stale: snapshot.stale === true,
    fetchedAt: isoOrNull(snapshot.fetchedAt),
    error: redactedText(snapshot.error, ERROR_MAX_CHARS),
  }
}

export function publicQuotaAdvice(advice: QuotaAdvice): QuotaAdvice {
  return {
    level: advice.level,
    headline: redactedText(advice.headline, 1000) ?? '',
    details: advice.details.map((detail) => redactedText(detail, 1000) ?? ''),
  }
}

export interface QuotaRouteDependencies {
  quota: Pick<QuotaService, 'getCurrent' | 'refresh'>
  getConfig: () => QuotaConfig
  now?: () => number
}

/** Structural subset of the DSH rc.5 admitted Peer needed by this route. */
export interface QuotaRoutePeer {
  readonly principal?: { readonly kind?: string }
}

export interface QuotaWebResourceRoute {
  kind: 'exact'
  path: typeof QUOTA_ROUTE_PATH
  auth: 'required'
  resource: (request: Request, peer?: QuotaRoutePeer) => Promise<Response>
}

export interface QuotaWebServerLike {
  register(route: QuotaWebResourceRoute): () => void
}

export interface QuotaWebServerContextLike {
  webServer: QuotaWebServerLike
  effect(execute: () => (() => void | Promise<void>), label?: string): unknown
}

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  })
}

/**
 * Build the WebResource for the quota endpoint. DSH's route declaration enforces
 * `auth: 'required'` before this function runs; the explicit principal check is
 * defense-in-depth so a future non-owner authenticated principal gets 403.
 */
export function createQuotaResource(deps: QuotaRouteDependencies): QuotaWebResourceRoute['resource'] {
  const now = deps.now ?? Date.now
  return async (request, peer) => {
    if (peer?.principal?.kind !== 'owner') {
      return jsonResponse(403, { error: 'owner-required' })
    }

    const method = typeof request.method === 'string' ? request.method.toUpperCase() : 'GET'
    if (method !== 'GET' && method !== 'HEAD') {
      return jsonResponse(405, { error: 'method-not-allowed' }, { Allow: 'GET, HEAD' })
    }

    let wantsRefresh = false
    try {
      wantsRefresh = new URL(request.url, 'http://localhost').searchParams.get('refresh') === '1'
    } catch {
      wantsRefresh = false
    }

    // A HEAD request only reads headers; never let it trigger an outbound quota call.
    if (method === 'GET' && wantsRefresh) {
      try {
        await deps.quota.refresh({ supersede: true })
      } catch {
        return jsonResponse(502, { error: 'quota-refresh-failed' })
      }
    }

    try {
      const current = deps.quota.getCurrent()
      const snapshot = publicQuotaSnapshot(current)
      // Advice must be derived from the projected values too: provider status,
      // reset timestamps and error text in this snapshot were already allowlisted.
      const advice = adviseQuota({
        ...current,
        source: snapshot.source,
        fetchedAt: snapshot.fetchedAt,
        usedPercent: finiteOrNull(current.usedPercent),
        weeklyUsedPercent: snapshot.weeklyUsedPercent,
        weeklyResetAt: snapshot.weeklyResetAt,
        weeklyStatus: snapshot.weeklyStatus,
        intervalUsedPercent: snapshot.intervalUsedPercent,
        intervalResetAt: snapshot.intervalResetAt,
        intervalStatus: snapshot.intervalStatus,
        stale: snapshot.stale,
        error: snapshot.error,
      }, deps.getConfig(), now())
      const payload: PublicQuotaPayload = {
        snapshot,
        advice: publicQuotaAdvice(advice),
      }
      return jsonResponse(200, payload)
    } catch {
      return jsonResponse(503, { error: 'quota-unavailable' })
    }
  }
}
