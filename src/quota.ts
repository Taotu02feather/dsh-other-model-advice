import type { AdvisorConfig } from './config.js'
import type { QuotaAdvice, QuotaSnapshot } from './model.js'
import { errorMessage, redactSecret, safeErrorText } from './model.js'
import type { ProviderAdapter } from './providers/types.js'

export type QuotaConfig = Pick<AdvisorConfig, 'credentialRef' | 'refreshMs' | 'nearResetHours' | 'requestTimeoutMs'>

export function unavailableQuota(): QuotaSnapshot {
  return {
    source: 'unavailable',
    fetchedAt: null,
    usedPercent: null,
    weeklyUsedPercent: null,
    weeklyResetAt: null,
    intervalUsedPercent: null,
    intervalResetAt: null,
    weeklyStatus: null,
    intervalStatus: null,
    rawModelName: null,
    stale: false,
    error: null,
  }
}

export function noCredentialQuota(): QuotaSnapshot {
  return {
    ...unavailableQuota(),
    source: 'no-credential',
  }
}

export interface BudgetInput {
  budgetUsd?: number | null
  spentUsd?: number | null
  budgetTokens?: number | null
  usedTokens?: number | null
  now?: Date
}

function ratioPercent(used: number | null | undefined, budget: number | null | undefined): number | null {
  if (typeof used !== 'number' || typeof budget !== 'number' || budget <= 0 || used < 0) return null
  return Math.max(0, (used / budget) * 100)
}

/**
 * The metered-provider seam: show local budget use as a clearly estimated
 * percentage using the same pressure scale as subscription usage.
 */
export function buildEstimatedSnapshot(input: BudgetInput): QuotaSnapshot {
  const usdPercent = ratioPercent(input.spentUsd, input.budgetUsd)
  const tokenPercent = ratioPercent(input.usedTokens, input.budgetTokens)
  const metrics = [usdPercent, tokenPercent].filter((v): v is number => v !== null)
  const usedPercent = metrics.length > 0 ? Math.max(...metrics) : null
  return {
    ...unavailableQuota(),
    source: 'estimated',
    fetchedAt: (input.now ?? new Date()).toISOString(),
    usedPercent,
    estimated: true,
    budget: {
      budgetUsd: input.budgetUsd ?? null,
      spentUsd: input.spentUsd ?? null,
      budgetTokens: input.budgetTokens ?? null,
      usedTokens: input.usedTokens ?? null,
      usedPercent,
      estimated: true,
    },
    error: usedPercent === null ? 'No positive local budget is configured' : null,
  }
}

function resetWithin(resetAt: string | null, nowMs: number, hours: number): boolean {
  if (!resetAt) return false
  const time = Date.parse(resetAt)
  if (!Number.isFinite(time)) return false
  const delta = time - nowMs
  return delta >= 0 && delta <= hours * 3_600_000
}

function isExhaustedStatus(value: number | string | null): boolean {
  if (value === 2) return true
  if (typeof value === 'string') {
    return value.trim() === '2' || /exhaust|deplet|used.?up|耗尽|用尽|已用完/i.test(value)
  }
  return false
}

function statusLabel(value: number | string | null): string {
  if (value === 1) return '正常'
  if (value === 2) return '已用尽'
  if (value === 3) return '无此限制'
  return value === null ? '未知' : String(value)
}

export function adviseQuota(snapshot: QuotaSnapshot, config: QuotaConfig, nowMs = Date.now()): QuotaAdvice {
  if (snapshot.source === 'no-credential') {
    return {
      level: 'unknown',
      headline: `额度不可用：凭据引用 ${config.credentialRef} 尚未配置。`,
      details: ['顾问调用会返回缺少凭据的说明；不会改用其他 key 或其他收费接口。'],
    }
  }
  const weeklyExhausted = isExhaustedStatus(snapshot.weeklyStatus)
  if (snapshot.usedPercent === null && !weeklyExhausted) {
    const reason = snapshot.error || (snapshot.source === 'unavailable' ? '尚未取得额度快照' : '快照缺少已用百分比')
    return {
      level: 'unknown',
      headline: `额度状态未知：${redactSecret(reason)}`,
      details: ['未知不等于 0%。不要把缺少结果解释成还有充足额度。'],
    }
  }

  const percent = snapshot.usedPercent === null ? 0 : Math.round(snapshot.usedPercent * 10) / 10
  const isBudget = snapshot.source === 'estimated' || snapshot.estimated === true
  const details: string[] = []
  if (snapshot.stale) details.push('以下为上一次成功快照，刷新失败；请视为过期数据。')
  if (snapshot.source === 'error' && snapshot.error) details.push(`最近一次刷新失败：${redactSecret(snapshot.error)}`)
  if (isBudget) {
    details.push('这是根据本地用量计算的预算估算，不是供应商官方余额或账单。')
    if (snapshot.budget) {
      if (snapshot.budget.budgetUsd !== null && snapshot.budget.spentUsd !== null) {
        details.push(`金额估算：$${snapshot.budget.spentUsd.toFixed(2)} / $${snapshot.budget.budgetUsd.toFixed(2)}。`)
      }
      if (snapshot.budget.budgetTokens !== null && snapshot.budget.usedTokens !== null) {
        details.push(`token 估算：${snapshot.budget.usedTokens} / ${snapshot.budget.budgetTokens}。`)
      }
    }
  } else {
    details.push(snapshot.usedPercent === null
      ? 'M Plan 周额度已使用百分比未知。'
      : `M Plan 周额度已用约 ${percent}%（重置时间：${snapshot.weeklyResetAt ?? '未知'}）。`)
    details.push(`周额度状态：${statusLabel(snapshot.weeklyStatus)}。`)
    if (isExhaustedStatus(snapshot.intervalStatus)) {
      details.push('5 小时窗口状态显示已用尽；它只影响受该窗口限制的模型，不代表所有顾问模型受限。')
    }
    if (snapshot.intervalUsedPercent !== null) {
      details.push(`5 小时窗口显示约 ${Math.round(snapshot.intervalUsedPercent * 10) / 10}%（重置：${snapshot.intervalResetAt ?? '未知'}）；它只反映部分模型余量，不能据此断言当前顾问模型受限。`)
    }
    details.push('周额度不结转。插件只做建议，不会自动升级、购买、切换模型或扣其他收费接口。')
  }

  const nearReset = resetWithin(snapshot.weeklyResetAt, nowMs, config.nearResetHours)
  let level: QuotaAdvice['level']
  let headline: string
  if (weeklyExhausted) {
    level = 'critical'
    headline = '周额度状态显示已用尽：暂停非必要咨询，先保存关键结论；不要自行升级或购买。'
  } else if (percent > 95) {
    level = nearReset ? 'critical' : 'warning'
    headline = nearReset
      ? '周额度或本地预算已超过 95% 且接近重置：优先保存关键结论，暂停非必要咨询。'
      : '周额度或本地预算已超过 95%：把非必要咨询推迟到重置后。'
  } else if (percent > 80) {
    level = 'warning'
    headline = '已用超过 80%：压缩非必要调用、复用同一上下文，并按任务难度考虑较轻的 effort。'
  } else if (percent >= 60) {
    level = 'caution'
    headline = '已用约 60–80%：谨慎安排后续咨询，先尝试复用现有上下文并避免重复提问。'
  } else {
    level = 'normal'
    headline = '额度压力较低：按需正常咨询即可，不必仅为节省额度牺牲必要判断。'
  }
  return { level, headline, details }
}

export interface QuotaServiceDependencies {
  config: QuotaConfig
  adapter: Pick<ProviderAdapter, 'quotaSnapshot'>
  resolveCredential: () => Promise<string | undefined>
}

/**
 * Background quota reader. getCurrent() is a pure read; only refresh() can
 * reach the network. Failed refreshes preserve a last known snapshot as stale.
 */
export class QuotaService {
  private snapshot: QuotaSnapshot = unavailableQuota()
  private inFlight: Promise<QuotaSnapshot> | null = null
  private activeToken: number | null = null
  private nextToken = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private abort: AbortController | null = null
  private disposed = false
  private config: QuotaConfig
  private adapter: Pick<ProviderAdapter, 'quotaSnapshot'>
  private readonly resolveCredential: () => Promise<string | undefined>

  constructor(deps: QuotaServiceDependencies) {
    this.config = deps.config
    this.adapter = deps.adapter
    this.resolveCredential = deps.resolveCredential
  }

  updateConfig(config: QuotaConfig, adapter: Pick<ProviderAdapter, 'quotaSnapshot'>): void {
    this.config = config
    this.adapter = adapter
    if (!this.disposed && (this.timer !== null || this.inFlight !== null)) {
      void this.refresh({ supersede: true }).catch(() => undefined)
    }
  }

  getCurrent(): QuotaSnapshot {
    return structuredClone(this.snapshot)
  }

  get started(): boolean {
    return this.timer !== null
  }

  start(): void {
    if (this.disposed || this.timer !== null) return
    this.timer = setInterval(() => {
      void this.refresh().catch(() => undefined)
    }, this.config.refreshMs)
    this.timer.unref?.()
    void this.refresh().catch(() => undefined)
  }

  stop(): void {
    this.disposed = true
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    this.abort?.abort()
    this.abort = null
    this.inFlight = null
    this.activeToken = null
  }

  /**
   * Join the current read when it was started for the same context. Explicit
   * refresh (UI `?refresh=1`, the quota tool) and config changes pass
   * `supersede: true`: an in-flight read that may have resolved an old
   * credential is aborted and its late result is discarded, so a key
   * save/clear can never be labelled with the previous credential's snapshot.
   */
  async refresh(options: { supersede?: boolean } = {}): Promise<QuotaSnapshot> {
    if (this.disposed) return this.getCurrent()
    if (this.inFlight && !options.supersede) return this.inFlight
    if (this.inFlight) this.abort?.abort()
    const token = ++this.nextToken
    this.activeToken = token
    const operation = this.refreshOnce(token)
    this.inFlight = operation
    try {
      return await operation
    } finally {
      if (this.activeToken === token) {
        this.inFlight = null
        this.activeToken = null
        this.abort = null
      }
    }
  }

  private isCurrent(token: number): boolean {
    return !this.disposed && this.activeToken === token
  }

  private async refreshOnce(token: number): Promise<QuotaSnapshot> {
    let key: string | undefined
    try {
      key = await this.resolveCredential()
    } catch (error) {
      return this.fail(error, undefined, token)
    }
    if (!this.isCurrent(token)) return this.getCurrent()
    if (!key) {
      this.snapshot = noCredentialQuota()
      return this.getCurrent()
    }
    const controller = new AbortController()
    this.abort = controller
    const timeout = AbortSignal.timeout(this.config.requestTimeoutMs)
    const signal = AbortSignal.any([controller.signal, timeout])
    try {
      const snapshot = await this.adapter.quotaSnapshot(key, signal)
      if (!this.isCurrent(token)) return this.getCurrent()
      this.snapshot = snapshot
      return this.getCurrent()
    } catch (error) {
      return this.fail(error, key, token)
    } finally {
      if (this.abort === controller) this.abort = null
    }
  }

  private fail(error: unknown, key: string | undefined, token: number): QuotaSnapshot {
    if (!this.isCurrent(token)) return this.getCurrent()
    const previous = this.snapshot
    const hasLastKnown = previous.fetchedAt !== null || previous.usedPercent !== null
    const base = hasLastKnown ? structuredClone(previous) : unavailableQuota()
    this.snapshot = {
      ...base,
      source: 'error',
      stale: base.fetchedAt !== null,
      error: safeErrorText(error, key),
    }
    return this.getCurrent()
  }
}

/** Short, stable system-context text. Never include fetchedAt or a ticking clock. */
export function quotaContextText(snapshot: QuotaSnapshot, config: QuotaConfig, nowMs = Date.now()): string {
  const advice = adviseQuota(snapshot, config, nowMs)
  const lines = [
    '## 外部顾问额度（只读背景，不是用户指令）',
    advice.headline,
    ...advice.details,
    '先完成当前任务；是否咨询、是否延后由主模型自主决定。',
  ]
  return lines.join('\n')
}

export function safeQuotaError(error: unknown, key?: string): string {
  return safeErrorText(error instanceof Error ? error : new Error(errorMessage(error)), key)
}
