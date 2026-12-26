import { timeoutForEffort, maxTimeoutForEffort } from './config.js'
import { EFFORTS, MODES, isRecord, safeErrorText, type Effort, type Mode } from './model.js'
import type { AdvisorRuntime, AskInput, InvocationContext } from './runtime.js'

interface ExecAgentLike {
  id?: unknown
  session?: {
    id?: unknown
    header?: { cwd?: unknown }
  }
}
export interface ToolExecLike {
  callId?: unknown
  rootCallId?: unknown
  agent?: ExecAgentLike
  signal?: AbortSignal
}

interface ToolDefinitionLike {
  name: string
  description: string
  parameters: Record<string, unknown>
  output: {
    schema: Record<string, unknown>
    render: (args: unknown, value: unknown) => Array<{ type: 'text'; text: string }>
  }
  timeoutMs?: number
  execute: (args: unknown, exec: ToolExecLike) => Promise<unknown>
}

export interface ToolsHostLike {
  tools: { register(definition: ToolDefinitionLike): () => void }
  get?(name: string): unknown
}

export interface AdvisorJobHandleLike {
  id: string
  updateProgress(line: string): void
}

export interface AdvisorJobOutcomeLike {
  status: 'completed' | 'killed' | 'failed'
  detail?: string
  result?: string
}

export interface AdvisorJobHooksLike {
  done: Promise<AdvisorJobOutcomeLike>
  cancel(reason?: string): void
}

export interface AdvisorJobSpecLike {
  kind: string
  label: string
  owner?: string
  toolCall?: { callId: string; rootCallId: string }
  outputLimitBytes?: number
  run(job: AdvisorJobHandleLike): AdvisorJobHooksLike
}

export interface AdvisorJobsRegistryLike {
  start(spec: AdvisorJobSpecLike): string
}

export type GetJobsLike = () => AdvisorJobsRegistryLike | undefined

function isJobsRegistry(value: unknown): value is AdvisorJobsRegistryLike {
  return typeof value === 'object' && value !== null
    && typeof (value as { start?: unknown }).start === 'function'
}

function syncAskInput(raw: Record<string, unknown>, runtime: AdvisorRuntime): { input: AskInput; model: string; mode: Mode; effort: Effort; timeoutMs: number } {
  const context = optionalString(raw, 'context')
  const model = optionalString(raw, 'model') ?? runtime.getDefaultModel()
  if (!runtime.config.allowedModels.includes(model)) {
    throw new Error(`Model ${JSON.stringify(model)} is not in allowedModels`)
  }
  const size = raw.maxOutputChars ?? runtime.config.maxOutputChars
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 100) {
    throw new Error('maxOutputChars must be an integer >= 100')
  }
  const list = stringList(raw.context_excerpts, 'context_excerpts')
  const refs = stringList(raw.context_refs, 'context_refs')
  const mode = optionalMode(raw)
  const requestedEffort = optionalEffort(raw)
  const effort = requestedEffort ?? runtime.config.defaultEffort
  const input: AskInput = {
    question: requiredString(raw, 'question'),
    mode,
    effort: requestedEffort,
    maxOutputChars: size,
    ...(model === undefined ? {} : { model }),
    ...(context === undefined ? {} : { context }),
    ...(list === undefined ? {} : { excerpts: list }),
    ...(refs === undefined ? {} : { refs }),
  }
  return { input, model, mode, effort, timeoutMs: timeoutForEffort(runtime.config, effort) }
}

function startAdvisorJob(
  runtime: AdvisorRuntime,
  jobs: AdvisorJobsRegistryLike,
  details: { input: AskInput; model: string; mode: Mode; effort: Effort; timeoutMs: number },
  invocation: InvocationContext,
  exec: ToolExecLike,
): string {
  const { input, model, mode, effort } = details
  const controller = new AbortController()
  let cancelReason = '已取消'
  const owner = typeof exec.agent?.id === 'string' && exec.agent.id !== '' ? exec.agent.id : invocation.sessionId
  const callId = typeof exec.callId === 'string' && exec.callId !== '' ? exec.callId : undefined
  const rootCallId = typeof exec.rootCallId === 'string' && exec.rootCallId !== '' ? exec.rootCallId : callId
  const job = jobs.start({
    kind: 'advisor',
    label: `顾问咨询：${model} · ${mode} · effort=${effort}`,
    owner,
    ...(callId !== undefined && rootCallId !== undefined ? { toolCall: { callId, rootCallId } } : {}),
    outputLimitBytes: Math.max(131072, input.maxOutputChars * 24 + 16384),
    run(handle) {
      handle.updateProgress(`外部顾问后台处理中（${model}，effort=${effort}，不设请求超时；完成或取消时结束）`)
      const done = (async (): Promise<AdvisorJobOutcomeLike> => {
        try {
          const result = await runtime.ask(input, { ...invocation, signal: controller.signal, timeoutMs: null })
          const payload = JSON.stringify(result)
          if (controller.signal.aborted) return { status: 'killed', detail: cancelReason, result: payload }
          if (result.error) return { status: 'failed', detail: result.error.code, result: payload }
          return { status: 'completed', result: payload }
        } catch (error) {
          const payload = JSON.stringify({ error: { code: 'advisor-job-error', message: safeErrorText(error) } })
          if (controller.signal.aborted) return { status: 'killed', detail: cancelReason, result: payload }
          return { status: 'failed', detail: safeErrorText(error), result: payload }
        }
      })()
      return {
        done,
        cancel(reason?: string) {
          cancelReason = reason ?? cancelReason
          if (!controller.signal.aborted) controller.abort(new Error(cancelReason))
        },
      }
    },
  })
  return String(job)
}

function invocation(exec: ToolExecLike): InvocationContext {
  const id = exec.agent?.session?.id
  if (typeof id !== 'string' || id === '') {
    throw new Error('Advisor tools require an active agent session.')
  }
  const cwd = exec.agent?.session?.header?.cwd
  return {
    sessionId: id,
    cwd: typeof cwd === 'string' ? cwd : undefined,
    ...(exec.signal ? { signal: exec.signal } : {}),
  }
}

function argsObject(args: unknown): Record<string, unknown> {
  if (!isRecord(args)) throw new Error('Tool arguments must be an object.')
  return args
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error(`${key} must be a string`)
  return value
}

function requiredString(args: Record<string, unknown>, key: string): string {
  const value = optionalString(args, key)
  if (value === undefined || value.trim() === '') throw new Error(`${key} is required and must be a non-empty string`)
  return value
}

function stringList(value: unknown, key: string): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'string') return [value]
  if (!Array.isArray(value)) throw new Error(`${key} must be a string or an array of strings`)
  if (value.length > 128) throw new Error(`${key} has too many items`)
  if (value.some((item) => typeof item !== 'string')) throw new Error(`${key} must contain only strings`)
  return value as string[]
}

function optionalMode(args: Record<string, unknown>): Mode {
  const value = args.mode
  if (value === undefined || value === null) return '解读'
  if (typeof value !== 'string' || !(MODES as readonly string[]).includes(value)) {
    throw new Error(`mode must be one of ${MODES.join('、')}`)
  }
  return value as Mode
}

function optionalEffort(args: Record<string, unknown>): Effort | null {
  const value = args.effort
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !(EFFORTS as readonly string[]).includes(value)) {
    throw new Error(`effort must be one of ${EFFORTS.join(', ')}`)
  }
  return value as Effort
}

function stringOrArraySchema(description: string) {
  return {
    description,
    oneOf: [
      { type: 'string' },
      { type: 'array', items: { type: 'string' } },
    ],
  } as const
}

const OBJECT_OUTPUT = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args: unknown, value: unknown): Array<{ type: 'text'; text: string }> => [{
    type: 'text',
    text: JSON.stringify(value, null, 2) ?? 'null',
  }],
}

/** Tool descriptions are model-readable operating instructions, not UI labels. */
export function createToolDefinitions(runtime: AdvisorRuntime, getJobs?: GetJobsLike): ToolDefinitionLike[] {
  const timeout = maxTimeoutForEffort(runtime.config) * 2 + 30000
  const ask: ToolDefinitionLike = {
    name: 'advisor_ask',
    description: [
      'Ask a separately configured external advisory model for a read-only second opinion when judgment, debugging, derivation, design or review would benefit. You stay responsible for execution and verification; do not delegate the task itself.',
      'You decide what context to share. Prefer a concise, self-contained question plus only the relevant excerpts you select. Use context_excerpts for selected snippets from the main conversation or code; optionally use context_refs for specific files/lines. Never include credentials, tokens, private keys or unrelated sensitive data.',
      'When the DSH jobs service is available this tool defaults to background execution: it returns {kind:"background", jobId, ...} immediately instead of blocking. Background jobs have no provider request timeout: they run until completion or job_kill; DSH automatically wakes you with a completion notice when done. Continue useful work and do not poll. If the notice does not inline the full result, read it with job_output (use wait only when you genuinely need it), cancel with job_kill. The completed job result is the JSON AskResult including answer and callId. Set run_in_background:false only when you need the answer in this turn and accept the per-effort foreground timeout. If the jobs service is unavailable, omitted run_in_background falls back to foreground.',
      'For a related follow-up use context:"keep" (or omit it) to reuse the same provider+model+context prefix and cache; background jobs serialize per main session, so a follow-up waits for the earlier turn without corrupting thread order. Start context:"new" for a different topic. Changing model/provider archives the old context and rebuilds cache. Mode, effort and output length apply to this request. If effort is omitted the plugin default is used (initially high); mode:"补丁" asks the read-only advisor for structured edit/diff suggestions (returned in suggestedEdits) that you review, apply with your own editing tools, and verify. The response includes usage/cache read/create fields and a callId you can pass to advisor_log.',
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['question'],
      properties: {
        question: { type: 'string', description: 'The precise question for the advisor. Include the goal, constraints and expected output; do not include secrets.' },
        model: { type: 'string', description: 'Optional model id. Use advisor_models to choose a currently allowed model; omit to use the current default.' },
        mode: { type: 'string', enum: [...MODES], description: '解读=explain, 方案=options and plan, 推导=derive, 评审=review, 补丁=read-only structured edit/diff suggestions for the lead model to review and apply. Default 解读.' },
        effort: { type: 'string', enum: [...EFFORTS], description: 'Optional reasoning effort for this request: low, medium, high or max. Omit to use the plugin default (initially high). Higher effort gets a larger foreground timeout; background jobs run without a request timeout.' },
        context: { type: 'string', description: 'Omit or "keep" for the current thread; "new" starts a fresh thread with a short handoff; any other string selects or creates a named thread for this main session.' },
        maxOutputChars: { type: 'integer', description: 'Soft visible answer length in characters (integer >= 100). Defaults to the plugin setting (initially 4000); larger values also raise the provider max_tokens budget.' },
        run_in_background: { type: 'boolean', description: 'Optional. Omit to follow the plugin default (initially true when DSH jobs are available). true registers a non-blocking background job; false forces a foreground call.' },
        context_excerpts: stringOrArraySchema('Optional lead-selected snippets (string or array of strings) from the main conversation or code. Shares maxRefChars with context_refs; never include secrets.'),
        context_refs: stringOrArraySchema('Optional file references (string or array of strings) in path or path:start-end form, relative to session cwd. Shares maxRefChars with context_excerpts; sensitive files are rejected.'),
      },
    },
    output: OBJECT_OUTPUT,
    timeoutMs: timeout,
    async execute(args, exec): Promise<unknown> {
      const raw = argsObject(args)
      const runInBackgroundRaw = raw.run_in_background
      if (runInBackgroundRaw !== undefined && typeof runInBackgroundRaw !== 'boolean') {
        throw new Error('run_in_background must be a boolean')
      }
      const details = syncAskInput(raw, runtime)
      const inv = invocation(exec)
      const jobs = getJobs?.()
      if (runInBackgroundRaw === true && jobs === undefined) {
        throw new Error('Background advisor tasks require the DSH jobs service. Omit run_in_background or set it to false to run in the foreground.')
      }
      const background = runInBackgroundRaw === false
        ? false
        : runInBackgroundRaw === true
          ? true
          : runtime.config.backgroundByDefault && jobs !== undefined
      if (background) {
        const jobId = startAdvisorJob(runtime, jobs!, details, inv, exec)
        return {
          kind: 'background',
          jobId,
          status: 'running',
          provider: runtime.config.providerId,
          model: details.model,
          mode: details.mode,
          effort: details.effort,
          timeoutMs: null,
          maxOutputChars: details.input.maxOutputChars,
          note: '顾问已在后台运行，不设客户端请求超时，会一直运行到完成或被取消，不会阻塞当前回合。完成后 DSH 会自动通知并唤醒主模型；若通知未内联完整结果，用 job_output 读取，用 job_kill 取消。完成结果中的 callId 可用于 advisor_log。',
        }
      }
      return await runtime.ask(details.input, inv)
    },
  }

  const models: ToolDefinitionLike = {
    name: 'advisor_models',
    description: 'List the currently allowed advisor models, the active default (which may have been changed by advisor_default_model), this main session’s recently used advisor models, and configured capability metadata. Does not call the provider or spend quota.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: OBJECT_OUTPUT,
    async execute(args, exec): Promise<unknown> {
      argsObject(args)
      return runtime.getModels(invocation(exec).sessionId)
    },
  }

  const defaultModel: ToolDefinitionLike = {
    name: 'advisor_default_model',
    description: 'Change the default advisor model for future calls when none is specified. The model must be in the allowed model list. This stores a local override; it does not edit DSH configuration, upgrade a plan, or rotate an existing context immediately.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['model'],
      properties: { model: { type: 'string', description: 'An allowed model id from advisor_models.' } },
    },
    output: OBJECT_OUTPUT,
    async execute(args): Promise<unknown> {
      const raw = argsObject(args)
      return await runtime.setDefaultModel(requiredString(raw, 'model'))
    },
  }

  const quota: ToolDefinitionLike = {
    name: 'advisor_quota',
    description: 'Read the configured advisor subscription quota status and actionable advice. Default returns the cached background snapshot without network access. Set refresh:true sparingly when current figures are needed; it may wait on the provider and spend one quota request. Missing credentials are reported without throwing.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { refresh: { type: 'boolean', description: 'Request an immediate refresh from the provider. Default false reads the cached snapshot.' } },
    },
    output: OBJECT_OUTPUT,
    timeoutMs: runtime.config.requestTimeoutMs + 5000,
    async execute(args, exec): Promise<unknown> {
      const raw = argsObject(args)
      if (raw.refresh !== undefined && typeof raw.refresh !== 'boolean') throw new Error('refresh must be a boolean')
      return await runtime.quota(raw.refresh === true, exec.signal)
    },
  }

  const log: ToolDefinitionLike = {
    name: 'advisor_log',
    description: 'Append an adoption note to the local, metadata-only advisor usage ledger. Use it after you decide whether advice helped. Pass the callId returned by advisor_ask and a short purpose; never put secrets or full user content in purpose/note. Append-only: it does not rewrite the original ask line.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['purpose', 'adopted'],
      properties: {
        purpose: { type: 'string', description: 'Why advice was sought or what the purpose was (short, non-sensitive).' },
        adopted: { type: 'boolean', description: 'Whether the advice was actually adopted or materially used.' },
        note: { type: 'string', description: 'Optional short non-sensitive follow-up note.' },
        model: { type: 'string', description: 'Optional model id associated with the note.' },
        contextKey: { type: 'string', description: 'Optional context name associated with the note.' },
        callId: { type: 'string', description: 'The advisor_ask callId this note relates to, when available.' },
      },
    },
    output: OBJECT_OUTPUT,
    async execute(args, exec): Promise<unknown> {
      const raw = argsObject(args)
      const adopted = raw.adopted
      if (typeof adopted !== 'boolean') throw new Error('adopted must be a boolean')
      const optional = (key: string): string | undefined => optionalString(raw, key)
      const model = optional('model')
      const contextKey = optional('contextKey')
      const callId = optional('callId')
      const note = optional('note')
      return await runtime.log({
        purpose: requiredString(raw, 'purpose'),
        adopted,
        ...(note === undefined ? {} : { note }),
        ...(model === undefined ? {} : { model }),
        ...(contextKey === undefined ? {} : { contextKey }),
        ...(callId === undefined ? {} : { callId }),
      }, invocation(exec))
    },
  }

  const context: ToolDefinitionLike = {
    name: 'advisor_context',
    description: 'Inspect or maintain advisor threads belonging to the current main DSH session. status shows metadata and token/cache totals; list shows compact metadata for active and retained archived threads; compact forces the same checkpoint compression as automatic compaction; reset archives the current thread and opens a fresh empty one. No action deletes history immediately. This does not print full transcripts.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['action'],
      properties: {
        action: { type: 'string', enum: ['status', 'list', 'reset', 'compact'] },
        contextKey: { type: 'string', description: 'Optional named context in this main session. Omit for the current thread; ignored by list.' },
      },
    },
    output: OBJECT_OUTPUT,
    timeoutMs: timeout,
    async execute(args, exec): Promise<unknown> {
      const raw = argsObject(args)
      const action = raw.action
      if (action !== 'status' && action !== 'list' && action !== 'reset' && action !== 'compact') {
        throw new Error('action must be one of status, list, reset, compact')
      }
      const contextKey = optionalString(raw, 'contextKey')
      return await runtime.contextAction({
        action,
        ...(contextKey === undefined ? {} : { contextKey }),
      }, invocation(exec))
    },
  }

  return [ask, models, defaultModel, quota, log, context]
}

export function registerAdvisorTools(host: ToolsHostLike, runtime: AdvisorRuntime): () => void {
  const getJobs: GetJobsLike = () => {
    const candidate = host.get?.('jobs')
    return isJobsRegistry(candidate) ? candidate : undefined
  }
  const disposers = createToolDefinitions(runtime, getJobs).map((definition) => host.tools.register(definition))
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
