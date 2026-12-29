export interface Allowance {
  callsLeft: number
  resetsAt: Date
}

export interface ModelRequest {
  model: string
  instructions: string
  material: string
  maxAnswerTokens: number
  signal: AbortSignal
}

export interface TokenCounts {
  input?: number
  output?: number
  reasoning?: number
}

/** What came back. Counts and cost are left out when they were not reported. They are never filled in. */
export interface ModelReply {
  text: string
  tokens?: TokenCounts
  /** In US dollars. */
  cost?: number
}

export class ModelCallError extends Error {
  readonly canRetry: boolean
  constructor(message: string, canRetry = true) {
    super(message)
    this.name = 'ModelCallError'
    this.canRetry = canRetry
  }
}

export interface ModelClient {
  readonly source: 'stand-in' | 'openrouter'
  freeCallsLeft(signal: AbortSignal): Promise<Allowance>
  /** Of the given models, the ones that can be called now. */
  offered(models: string[], signal: AbortSignal): Promise<string[]>
  call(request: ModelRequest): Promise<ModelReply>
}
