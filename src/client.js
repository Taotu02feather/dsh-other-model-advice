window.__ModuleLoader__.load({
  id: 'dsh-other-model-advice',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useId } = React

    const ENTRY_ID = 'dsh-other-model-advice'
    const NS = 'dshOtherModelAdvice'
    const DEFAULT_REF = 'MINIMAX_M_PLAN_API_KEY'
    const CRED_REF_RE = /^[A-Za-z_][A-Za-z0-9_]*$/
    const LEGAL_KEY_RE = /^[\x21-\x7E]+$/
    const QUICK_MODELS = ['MiniMax-M4', 'MiniMax-M3.1-Flash', 'MiniMax-M3', 'MiniMax-M4-Highspeed']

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
      advancedSummary: '高级设置（凭据引用名与自定义端点）',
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
      advancedSummary: 'Advanced (credential reference & custom endpoints)',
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
    }

    function readDraftFromValue(value) {
      const src = value && typeof value === 'object' ? value : {}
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
      }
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

    function sameDraft(a, b) {
      return a.region === b.region
        && a.defaultModel === b.defaultModel
        && a.credentialRef === b.credentialRef
        && a.baseUrl === b.baseUrl
        && a.quotaUrl === b.quotaUrl
        && a.explicitCacheControl === b.explicitCacheControl
        && a.injectCharter === b.injectCharter
        && a.injectQuota === b.injectQuota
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

      const hostDraft = readDraftFromValue(snapshot.value)
      const configAvailable = snapshot.status === 'ready'
      const configWritable = configAvailable && snapshot.writable !== false
      const hasConfigChanges = configAvailable && !sameDraft(draft, hostDraft)
      const keyCheck = validateKeyInput(keyDraft)
      const credRefValid = CRED_REF_RE.test(draft.credentialRef.trim())
      const hasKeyChanges = !keyCheck.empty
      const hasChanges = hasConfigChanges || hasKeyChanges
      const invalid = !credRefValid || !keyCheck.ok || draft.allowedModels.length === 0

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
        } catch (error) {
          setStatusMsg({ tone: 'error', text: t('saveFailed', { reason: error instanceof Error ? error.message : String(error) }) })
        } finally {
          setSaving(false)
        }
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
