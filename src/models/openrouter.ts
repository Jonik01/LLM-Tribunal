import { ModelCallError, type Allowance, type ModelClient, type ModelReply, type ModelRequest, type TokenCounts } from './client.ts'
import { candidates } from './free-models.ts'

type Json = Record<string, unknown>

const longestWaitMs = 60_000
const busyWaitMs = 10_000
const faultWaitMs = 2_000

const asObject = (value: unknown): Json => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {})
const asNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)

/** Token counts and cost exactly as reported. What is missing stays missing. */
function readUsage(body: Json): { tokens: TokenCounts; cost?: number } {
  const usage = asObject(body['usage'])
  const input = asNumber(usage['prompt_tokens'])
  const output = asNumber(usage['completion_tokens'])
  const reasoning = asNumber(asObject(usage['completion_tokens_details'])['reasoning_tokens'])
  const cost = asNumber(usage['cost'])
  return {
    tokens: {
      ...(input === undefined ? {} : { input }),
      ...(output === undefined ? {} : { output }),
      ...(reasoning === undefined ? {} : { reasoning }),
    },
    ...(cost === undefined ? {} : { cost }),
  }
}

/** The rate-limit headers that an error repeats in its own body. */
function headersInError(error: Json): Headers {
  const headers = new Headers()
  for (const [name, value] of Object.entries(asObject(asObject(error['metadata'])['headers']))) {
    // Only these two are needed, and an unusual name or value must not cause an error of its own.
    if (/^(?:retry-after|x-ratelimit-reset)$/i.test(name) && Number.isFinite(Number(value))) headers.set(name, String(Number(value)))
  }
  return headers
}

function waitIn(headers: Headers): number | undefined {
  const seconds = Number(headers.get('Retry-After') ?? Number.NaN)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const resetsAt = Number(headers.get('X-RateLimit-Reset') ?? Number.NaN)
  return Number.isFinite(resetsAt) ? Math.max(0, resetsAt - Date.now()) : undefined
}

/** The time to wait that the server asks for, in the response or in the error. The longer one counts. */
function askedWaitMs(headers: Headers, error: Json): number | undefined {
  const waits = [waitIn(headers), waitIn(headersInError(error))].filter((wait) => wait !== undefined)
  return waits.length > 0 ? Math.max(...waits) : undefined
}

/** Whether asking again could help, by the kind of error. */
function retryAdvice(code: number, headers: Headers, error: Json): { canRetry: boolean; waitMs?: number } {
  if (code !== 408 && code !== 429 && code < 500) return { canRetry: false }
  const waitMs = askedWaitMs(headers, error) ?? (code === 429 ? busyWaitMs : faultWaitMs)
  // A long wait means that the free calls of the day are used up.
  return waitMs > longestWaitMs ? { canRetry: false } : { canRetry: true, waitMs }
}

/** Calls free models through OpenRouter. The rules it follows are listed, with links, in docs/plans/turn-3.md. */
export class OpenRouter implements ModelClient {
  readonly source = 'openrouter'
  // Private in the language itself, so that printing the client cannot show the key.
  readonly #key: string
  readonly #baseUrl: string

  constructor(key: string, options: { baseUrl?: string } = {}) {
    if (key.trim() === '') throw new Error('The OpenRouter key is blank.')
    this.#key = key.trim()
    this.#baseUrl = options.baseUrl ?? 'https://openrouter.ai/api/v1'
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    const { model, instructions, material, maxAnswerTokens, signal } = request
    if (!model.endsWith(':free')) {
      throw new ModelCallError(`Nothing was sent: "${model}" is not a free model, because its name does not end in ":free".`, { canRetry: false })
    }
    const effort = candidates.find((candidate) => candidate.model === model)?.effort
    const { body, headers } = await this.#send('/chat/completions', signal, {
      model,
      messages: [{ role: 'system', content: instructions }, { role: 'user', content: material }],
      max_tokens: maxAnswerTokens,
      ...(effort ? { reasoning: { effort } } : {}),
    })

    const usage = readUsage(body)
    const choice = asObject(Array.isArray(body['choices']) ? body['choices'][0] : undefined)
    // An error can come inside a successful response, next to part of an answer. That part is never used.
    for (const error of [body['error'], choice['error']].filter(Boolean).map(asObject)) {
      const code = asNumber(error['code']) ?? 500
      throw this.#failure(`The model failed (${code}): ${this.#describe(error)}`, { ...usage, ...retryAdvice(code, headers, error) })
    }
    const text = asObject(choice['message'])['content']
    const finish = choice['finish_reason']
    if (finish === 'length') throw this.#failure('The answer was cut off at the length limit.', usage)
    if (finish === 'content_filter') throw this.#failure('The answer was stopped by a content filter.', { ...usage, canRetry: false })
    if (finish === 'error') throw this.#failure('The answer was stopped by an error.', usage)
    if (typeof text !== 'string' || text.trim() === '') throw this.#failure('The answer was empty.', usage)
    if (text.includes(this.#key)) throw this.#failure('The answer was thrown away, because it contained the key.', { ...usage, canRetry: false })
    return { text, ...usage }
  }

  async freeCallsLeft(signal: AbortSignal): Promise<Allowance> {
    const { body } = await this.#send('/key', signal)
    const left = asObject(asObject(body['data'])['free_model_daily_requests'])['remaining']
    if (!Number.isInteger(left)) throw new Error('OpenRouter did not report the number of free calls left today.')
    const now = new Date()
    return { callsLeft: left as number, resetsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)) }
  }

  /** From the list for this account, which leaves out what its privacy settings block. */
  async offered(models: string[], signal: AbortSignal): Promise<string[]> {
    return this.#listed('/models/user', models, signal, true)
  }

  /** From the list that anyone can read. */
  async publiclyListed(models: string[], signal: AbortSignal): Promise<string[]> {
    return this.#listed('/models', models, signal, false)
  }

  async #listed(path: string, models: string[], signal: AbortSignal, withKey: boolean): Promise<string[]> {
    const { body } = await this.#send(path, signal, undefined, withKey)
    if (!Array.isArray(body['data'])) throw new Error('OpenRouter did not send a list of models.')
    const free = body['data'].map(asObject).filter(({ pricing }) => {
      const prices = asObject(pricing)
      return ['prompt', 'completion'].every((part) => part in prices) && Object.values(prices).every((price) => Number(price) === 0)
    })
    return models.filter((model) => free.some(({ id }) => id === model))
  }

  async #send(path: string, signal: AbortSignal, content?: Json, withKey = true): Promise<{ body: Json; headers: Headers }> {
    let response: Response
    let text: string
    try {
      response = await fetch(`${this.#baseUrl}${path}`, {
        method: content ? 'POST' : 'GET',
        headers: { ...(withKey ? { Authorization: `Bearer ${this.#key}` } : {}), ...(content ? { 'Content-Type': 'application/json' } : {}) },
        ...(content ? { body: JSON.stringify(content) } : {}),
        redirect: 'error',
        signal,
      })
      text = await response.text()
    } catch (error) {
      if (signal.aborted) throw signal.reason
      // The original error is not passed on, because it can quote the headers.
      throw this.#failure(`OpenRouter could not be reached. ${error instanceof Error ? error.message : ''}`.trim(), { waitMs: faultWaitMs })
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = undefined
    }
    const body = asObject(parsed)
    if (!response.ok) {
      throw this.#failure(`OpenRouter answered ${response.status}: ${this.#describe(asObject(body['error']))}`, retryAdvice(response.status, response.headers, asObject(body['error'])))
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw this.#failure('OpenRouter sent something that could not be read.', { waitMs: faultWaitMs })
    return { body, headers: response.headers }
  }

  #hideKey(text: string): string {
    return text.replaceAll(this.#key, '[key hidden]')
  }

  #describe(error: Json): string {
    const metadata = asObject(error['metadata'])
    const parts = [error['message'], metadata['provider_name'], metadata['raw']].filter((part) => typeof part === 'string' && part !== '')
    // The key is hidden before the text is shortened. The other way round, a cut through the key would leave half of it.
    return parts.map((part) => this.#hideKey(String(part)).slice(0, 300)).join(' | ') || 'No explanation was given.'
  }

  #failure(message: string, details: ConstructorParameters<typeof ModelCallError>[1]): ModelCallError {
    return new ModelCallError(this.#hideKey(message), { canRetry: true, ...details })
  }
}
