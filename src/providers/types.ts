import type { Effort, ProviderMessage, QuotaSnapshot, Usage } from '../model.js'

export interface ProviderCallRequest {
  model: string
  /** Resolved only in memory for this call. Never log or persist this field. */
  apiKey: string
  /** The immutable advisor system block. */
  system: string
  messages: ProviderMessage[]
  maxOutputTokens: number
  effort?: Effort
  /** Asked by the kernel; the adapter maps this to its wire protocol. */
  explicitCacheControl: boolean
  signal?: AbortSignal
}

export interface ProviderCallResult {
  /** Complete assistant content, including any thinking/signature blocks. */
  content: Record<string, unknown>[]
  usage: Usage
  stopReason: string | null
  model: string
}

export interface ProviderAdapter {
  readonly id: string
  readonly baseUrl: string
  readonly api: 'anthropic-messages'
  readonly credentialRef: string
  readonly capabilities: {
    explicitCacheControl: boolean
    automaticPrefixCache: boolean
    effort: boolean
  }
  call(request: ProviderCallRequest): Promise<ProviderCallResult>
  quotaSnapshot(apiKey: string, signal?: AbortSignal): Promise<QuotaSnapshot>
}

export class ProviderHttpError extends Error {
  readonly status: number
  readonly providerCode: string | null

  constructor(status: number, providerCode: string | null, message: string) {
    super(message)
    this.name = 'ProviderHttpError'
    this.status = status
    this.providerCode = providerCode
  }
}
