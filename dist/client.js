window.__ModuleLoader__.load({
  id: 'dsh-other-model-advice',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useId, useRef } = React

    const ENTRY_ID = 'dsh-other-model-advice'
    const NS = 'dshOtherModelAdvice'
    const DEFAULT_REF = 'MINIMAX_M_PLAN_API_KEY'
    const CRED_REF_RE = /^[A-Za-z_][A-Za-z0-9_]*$/
    const LEGAL_KEY_RE = /^[\x21-\x7E]+$/
    const QUICK_MODELS = ['MiniMax-M4', 'MiniMax-M3.1-Flash', 'MiniMax-M3', 'MiniMax-M4-Highspeed']
    const EFFORTS = ['low', 'medium', 'high', 'max']
    const RUNTIME_DEFAULTS = {
      defaultEffort: 'high',
      backgroundByDefault: true,
      maxOutputChars: 4000,
      requestTimeoutMs: 30000,
      mediumTimeoutMs: 90000,
      highTimeoutMs: 180000,
      maxTimeoutMs: 300000,
    }
    const QUOTA_ROUTE = '/api/dsh-other-model-advice/quota'
    const QUOTA_EXHAUSTED_RE = /exhaust|deplet|used.?up|耗尽|用尽|已用完/i

    const zh = {
      title: '外部顾问配置',
      subtitle: '配置顾问订阅凭据、允许的模型清单与接入区域。密钥只写保存在本机 $DSH_HOME/.credentials.yaml，绝不写入插件配置或 Git 仓库。',
      keySection: '订阅凭据（API Key）',
      keyLabel: 'API 密钥',
      keyPlaceholder: '输入新的 MiniMax Go/M Plan API Key（输入时自动遮罩）',
      keyConfigured: '已配置',
      keyUnset: '未配置',
      keyPreview: '当前已保存：{masked}',
      keyShow: '显示',
      keyHide: '隐藏',
      keyClear: '清除已保存密钥',
      keyClearing: '清除中…',
      keyHint: '当前凭据引用名：{ref}。只写存入本机 $DSH_HOME/.credentials.yaml（私有权限），页面永不回显明文。',
      keyInvalid: 'API 密钥只能包含可见 ASCII 字符，不能含空白、引号或 NAME=value 格式。',
      keyReadOnly: '当前部署的凭据存储为只读，请改用环境变量或 $DSH_HOME/.env。',
      modelsSection: '顾问模型选择',
      defaultModelLabel: '默认顾问模型',
      defaultModelHint: '主模型未指定模型时使用；支持随时切换为允许清单里的任意模型。',
      allowedModelsLabel: '允许的模型清单',
      allowedModelsHint: '新增或移除顾问可用的模型 ID；MiniMax 发布新模型时直接添加即可，无需改代码。',
      addModelPlaceholder: '输入模型 ID，例如 MiniMax-M3.1-Flash',
      addModelBtn: '添加模型',
      quickAddLabel: '快速填入：',
      setDefault: '设为默认',
      currentDefault: '当前默认',
      removeModel: '移除',
      minOneModel: '至少保留一个允许的模型。',
      regionSection: '区域与运行选项',
      regionLabel: '服务区域',
      regionCn: '国内站（api.minimax.cn）',
      regionGlobal: '国际站（api.minimax.io）',
      explicitCacheLabel: '启用显式前缀缓存标记（cache_control）',
      injectCharterLabel: '向主模型注入外部顾问使用章程',
      injectQuotaLabel: '向主模型注入订阅额度状态提示',
      advancedSummary: '高级设置（思考力度、超时、输出预算、后台任务与端点）',
      defaultEffortLabel: '默认思考力度（effort）',
      defaultEffortHint: '调用未指定 effort 时使用。high 适合大多数困难任务，max 适合最复杂的问题，low 响应更快。',
      backgroundByDefaultLabel: '默认使用后台任务（不阻塞前台）',
      backgroundByDefaultHint: 'DSH jobs 服务可用时，advisor_ask 立即返回 jobId 并在后台一直运行到完成或取消（不设请求超时），完成后自动通知；关闭后默认前台同步等待。',
      maxOutputCharsLabel: '默认输出预算（字符）',
      maxOutputCharsHint: '软长度目标；越大越允许详细回答，并同步提高 max_tokens 上限。',
      timeoutSectionLabel: '前台调用按 effort 分档超时（毫秒；后台任务不限时）',
      timeoutLowLabel: 'low（兼容旧 requestTimeoutMs）',
      timeoutMediumLabel: 'medium',
      timeoutHighLabel: 'high',
      timeoutMaxLabel: 'max',
      runtimeInvalid: '请填写有效整数：输出预算至少 100；各项超时至少 1000 毫秒。',
      credRefLabel: '凭据引用名（环境变量风格，绝非原始密钥）',
      credRefInvalid: '凭据引用名必须匹配 ^[A-Za-z_][A-Za-z0-9_]*$，不能填原始密钥。',
      baseUrlLabel: '自定义 API Base URL（可选，留空按区域默认）',
      quotaUrlLabel: '自定义额度 Quota URL（可选，留空按区域默认）',
      save: '保存配置',
      saving: '保存中…',
      discard: '放弃修改',
      savedOk: '已保存并即时生效。',
      keyClearedOk: '已清除本机保存的密钥。',
      saveFailed: '保存失败：{reason}',
      configLoading: '正在加载插件配置…',
      configUnavailable: '插件配置服务暂不可用（你仍可在上方单独保存或清除 API 密钥）。',
      configUnavailableDetail: '插件配置服务暂不可用：{reason}（你仍可在上方单独保存或清除 API 密钥）。',
      configReadOnly: '当前部署的配置文件为只读，无法通过页面保存配置项。',
      quotaSection: '订阅额度状态',
      quotaRefresh: '刷新',
      quotaRefreshing: '刷新中…',
      quotaLoading: '正在读取额度快照…',
      quotaWeeklyTitle: 'M Plan 周额度',
      quotaIntervalTitle: '5 小时窗口额度',
      quotaUsed: '已用 {percent}%',
      quotaPercentNoData: '—',
      quotaStatusLine: '状态：{status}',
      quotaResetLine: '重置：{time}',
      quotaResetUnavailable: '暂无重置时间',
      quotaUpdatedLine: '快照时间：{time}',
      quotaNoDataHint: '暂无额度数据',
      quotaBadgeCached: '缓存快照',
      quotaBadgeRefreshed: '已刷新',
      quotaBadgeStale: '过期快照',
      quotaBadgeNoCredential: '未配置凭据',
      quotaBadgeUnavailable: '暂无数据',
      quotaBadgeError: '刷新失败',
      quotaBadgeRequestError: '请求失败',
      quotaBadgeLoading: '读取中…',
      quotaNoCredentialHint: '尚未配置凭据，无法读取订阅额度；可在上方保存 API Key。',
      quotaStaleHint: '当前显示的是上一次成功快照，最近一次刷新失败，数据可能已过期。',
      quotaUnavailableHint: '尚未取得额度快照，可点击右上角“刷新”重试。',
      quotaErrorHint: '最近一次刷新失败：{reason}',
      quotaRequestErrorHint: '额度请求暂时失败（{reason}）；下方配置仍可正常使用。',
      quotaCachedDataMayBeStale: '下方仍显示上次读取的结果，可能已过期。',
      quotaCacheHint: '数据来自本机额度缓存；点“刷新”会查询一次订阅额度接口。',
      quotaWindowNote: '5 小时窗口只反映部分模型余量，不代表所有顾问模型受限。',
      quotaStatusNormal: '正常',
      quotaStatusExhausted: '已用尽',
      quotaStatusUnlimited: '无此限制',
      quotaStatusUnknown: '未知',
      quotaNetworkError: '网络异常',
      quotaHttpError: 'HTTP {status}',
      quotaInvalidResponse: '返回格式异常',
      quotaOwnerDenied: '当前会话无权读取',
      quotaNoErrorDetail: '未知错误',
    }

    const en = {
      title: 'Advisor Settings',
      subtitle: 'Configure the advisor subscription key, allowed model list, and region. Secrets are stored write-only in local $DSH_HOME/.credentials.yaml and never written to plugin config or Git.',
      keySection: 'Subscription Credential (API Key)',
      keyLabel: 'API Key',
      keyPlaceholder: 'Enter a new MiniMax Go/M Plan API Key (masked automatically)',
      keyConfigured: 'Configured',
      keyUnset: 'Not configured',
      keyPreview: 'Saved: {masked}',
      keyShow: 'Show',
      keyHide: 'Hide',
      keyClear: 'Clear saved key',
      keyClearing: 'Clearing…',
      keyHint: 'Active credential reference: {ref}. Stored write-only in local $DSH_HOME/.credentials.yaml (private permissions); plaintext is never returned to the UI.',
      keyInvalid: 'API key must contain printable ASCII characters only (no spaces, quotes, or NAME=value format).',
      keyReadOnly: 'Credential storage is read-only in this deployment; set the environment variable or $DSH_HOME/.env instead.',
      modelsSection: 'Advisor Models',
      defaultModelLabel: 'Default advisor model',
      defaultModelHint: 'Used when the lead model does not pick a specific model. Any allowed model can be selected.',
      allowedModelsLabel: 'Allowed models',
      allowedModelsHint: 'Add or remove model IDs available to the advisor. New models can be added directly without code changes.',
      addModelPlaceholder: 'Enter model ID, e.g. MiniMax-M3.1-Flash',
      addModelBtn: 'Add model',
      quickAddLabel: 'Quick add:',
      setDefault: 'Set default',
      currentDefault: 'Default',
      removeModel: 'Remove',
      minOneModel: 'Keep at least one allowed model.',
      regionSection: 'Region & Runtime Options',
      regionLabel: 'Region',
      regionCn: 'China (api.minimax.cn)',
      regionGlobal: 'Global (api.minimax.io)',
      explicitCacheLabel: 'Enable explicit prefix cache_control marker',
      injectCharterLabel: 'Inject advisor charter into system prompt',
      injectQuotaLabel: 'Inject subscription quota context into prompt',
      advancedSummary: 'Advanced (effort, timeouts, output budget, background jobs & endpoints)',
      defaultEffortLabel: 'Default reasoning effort',
      defaultEffortHint: 'Used when a call omits effort. high suits most hard tasks; max suits the hardest; low responds faster.',
      backgroundByDefaultLabel: 'Use background jobs by default (non-blocking)',
      backgroundByDefaultHint: 'When the DSH jobs service is available, advisor_ask returns a jobId immediately and keeps running in the background until completion or cancellation with no request timeout, then notifies you. Disable to wait synchronously by default.',
      maxOutputCharsLabel: 'Default output budget (characters)',
      maxOutputCharsHint: 'Soft length target; larger values allow more detailed answers and raise the max_tokens ceiling.',
      timeoutSectionLabel: 'Per-effort foreground timeouts (milliseconds; background jobs are unlimited)',
      timeoutLowLabel: 'low (legacy requestTimeoutMs)',
      timeoutMediumLabel: 'medium',
      timeoutHighLabel: 'high',
      timeoutMaxLabel: 'max',
      runtimeInvalid: 'Enter valid integers: output budget at least 100; each timeout at least 1000 ms.',
      credRefLabel: 'Credential reference name (env-var style, never a raw key)',
      credRefInvalid: 'Credential reference must match ^[A-Za-z_][A-Za-z0-9_]*$ and never be a raw key.',
      baseUrlLabel: 'Custom API Base URL (optional; blank uses region default)',
      quotaUrlLabel: 'Custom Quota URL (optional; blank uses region default)',
      save: 'Save changes',
      saving: 'Saving…',
      discard: 'Discard',
      savedOk: 'Saved and applied.',
      keyClearedOk: 'Saved credential cleared.',
      saveFailed: 'Save failed: {reason}',
      configLoading: 'Loading plugin configuration…',
      configUnavailable: 'Plugin config service is currently unavailable (you can still save or clear the API key above).',
      configUnavailableDetail: 'Plugin config service is currently unavailable: {reason} (you can still save or clear the API key above).',
      configReadOnly: 'Configuration is read-only in this deployment.',
      quotaSection: 'Subscription quota status',
      quotaRefresh: 'Refresh',
      quotaRefreshing: 'Refreshing…',
      quotaLoading: 'Loading quota snapshot…',
      quotaWeeklyTitle: 'M Plan weekly quota',
      quotaIntervalTitle: '5-hour window quota',
      quotaUsed: '{percent}% used',
      quotaPercentNoData: '—',
      quotaStatusLine: 'Status: {status}',
      quotaResetLine: 'Resets: {time}',
      quotaResetUnavailable: 'No reset time',
      quotaUpdatedLine: 'Snapshot: {time}',
      quotaNoDataHint: 'No quota data',
      quotaBadgeCached: 'Cached snapshot',
      quotaBadgeRefreshed: 'Refreshed',
      quotaBadgeStale: 'Stale snapshot',
      quotaBadgeNoCredential: 'Credential not configured',
      quotaBadgeUnavailable: 'No data',
      quotaBadgeError: 'Refresh failed',
      quotaBadgeRequestError: 'Request failed',
      quotaBadgeLoading: 'Loading…',
      quotaNoCredentialHint: 'No credential is configured, so subscription quota cannot be read. Save an API key above.',
      quotaStaleHint: 'Showing the last successful snapshot after a failed refresh; it may be out of date.',
      quotaUnavailableHint: 'No quota snapshot is available yet. Use Refresh to retry.',
      quotaErrorHint: 'The latest refresh failed: {reason}',
      quotaRequestErrorHint: 'The quota request failed ({reason}). The settings below remain usable.',
      quotaCachedDataMayBeStale: 'The last retrieved result is still shown below and may be out of date.',
      quotaCacheHint: 'Data comes from the local quota cache; Refresh makes one quota-endpoint request.',
      quotaWindowNote: 'The 5-hour window reflects only some models and does not mean every advisor model is limited.',
      quotaStatusNormal: 'Normal',
      quotaStatusExhausted: 'Exhausted',
      quotaStatusUnlimited: 'Not limited',
      quotaStatusUnknown: 'Unknown',
      quotaNetworkError: 'network error',
      quotaHttpError: 'HTTP {status}',
      quotaInvalidResponse: 'invalid response',
      quotaOwnerDenied: 'this session is not allowed to read it',
      quotaNoErrorDetail: 'unknown error',
    }

    function readDraftFromValue(value) {
      const src = value && typeof value === 'object' ? value : {}
      const numText = (raw, fallback) => typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : String(fallback)
      const rawAllowed = Array.isArray(src.allowedModels)
        ? src.allowedModels.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
        : []
      const allowedModels = rawAllowed.length > 0 ? [...new Set(rawAllowed)] : ['MiniMax-M4']
      const rawDefault = typeof src.defaultModel === 'string' && src.defaultModel.trim() ? src.defaultModel.trim() : allowedModels[0]
      const defaultModel = allowedModels.includes(rawDefault) ? rawDefault : allowedModels[0]
      return {
        region: src.region === 'global' ? 'global' : 'cn',
        defaultModel,
        allowedModels,
        credentialRef: typeof src.credentialRef === 'string' && src.credentialRef.trim() ? src.credentialRef.trim() : DEFAULT_REF,
        baseUrl: typeof src.baseUrl === 'string' ? src.baseUrl : '',
        quotaUrl: typeof src.quotaUrl === 'string' ? src.quotaUrl : '',
        explicitCacheControl: typeof src.explicitCacheControl === 'boolean' ? src.explicitCacheControl : true,
        injectCharter: typeof src.injectCharter === 'boolean' ? src.injectCharter : true,
        injectQuota: typeof src.injectQuota === 'boolean' ? src.injectQuota : true,
        defaultEffort: EFFORTS.includes(src.defaultEffort) ? src.defaultEffort : RUNTIME_DEFAULTS.defaultEffort,
        backgroundByDefault: typeof src.backgroundByDefault === 'boolean' ? src.backgroundByDefault : RUNTIME_DEFAULTS.backgroundByDefault,
        maxOutputChars: numText(src.maxOutputChars, RUNTIME_DEFAULTS.maxOutputChars),
        timeoutLow: numText(src.requestTimeoutMs, RUNTIME_DEFAULTS.requestTimeoutMs),
        timeoutMedium: numText(src.mediumTimeoutMs, RUNTIME_DEFAULTS.mediumTimeoutMs),
        timeoutHigh: numText(src.highTimeoutMs, RUNTIME_DEFAULTS.highTimeoutMs),
        timeoutMax: numText(src.maxTimeoutMs, RUNTIME_DEFAULTS.maxTimeoutMs),
      }
    }

    function parsePositiveIntegerText(text, minimum) {
      const trimmed = String(text).trim()
      if (!/^\d+$/.test(trimmed)) return null
      const parsed = Number(trimmed)
      return Number.isSafeInteger(parsed) && parsed >= minimum ? parsed : null
    }

    function validateKeyInput(raw) {
      const trimmed = raw.trim()
      if (!trimmed) return { ok: true, empty: true, value: '' }
      if (!LEGAL_KEY_RE.test(trimmed)) return { ok: false, empty: false, value: '' }
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(trimmed)) return { ok: false, empty: false, value: '' }
      if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return { ok: false, empty: false, value: '' }
      }
      return { ok: true, empty: false, value: trimmed }
    }

    function isQuotaRecord(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }

    function quotaError(code, status) {
      const error = new Error(code)
      error.quotaCode = code
      if (typeof status === 'number') error.status = status
      return error
    }

    function normalizeQuotaSnapshot(raw) {
      if (!isQuotaRecord(raw)) throw quotaError('invalid')
      const numberOrNull = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
      const stringOrNull = (value) => (typeof value === 'string' ? value : null)
      const statusOrNull = (value) => (
        typeof value === 'number' && Number.isFinite(value)
          ? value
          : (typeof value === 'string' ? value : null)
      )
      return {
        weeklyUsedPercent: numberOrNull(raw.weeklyUsedPercent),
        weeklyResetAt: stringOrNull(raw.weeklyResetAt),
        weeklyStatus: statusOrNull(raw.weeklyStatus),
        intervalUsedPercent: numberOrNull(raw.intervalUsedPercent),
        intervalResetAt: stringOrNull(raw.intervalResetAt),
        intervalStatus: statusOrNull(raw.intervalStatus),
        source: typeof raw.source === 'string' && raw.source ? raw.source : 'unavailable',
        stale: raw.stale === true,
        fetchedAt: stringOrNull(raw.fetchedAt),
        error: stringOrNull(raw.error),
      }
    }

    function normalizeQuotaPayload(value) {
      if (!isQuotaRecord(value) || !isQuotaRecord(value.snapshot)) throw quotaError('invalid')
      const adviceRaw = isQuotaRecord(value.advice) ? value.advice : null
      const advice = adviceRaw
        ? {
            level: typeof adviceRaw.level === 'string' ? adviceRaw.level : 'unknown',
            headline: typeof adviceRaw.headline === 'string' ? adviceRaw.headline : '',
            details: Array.isArray(adviceRaw.details)
              ? adviceRaw.details.filter((item) => typeof item === 'string')
              : [],
          }
        : null
      return { snapshot: normalizeQuotaSnapshot(value.snapshot), advice }
    }

    async function fetchQuotaSnapshot(fetchImpl, force, signal) {
      const url = force ? `${QUOTA_ROUTE}?refresh=1` : QUOTA_ROUTE
      let response
      try {
        response = await fetchImpl(url, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal,
        })
      } catch (error) {
        if (error && error.name === 'AbortError') throw error
        throw quotaError('network')
      }
      if (!response || typeof response.ok !== 'boolean') throw quotaError('network')
      if (!response.ok) throw quotaError('http', typeof response.status === 'number' ? response.status : 0)
      let body
      try {
        body = await response.json()
      } catch {
        throw quotaError('invalid')
      }
      return normalizeQuotaPayload(body)
    }

    function quotaRequestErrorInfo(error) {
      if (error && typeof error === 'object' && typeof error.quotaCode === 'string') {
        return typeof error.status === 'number'
          ? { code: error.quotaCode, status: error.status }
          : { code: error.quotaCode }
      }
      return { code: 'network' }
    }

    function quotaPercentValue(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null
      return Math.max(0, Math.min(100, value))
    }

    function formatQuotaPercent(value) {
      const safe = quotaPercentValue(value)
      if (safe === null) return null
      return String(Math.round(safe * 10) / 10)
    }

    function quotaStatusKind(value) {
      if (value === null || value === undefined || value === '') return 'unknown'
      const text = String(value).trim()
      if (text === '2' || QUOTA_EXHAUSTED_RE.test(text)) return 'exhausted'
      if (text === '1') return 'normal'
      if (text === '3') return 'unlimited'
      return 'other'
    }

    function quotaStatusLabel(value, t) {
      const kind = quotaStatusKind(value)
      if (kind === 'exhausted') return t('quotaStatusExhausted')
      if (kind === 'normal') return t('quotaStatusNormal')
      if (kind === 'unlimited') return t('quotaStatusUnlimited')
      if (kind === 'unknown') return t('quotaStatusUnknown')
      return String(value)
    }

    function quotaTone(value, status) {
      const percent = quotaPercentValue(value)
      if (quotaStatusKind(status) === 'exhausted') return 'error'
      if (percent === null) return 'empty'
      if (percent > 95) return 'error'
      if (percent >= 60) return 'warn'
      return 'ok'
    }

    function quotaLocaleTag() {
      if (typeof document !== 'undefined'
        && document.documentElement
        && typeof document.documentElement.lang === 'string'
        && document.documentElement.lang) {
        return document.documentElement.lang
      }
      if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language) {
        return navigator.language
      }
      return undefined
    }

    function formatQuotaTime(value, localeTag) {
      if (typeof value !== 'string' || !value.trim()) return null
      const ms = Date.parse(value)
      if (!Number.isFinite(ms)) return null
      try {
        return new Intl.DateTimeFormat(localeTag || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms))
      } catch {
        try {
          return new Date(ms).toLocaleString()
        } catch {
          return null
        }
      }
    }

    function quotaBadgeInfo(state) {
      const snapshot = state.snapshot
      if (state.error) return { key: 'quotaBadgeRequestError', tone: 'error' }
      if (!snapshot) {
        return state.loading || state.refreshing
          ? { key: 'quotaBadgeLoading', tone: 'idle' }
          : { key: 'quotaBadgeUnavailable', tone: 'warn' }
      }
      if (snapshot.source === 'no-credential') return { key: 'quotaBadgeNoCredential', tone: 'warn' }
      if (snapshot.stale) return { key: 'quotaBadgeStale', tone: 'warn' }
      if (snapshot.source === 'error') return { key: 'quotaBadgeError', tone: 'error' }
      if (snapshot.source === 'unavailable' || snapshot.fetchedAt === null) return { key: 'quotaBadgeUnavailable', tone: 'warn' }
      if (state.justRefreshed) return { key: 'quotaBadgeRefreshed', tone: 'ok' }
      return { key: 'quotaBadgeCached', tone: 'idle' }
    }

    function quotaErrorReason(error, t) {
      if (!error) return t('quotaNoErrorDetail')
      if (error.code === 'network') return t('quotaNetworkError')
      if (error.code === 'invalid') return t('quotaInvalidResponse')
      if (error.status === 401 || error.status === 403) return t('quotaOwnerDenied')
      if (typeof error.status === 'number' && error.status > 0) return t('quotaHttpError', { status: error.status })
      return t('quotaNoErrorDetail')
    }

    function QuotaMeter({ t, title, percentValue, status, resetAt, localeTag }) {
      const percent = quotaPercentValue(percentValue)
      const percentText = percent === null
        ? t('quotaPercentNoData')
        : t('quotaUsed', { percent: formatQuotaPercent(percent) })
      const statusText = quotaStatusLabel(status, t)
      const resetText = formatQuotaTime(resetAt, localeTag)
      const hasStatus = status !== null && status !== undefined && status !== ''
      const hasData = percent !== null || hasStatus || resetText !== null
      const tone = quotaTone(percent, status)
      const width = percent === null ? 0 : percent
      return h('div', { className: 'oma-quota-meter' },
        h('div', { className: 'oma-quota-meter-head' },
          h('span', { className: 'oma-quota-meter-title' }, title),
          h('span', { className: `oma-quota-percent oma-quota-percent-${tone}` }, percentText),
        ),
        h('div', {
          className: `oma-quota-track oma-quota-track-${tone}`,
          role: 'progressbar',
          'aria-label': title,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuetext': percentText,
          ...(percent === null ? {} : { 'aria-valuenow': Math.round(percent * 10) / 10 }),
        }, h('div', { className: `oma-quota-fill oma-quota-fill-${tone}`, style: { width: `${width}%` } })),
        hasData
          ? h('div', { className: 'oma-quota-meta' },
              h('span', null, t('quotaStatusLine', { status: statusText })),
              h('span', null, t('quotaResetLine', { time: resetText || t('quotaResetUnavailable') })),
            )
          : h('p', { className: 'oma-quota-empty' }, t('quotaNoDataHint')),
      )
    }

    function sameDraft(a, b) {
      return a.region === b.region
        && a.defaultModel === b.defaultModel
        && a.credentialRef === b.credentialRef
        && a.baseUrl === b.baseUrl
        && a.quotaUrl === b.quotaUrl
        && a.explicitCacheControl === b.explicitCacheControl
        && a.injectCharter === b.injectCharter
        && a.injectQuota === b.injectQuota
        && a.defaultEffort === b.defaultEffort
        && a.backgroundByDefault === b.backgroundByDefault
        && a.maxOutputChars === b.maxOutputChars
        && a.timeoutLow === b.timeoutLow
        && a.timeoutMedium === b.timeoutMedium
        && a.timeoutHigh === b.timeoutHigh
        && a.timeoutMax === b.timeoutMax
        && a.allowedModels.length === b.allowedModels.length
        && a.allowedModels.every((m, idx) => m === b.allowedModels[idx])
    }

    function AdvisorConfigPanel(props) {
      const { t, scope, ctx } = props
      const baseId = useId()
      const [snapshot, setSnapshot] = useState(() => scope.getSnapshot())
      const [describeState, setDescribeState] = useState(() => ctx.configForms.describe().getSnapshot())
      const [draft, setDraft] = useState(() => readDraftFromValue(scope.getSnapshot().value))
      const [configDirty, setConfigDirty] = useState(false)
      const [newModel, setNewModel] = useState('')
      const [keyDraft, setKeyDraft] = useState('')
      const [showKey, setShowKey] = useState(false)
      const [credInfo, setCredInfo] = useState({ configured: false, writable: true, masked: '' })
      const [saving, setSaving] = useState(false)
      const [clearing, setClearing] = useState(false)
      const [statusMsg, setStatusMsg] = useState(null)
      const [quotaState, setQuotaState] = useState({
        loading: true,
        refreshing: false,
        snapshot: null,
        advice: null,
        error: null,
        justRefreshed: false,
      })
      const quotaSeqRef = useRef(0)
      const quotaAbortRef = useRef(null)

      const activeRef = CRED_REF_RE.test(draft.credentialRef.trim()) ? draft.credentialRef.trim() : DEFAULT_REF

      const refreshCredential = useCallback(async (refName) => {
        try {
          const response = await ctx.remote.credentials.describe([refName])
          if (response && response.ok && response.value && response.value[refName]) {
            const info = response.value[refName]
            setCredInfo({
              configured: Boolean(info.configured),
              writable: info.writable !== false,
              masked: typeof info.masked === 'string' ? info.masked : '',
            })
          }
        } catch {
          // Keep last known credential metadata on transient error.
        }
      }, [ctx])

      const loadQuota = useCallback(async (force) => {
        const seq = ++quotaSeqRef.current
        if (quotaAbortRef.current) quotaAbortRef.current.abort()
        const controller = new AbortController()
        quotaAbortRef.current = controller
        setQuotaState((prev) => ({
          ...prev,
          loading: prev.snapshot === null ? true : prev.loading,
          refreshing: true,
          error: null,
          justRefreshed: false,
        }))
        try {
          const payload = await fetchQuotaSnapshot(fetch, Boolean(force), controller.signal)
          if (seq !== quotaSeqRef.current || controller.signal.aborted) return
          setQuotaState({
            loading: false,
            refreshing: false,
            snapshot: payload.snapshot,
            advice: payload.advice,
            error: null,
            justRefreshed: Boolean(force),
          })
        } catch (error) {
          if (seq !== quotaSeqRef.current || controller.signal.aborted) return
          setQuotaState((prev) => ({
            ...prev,
            loading: false,
            refreshing: false,
            error: quotaRequestErrorInfo(error),
            justRefreshed: false,
          }))
        } finally {
          if (quotaAbortRef.current === controller) quotaAbortRef.current = null
        }
      }, [])

      useEffect(() => {
        const unsubScope = scope.subscribe(() => {
          const next = scope.getSnapshot()
          setSnapshot(next)
          if (!configDirty) setDraft(readDraftFromValue(next.value))
        })
        const mirror = ctx.configForms.describe()
        const unsubMirror = mirror.subscribe(() => {
          setDescribeState(mirror.getSnapshot())
        })
        return () => {
          unsubScope()
          unsubMirror()
        }
      }, [scope, ctx, configDirty])

      useEffect(() => {
        void refreshCredential(activeRef)
      }, [activeRef, refreshCredential])

      useEffect(() => {
        const off = ctx.remote.$on('credentials/reference-updated', (updatedRef) => {
          if (updatedRef === activeRef) void refreshCredential(activeRef)
        })
        return off
      }, [ctx, activeRef, refreshCredential])

      useEffect(() => {
        void loadQuota(false)
        return () => {
          quotaSeqRef.current += 1
          if (quotaAbortRef.current) quotaAbortRef.current.abort()
          quotaAbortRef.current = null
        }
      }, [loadQuota])

      const hostDraft = readDraftFromValue(snapshot.value)
      const configAvailable = snapshot.status === 'ready'
      const configWritable = configAvailable && snapshot.writable !== false
      const hasConfigChanges = configAvailable && !sameDraft(draft, hostDraft)
      const keyCheck = validateKeyInput(keyDraft)
      const credRefValid = CRED_REF_RE.test(draft.credentialRef.trim())
      const runtimeNumbers = {
        maxOutputChars: parsePositiveIntegerText(draft.maxOutputChars, 100),
        requestTimeoutMs: parsePositiveIntegerText(draft.timeoutLow, 1000),
        mediumTimeoutMs: parsePositiveIntegerText(draft.timeoutMedium, 1000),
        highTimeoutMs: parsePositiveIntegerText(draft.timeoutHigh, 1000),
        maxTimeoutMs: parsePositiveIntegerText(draft.timeoutMax, 1000),
      }
      const runtimeValid = Object.values(runtimeNumbers).every((value) => value !== null)
      const hasKeyChanges = !keyCheck.empty
      const hasChanges = hasConfigChanges || hasKeyChanges
      const invalid = !credRefValid || !keyCheck.ok || draft.allowedModels.length === 0 || !runtimeValid
      const quotaNeedsRefresh = hasKeyChanges || (hasConfigChanges && (
        draft.region !== hostDraft.region
        || draft.credentialRef.trim() !== hostDraft.credentialRef.trim()
        || draft.quotaUrl.trim() !== hostDraft.quotaUrl.trim()
      ))

      const patchDraft = (updater) => {
        setDraft((prev) => {
          const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
          setConfigDirty(!sameDraft(next, hostDraft))
          return next
        })
        setStatusMsg(null)
      }

      const addModel = (candidate) => {
        const id = (candidate ?? newModel).trim()
        if (!id) return
        patchDraft((prev) => {
          if (prev.allowedModels.includes(id)) return prev
          return { ...prev, allowedModels: [...prev.allowedModels, id] }
        })
        if (candidate === undefined) setNewModel('')
      }

      const removeModel = (id) => {
        patchDraft((prev) => {
          if (prev.allowedModels.length <= 1) return prev
          const remaining = prev.allowedModels.filter((m) => m !== id)
          const nextDefault = prev.defaultModel === id ? remaining[0] : prev.defaultModel
          return { ...prev, allowedModels: remaining, defaultModel: nextDefault }
        })
      }

      const handleDiscard = () => {
        setDraft(hostDraft)
        setConfigDirty(false)
        setKeyDraft('')
        setShowKey(false)
        setStatusMsg(null)
      }

      const handleClearKey = async () => {
        if (!credInfo.writable || clearing || saving) return
        setClearing(true)
        setStatusMsg(null)
        try {
          const res = await ctx.remote.credentials.unset(activeRef)
          if (res && res.ok === false) {
            const reason = res.error?.message || 'credential rejected'
            setStatusMsg({ tone: 'error', text: t('saveFailed', { reason }) })
          } else {
            await refreshCredential(activeRef)
            setStatusMsg({ tone: 'ok', text: t('keyClearedOk') })
            void loadQuota(true)
          }
        } catch (error) {
          setStatusMsg({ tone: 'error', text: t('saveFailed', { reason: error instanceof Error ? error.message : String(error) }) })
        } finally {
          setClearing(false)
        }
      }

      const handleSave = async () => {
        if (saving || invalid || !hasChanges) return
        setSaving(true)
        setStatusMsg(null)
        try {
          if (hasConfigChanges) {
            if (!configWritable) {
              setStatusMsg({ tone: 'error', text: t('configReadOnly') })
              return
            }
            const ops = [
              { op: 'set', path: ['region'], value: draft.region },
              { op: 'set', path: ['allowedModels'], value: draft.allowedModels },
              { op: 'set', path: ['defaultModel'], value: draft.defaultModel },
              { op: 'set', path: ['credentialRef'], value: draft.credentialRef.trim() },
              { op: 'set', path: ['baseUrl'], value: draft.baseUrl.trim() },
              { op: 'set', path: ['quotaUrl'], value: draft.quotaUrl.trim() },
              { op: 'set', path: ['explicitCacheControl'], value: draft.explicitCacheControl },
              { op: 'set', path: ['injectCharter'], value: draft.injectCharter },
              { op: 'set', path: ['injectQuota'], value: draft.injectQuota },
              { op: 'set', path: ['defaultEffort'], value: draft.defaultEffort },
              { op: 'set', path: ['backgroundByDefault'], value: draft.backgroundByDefault },
              { op: 'set', path: ['maxOutputChars'], value: runtimeNumbers.maxOutputChars },
              { op: 'set', path: ['requestTimeoutMs'], value: runtimeNumbers.requestTimeoutMs },
              { op: 'set', path: ['mediumTimeoutMs'], value: runtimeNumbers.mediumTimeoutMs },
              { op: 'set', path: ['highTimeoutMs'], value: runtimeNumbers.highTimeoutMs },
              { op: 'set', path: ['maxTimeoutMs'], value: runtimeNumbers.maxTimeoutMs },
            ]
            const ok = await scope.mutate(ops, snapshot.revision)
            if (!ok) {
              setStatusMsg({ tone: 'error', text: t('saveFailed', { reason: 'configuration rejected or conflicted' }) })
              return
            }
            setConfigDirty(false)
          }
          if (hasKeyChanges) {
            const res = await ctx.remote.credentials.set(activeRef, keyCheck.value)
            if (res && res.ok === false) {
              const reason = res.error?.message || 'credential rejected'
              setStatusMsg({ tone: 'error', text: t('saveFailed', { reason }) })
              return
            }
            setKeyDraft('')
            setShowKey(false)
            await refreshCredential(activeRef)
          }
          setStatusMsg({ tone: 'ok', text: t('savedOk') })
          if (quotaNeedsRefresh) void loadQuota(true)
        } catch (error) {
          setStatusMsg({ tone: 'error', text: t('saveFailed', { reason: error instanceof Error ? error.message : String(error) }) })
        } finally {
          setSaving(false)
        }
      }

      const quotaSnapshot = quotaState.snapshot
      const quotaLocale = quotaLocaleTag()
      const quotaBadge = quotaBadgeInfo(quotaState)
      const quotaBadgeClass = quotaBadge.tone === 'ok'
        ? 'oma-badge oma-badge-ok'
        : quotaBadge.tone === 'warn'
          ? 'oma-badge oma-badge-warn'
          : quotaBadge.tone === 'error'
            ? 'oma-badge oma-badge-error'
            : 'oma-badge oma-badge-idle'
      const quotaFetchedText = quotaSnapshot ? formatQuotaTime(quotaSnapshot.fetchedAt, quotaLocale) : null
      let quotaNotice = null
      let quotaNoticeClass = 'oma-quota-note'
      if (quotaState.error) {
        quotaNotice = t('quotaRequestErrorHint', { reason: quotaErrorReason(quotaState.error, t) })
        if (quotaSnapshot) quotaNotice += ` ${t('quotaCachedDataMayBeStale')}`
        quotaNoticeClass = 'oma-quota-error'
      } else if (quotaSnapshot) {
        if (quotaSnapshot.source === 'no-credential') {
          quotaNotice = t('quotaNoCredentialHint')
        } else if (quotaSnapshot.stale) {
          quotaNotice = t('quotaStaleHint')
        } else if (quotaSnapshot.source === 'error') {
          quotaNotice = t('quotaErrorHint', { reason: quotaSnapshot.error || t('quotaNoErrorDetail') })
          quotaNoticeClass = 'oma-quota-error'
        } else if (quotaSnapshot.source === 'unavailable' || quotaSnapshot.fetchedAt === null) {
          quotaNotice = t('quotaUnavailableHint')
        }
      } else if (!quotaState.loading && !quotaState.refreshing) {
        quotaNotice = t('quotaUnavailableHint')
      }

      return h('div', { className: 'oma-root' },
        h('div', { className: 'oma-header' },
          h('h3', { className: 'oma-title' }, t('title')),
          h('p', { className: 'oma-subtitle' }, t('subtitle')),
        ),

        // Section 1: Credential API Key (masked password input -> $DSH_HOME/.credentials.yaml)
        h('section', { className: 'oma-section' },
          h('div', { className: 'oma-section-head' },
            h('h4', { className: 'oma-section-title' }, t('keySection')),
            h('span', { className: credInfo.configured ? 'oma-badge oma-badge-ok' : 'oma-badge oma-badge-warn' },
              credInfo.configured ? t('keyConfigured') : t('keyUnset'),
            ),
          ),
          credInfo.configured && credInfo.masked
            ? h('div', { className: 'oma-preview-row' },
                h('code', { className: 'oma-code' }, t('keyPreview', { masked: credInfo.masked })),
                credInfo.writable
                  ? h('button', {
                      type: 'button',
                      className: 'oma-btn oma-btn-ghost',
                      disabled: clearing || saving,
                      onClick: handleClearKey,
                    }, clearing ? t('keyClearing') : t('keyClear'))
                  : null,
              )
            : null,
          h('label', { className: 'oma-label', htmlFor: `${baseId}-key` }, t('keyLabel')),
          h('div', { className: 'oma-input-row' },
            h('input', {
              id: `${baseId}-key`,
              className: keyCheck.ok ? 'oma-input' : 'oma-input oma-input-error',
              type: showKey ? 'text' : 'password',
              autoComplete: 'new-password',
              spellCheck: false,
              placeholder: t('keyPlaceholder'),
              value: keyDraft,
              disabled: !credInfo.writable || saving,
              onBlur: () => setShowKey(false),
              onChange: (e) => { setKeyDraft(e.target.value); setStatusMsg(null) },
            }),
            h('button', {
              type: 'button',
              className: 'oma-btn oma-btn-ghost',
              disabled: !keyDraft || saving,
              onMouseDown: (e) => e.preventDefault(),
              onClick: () => setShowKey((prev) => !prev),
            }, showKey ? t('keyHide') : t('keyShow')),
          ),
          !keyCheck.ok ? h('p', { className: 'oma-error' }, t('keyInvalid')) : null,
          !credInfo.writable ? h('p', { className: 'oma-hint' }, t('keyReadOnly')) : null,
          h('p', { className: 'oma-hint' }, t('keyHint', { ref: activeRef })),
        ),

        // Section 1b: Subscription quota status (below API Key, above advisor models)
        h('section', { className: 'oma-section oma-quota', 'aria-label': t('quotaSection') },
          h('div', { className: 'oma-quota-head' },
            h('div', { className: 'oma-quota-heading' },
              h('h4', { className: 'oma-section-title' }, t('quotaSection')),
              h('span', { className: quotaBadgeClass, 'aria-live': 'polite' }, t(quotaBadge.key)),
            ),
            h('button', {
              type: 'button',
              className: 'oma-btn oma-btn-ghost oma-quota-refresh',
              disabled: quotaState.refreshing,
              onClick: () => { void loadQuota(true) },
            }, quotaState.refreshing ? t('quotaRefreshing') : t('quotaRefresh')),
          ),
          quotaSnapshot
            ? h('div', { className: 'oma-quota-grid' },
                h(QuotaMeter, {
                  t,
                  title: t('quotaWeeklyTitle'),
                  percentValue: quotaSnapshot.weeklyUsedPercent,
                  status: quotaSnapshot.weeklyStatus,
                  resetAt: quotaSnapshot.weeklyResetAt,
                  localeTag: quotaLocale,
                }),
                h(QuotaMeter, {
                  t,
                  title: t('quotaIntervalTitle'),
                  percentValue: quotaSnapshot.intervalUsedPercent,
                  status: quotaSnapshot.intervalStatus,
                  resetAt: quotaSnapshot.intervalResetAt,
                  localeTag: quotaLocale,
                }),
              )
            : h('p', { className: 'oma-hint', role: 'status' },
                quotaState.loading || quotaState.refreshing ? t('quotaLoading') : null,
              ),
          quotaNotice ? h('p', { className: quotaNoticeClass, role: 'status' }, quotaNotice) : null,
          h('p', { className: 'oma-quota-note' }, t('quotaWindowNote')),
          quotaSnapshot
            ? h('div', { className: 'oma-quota-foot' },
                quotaFetchedText ? h('span', { className: 'oma-hint' }, t('quotaUpdatedLine', { time: quotaFetchedText })) : null,
                h('span', { className: 'oma-hint' }, t('quotaCacheHint')),
              )
            : null,
        ),

        !configAvailable
          ? h('p', { className: 'oma-notice' },
              describeState && describeState.error
                ? t('configUnavailableDetail', { reason: describeState.error })
                : snapshot.status === 'loading'
                  ? t('configLoading')
                  : t('configUnavailable'),
            )
          : null,
        configAvailable && !configWritable ? h('p', { className: 'oma-notice' }, t('configReadOnly')) : null,

        // Section 2: Models & Allowed List
        h('section', { className: 'oma-section' },
          h('h4', { className: 'oma-section-title' }, t('modelsSection')),
          h('label', { className: 'oma-label', htmlFor: `${baseId}-default-model` }, t('defaultModelLabel')),
          h('select', {
            id: `${baseId}-default-model`,
            className: 'oma-select',
            value: draft.defaultModel,
            disabled: !configWritable || saving,
            onChange: (e) => patchDraft({ defaultModel: e.target.value }),
          }, draft.allowedModels.map((modelId) => h('option', { key: modelId, value: modelId }, modelId))),
          h('p', { className: 'oma-hint' }, t('defaultModelHint')),

          h('label', { className: 'oma-label', htmlFor: `${baseId}-add-model` }, t('allowedModelsLabel')),
          h('div', { className: 'oma-model-list' },
            draft.allowedModels.map((modelId) => {
              const isDef = modelId === draft.defaultModel
              return h('div', { key: modelId, className: 'oma-model-row' },
                h('code', { className: 'oma-model-id' }, modelId),
                h('div', { className: 'oma-model-actions' },
                  isDef
                    ? h('span', { className: 'oma-badge oma-badge-ok' }, t('currentDefault'))
                    : h('button', {
                        type: 'button',
                        className: 'oma-btn oma-btn-ghost',
                        disabled: !configWritable || saving,
                        onClick: () => patchDraft({ defaultModel: modelId }),
                      }, t('setDefault')),
                  h('button', {
                    type: 'button',
                    className: 'oma-btn oma-btn-ghost',
                    disabled: !configWritable || saving || draft.allowedModels.length <= 1,
                    title: draft.allowedModels.length <= 1 ? t('minOneModel') : undefined,
                    onClick: () => removeModel(modelId),
                  }, t('removeModel')),
                ),
              )
            }),
          ),
          h('div', { className: 'oma-input-row' },
            h('input', {
              id: `${baseId}-add-model`,
              className: 'oma-input',
              type: 'text',
              placeholder: t('addModelPlaceholder'),
              value: newModel,
              disabled: !configWritable || saving,
              onKeyDown: (e) => {
                if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
                  e.preventDefault()
                  addModel()
                }
              },
              onChange: (e) => setNewModel(e.target.value),
            }),
            h('button', {
              type: 'button',
              className: 'oma-btn oma-btn-ghost',
              disabled: !configWritable || saving || !newModel.trim(),
              onClick: () => addModel(),
            }, t('addModelBtn')),
          ),
          (() => {
            const quickCandidates = QUICK_MODELS.filter((id) => !draft.allowedModels.includes(id))
            if (quickCandidates.length === 0) return null
            return h('div', { className: 'oma-quick-row' },
              h('span', { className: 'oma-hint' }, t('quickAddLabel')),
              quickCandidates.map((id) =>
                h('button', {
                  key: id,
                  type: 'button',
                  className: 'oma-chip',
                  disabled: !configWritable || saving,
                  onClick: () => addModel(id),
                }, `+ ${id}`),
              ),
            )
          })(),
          h('p', { className: 'oma-hint' }, t('allowedModelsHint')),
        ),

        // Section 3: Region & Runtime switches
        h('section', { className: 'oma-section' },
          h('h4', { className: 'oma-section-title' }, t('regionSection')),
          h('label', { className: 'oma-label', htmlFor: `${baseId}-region` }, t('regionLabel')),
          h('select', {
            id: `${baseId}-region`,
            className: 'oma-select',
            value: draft.region,
            disabled: !configWritable || saving,
            onChange: (e) => patchDraft({ region: e.target.value === 'global' ? 'global' : 'cn' }),
          },
            h('option', { value: 'cn' }, t('regionCn')),
            h('option', { value: 'global' }, t('regionGlobal')),
          ),
          h('label', { className: 'oma-check' },
            h('input', {
              type: 'checkbox',
              checked: draft.explicitCacheControl,
              disabled: !configWritable || saving,
              onChange: (e) => patchDraft({ explicitCacheControl: e.target.checked }),
            }),
            h('span', null, t('explicitCacheLabel')),
          ),
          h('label', { className: 'oma-check' },
            h('input', {
              type: 'checkbox',
              checked: draft.injectCharter,
              disabled: !configWritable || saving,
              onChange: (e) => patchDraft({ injectCharter: e.target.checked }),
            }),
            h('span', null, t('injectCharterLabel')),
          ),
          h('label', { className: 'oma-check' },
            h('input', {
              type: 'checkbox',
              checked: draft.injectQuota,
              disabled: !configWritable || saving,
              onChange: (e) => patchDraft({ injectQuota: e.target.checked }),
            }),
            h('span', null, t('injectQuotaLabel')),
          ),

          h('details', { className: 'oma-advanced' },
            h('summary', { className: 'oma-advanced-summary' }, t('advancedSummary')),
            h('div', { className: 'oma-advanced-body' },
              h('label', { className: 'oma-label', htmlFor: `${baseId}-default-effort` }, t('defaultEffortLabel')),
              h('select', {
                id: `${baseId}-default-effort`,
                className: 'oma-select',
                value: draft.defaultEffort,
                disabled: !configWritable || saving,
                onChange: (e) => patchDraft({ defaultEffort: EFFORTS.includes(e.target.value) ? e.target.value : RUNTIME_DEFAULTS.defaultEffort }),
              }, EFFORTS.map((value) => h('option', { key: value, value }, value))),
              h('p', { className: 'oma-hint' }, t('defaultEffortHint')),

              h('label', { className: 'oma-check' },
                h('input', {
                  type: 'checkbox',
                  checked: draft.backgroundByDefault,
                  disabled: !configWritable || saving,
                  onChange: (e) => patchDraft({ backgroundByDefault: e.target.checked }),
                }),
                h('span', null, t('backgroundByDefaultLabel')),
              ),
              h('p', { className: 'oma-hint' }, t('backgroundByDefaultHint')),

              h('label', { className: 'oma-label', htmlFor: `${baseId}-max-output` }, t('maxOutputCharsLabel')),
              h('input', {
                id: `${baseId}-max-output`,
                className: runtimeNumbers.maxOutputChars !== null ? 'oma-input' : 'oma-input oma-input-error',
                type: 'number',
                min: 100,
                step: 100,
                value: draft.maxOutputChars,
                disabled: !configWritable || saving,
                onChange: (e) => patchDraft({ maxOutputChars: e.target.value }),
              }),
              h('p', { className: 'oma-hint' }, t('maxOutputCharsHint')),

              h('label', { className: 'oma-label' }, t('timeoutSectionLabel')),
              [['timeoutLow', 'timeoutLowLabel'], ['timeoutMedium', 'timeoutMediumLabel'], ['timeoutHigh', 'timeoutHighLabel'], ['timeoutMax', 'timeoutMaxLabel']].map(([field, labelKey]) =>
                h('div', { key: field, className: 'oma-input-row' },
                  h('span', { className: 'oma-label' }, t(labelKey)),
                  h('input', {
                    className: runtimeNumbers[field === 'timeoutLow' ? 'requestTimeoutMs' : `${field.replace('timeout', '').toLowerCase()}TimeoutMs`] !== null ? 'oma-input' : 'oma-input oma-input-error',
                    type: 'number',
                    min: 1000,
                    step: 1000,
                    value: draft[field],
                    disabled: !configWritable || saving,
                    'aria-label': t(labelKey),
                    onChange: (e) => patchDraft({ [field]: e.target.value }),
                  }),
                ),
              ),
              !runtimeValid ? h('p', { className: 'oma-error', role: 'alert' }, t('runtimeInvalid')) : null,

              h('label', { className: 'oma-label', htmlFor: `${baseId}-cred-ref` }, t('credRefLabel')),
              h('input', {
                id: `${baseId}-cred-ref`,
                className: credRefValid ? 'oma-input' : 'oma-input oma-input-error',
                type: 'text',
                value: draft.credentialRef,
                disabled: !configWritable || saving,
                onChange: (e) => patchDraft({ credentialRef: e.target.value }),
              }),
              !credRefValid ? h('p', { className: 'oma-error' }, t('credRefInvalid')) : null,

              h('label', { className: 'oma-label', htmlFor: `${baseId}-base-url` }, t('baseUrlLabel')),
              h('input', {
                id: `${baseId}-base-url`,
                className: 'oma-input',
                type: 'text',
                placeholder: draft.region === 'global' ? 'https://api.minimax.io/anthropic' : 'https://api.minimax.cn/anthropic',
                value: draft.baseUrl,
                disabled: !configWritable || saving,
                onChange: (e) => patchDraft({ baseUrl: e.target.value }),
              }),

              h('label', { className: 'oma-label', htmlFor: `${baseId}-quota-url` }, t('quotaUrlLabel')),
              h('input', {
                id: `${baseId}-quota-url`,
                className: 'oma-input',
                type: 'text',
                placeholder: draft.region === 'global'
                  ? 'https://api.minimax.io/backend/account/token_plan/remains_percent'
                  : 'https://api.minimax.cn/backend/account/token_plan/remains_percent',
                value: draft.quotaUrl,
                disabled: !configWritable || saving,
                onChange: (e) => patchDraft({ quotaUrl: e.target.value }),
              }),
            ),
          ),
        ),

        // Footer actions
        h('div', { className: 'oma-footer' },
          statusMsg
            ? h('span', { className: statusMsg.tone === 'error' ? 'oma-error' : 'oma-ok', role: 'status' }, statusMsg.text)
            : h('span', null),
          h('div', { className: 'oma-footer-btns' },
            hasChanges
              ? h('button', {
                  type: 'button',
                  className: 'oma-btn oma-btn-ghost',
                  disabled: saving,
                  onClick: handleDiscard,
                }, t('discard'))
              : null,
            h('button', {
              type: 'button',
              className: 'oma-btn oma-btn-primary',
              disabled: saving || invalid || !hasChanges,
              onClick: handleSave,
            }, saving ? t('saving') : t('save')),
          ),
        ),
      )
    }

    const inject = ['slots', 'locale', 'remote', 'remote.credentials', 'configForms']

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-other-model-advice: locale')
      const scope = ctx.configForms.get(ENTRY_ID)
      ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () =>
        ctx.slots.register({
          name: 'plugins.bundle.config',
          key: ENTRY_ID,
          locale: NS,
          inject: () => ({ scope, ctx }),
        }, AdvisorConfigPanel),
      ), 'dsh-other-model-advice: bundle config')
    }

    // Pure helpers exposed for offline unit tests; not part of the public client contract.
    exports.__omaInternals = Object.freeze({
      fetchQuotaSnapshot,
      normalizeQuotaPayload,
      quotaRequestErrorInfo,
      formatQuotaPercent,
      formatQuotaTime,
      quotaStatusKind,
      quotaTone,
      quotaBadgeInfo,
      quotaErrorReason,
    })
    exports.name = ENTRY_ID
    exports.inject = inject
    exports.apply = apply
    return module.exports
  },
  meta: () => ({
    stylesheets: {
      'src/client.js': {
        text: () => `
.oma-root{display:flex;flex-direction:column;gap:20px;padding:16px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.25));border-radius:var(--dsw-radius-lg,10px);background:var(--dsw-alias-bg-layer-2,transparent);color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:1.5}
.oma-header{display:flex;flex-direction:column;gap:4px}
.oma-title{margin:0;font-size:15px;font-weight:600}
.oma-subtitle{margin:0;color:var(--dsw-alias-label-secondary,#888);font-size:12px}
.oma-section{display:flex;flex-direction:column;gap:8px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.2))}
.oma-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oma-section-title{margin:0;font-size:13px;font-weight:600}
.oma-label{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,#888);margin-top:4px}
.oma-input,.oma-select{width:100%;box-sizing:border-box;height:34px;padding:0 10px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.3));border-radius:var(--dsw-radius-md,6px);background:var(--dsw-alias-bg-layer-3,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit}
.oma-input:focus,.oma-select:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#3b82f6)}
.oma-input-error{border-color:#dc2626}
.oma-input-row{display:flex;gap:8px;align-items:center}
.oma-preview-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:var(--dsw-radius-md,6px);background:var(--dsw-alias-bg-layer-3,rgba(128,128,128,.08))}
.oma-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.oma-model-list{display:flex;flex-direction:column;gap:6px}
.oma-model-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.2));border-radius:var(--dsw-radius-md,6px);background:var(--dsw-alias-bg-layer-3,rgba(128,128,128,.06))}
.oma-model-id{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all}
.oma-model-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.oma-quick-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.oma-chip{padding:2px 8px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.3));border-radius:999px;background:transparent;color:inherit;font-size:12px;cursor:pointer}
.oma-chip:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
.oma-check{display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px}
.oma-advanced{margin-top:4px}
.oma-advanced-summary{cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary,#888);user-select:none}
.oma-advanced-body{display:flex;flex-direction:column;gap:8px;padding-top:10px}
.oma-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:500}
.oma-badge-ok{background:rgba(34,197,94,.14);color:#16a34a}
.oma-badge-warn{background:rgba(245,158,11,.14);color:#d97706}
.oma-badge-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 14%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626)}
.oma-badge-idle{background:color-mix(in srgb,var(--dsw-alias-label-secondary,#888) 14%,transparent);color:var(--dsw-alias-label-secondary,#888)}
.oma-quota-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.oma-quota-heading{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.oma-btn.oma-quota-refresh{height:28px;padding:0 10px}
.oma-quota-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
.oma-quota-meter{display:flex;flex-direction:column;gap:6px;min-width:0;padding:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:var(--dsw-radius-md,6px);background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.04))}
.oma-quota-meter-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.oma-quota-meter-title{font-size:12px;font-weight:600}
.oma-quota-percent{font-size:13px;font-weight:600;white-space:nowrap}
.oma-quota-percent-ok{color:var(--dsw-alias-state-success-primary,#16a34a)}
.oma-quota-percent-warn{color:var(--dsw-alias-state-warn-primary,#d97706)}
.oma-quota-percent-error{color:var(--dsw-alias-state-error-primary,#dc2626)}
.oma-quota-percent-empty{color:var(--dsw-alias-label-secondary,#888)}
.oma-quota-track{width:100%;height:8px;border-radius:999px;overflow:hidden;background:var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.oma-quota-fill{height:100%;border-radius:999px;transition:width .2s ease}
.oma-quota-fill-ok{background:var(--dsw-alias-state-success-primary,#16a34a)}
.oma-quota-fill-warn{background:var(--dsw-alias-state-warn-primary,#d97706)}
.oma-quota-fill-error{background:var(--dsw-alias-state-error-primary,#dc2626)}
.oma-quota-fill-empty{width:0}
.oma-quota-meta{display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--dsw-alias-label-secondary,#888)}
.oma-quota-empty,.oma-quota-note{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary,#888)}
.oma-quota-error{margin:0;font-size:12px;color:var(--dsw-alias-state-error-primary,#dc2626)}
.oma-quota-foot{display:flex;flex-direction:column;gap:2px}
.oma-btn{height:32px;padding:0 12px;border-radius:var(--dsw-radius-md,6px);font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap}
.oma-btn:disabled{opacity:.5;cursor:default}
.oma-btn-primary{border:none;background:var(--dsw-alias-state-business-primary,#2563eb);color:#fff}
.oma-btn-ghost{border:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.3));background:transparent;color:inherit}
.oma-btn-ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
.oma-hint{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary,#888)}
.oma-notice{margin:0;padding:8px 10px;border-radius:var(--dsw-radius-md,6px);background:rgba(245,158,11,.12);color:#b45309;font-size:12px}
.oma-error{margin:0;font-size:12px;color:#dc2626}
.oma-ok{margin:0;font-size:12px;color:#16a34a}
.oma-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l4,rgba(128,128,128,.2))}
.oma-footer-btns{display:flex;gap:8px;align-items:center}
`,
      },
    },
  }),
})
