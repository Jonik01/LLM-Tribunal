import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface Seen { method: string; path: string; headers: IncomingHttpHeaders; body: any }
/** A string is sent as it stands, anything else as JSON. 'hang' never answers, 'drop' closes the connection. */
export type Answer = { status?: number; headers?: Record<string, string>; body: unknown } | 'hang' | 'drop'

/** Takes the place of OpenRouter, on this computer. */
export class FakeServer {
  readonly seen: Seen[] = []
  callsLeft = 50
  chat: (request: Seen, n: number) => Answer = () => completion('{}')
  key: () => Answer = () => ({ body: { data: { free_model_daily_requests: { used: 50 - this.callsLeft, limit: 50, remaining: this.callsLeft } } } })
  accountModels: () => Answer = () => ({ body: { data: [] } })
  publicModels: () => Answer = () => this.accountModels()
  private server?: Server

  async start(): Promise<string> {
    this.server = createServer((req, res) => {
      let text = ''
      req.on('data', (part) => (text += part))
      req.on('end', () => {
        const seen: Seen = { method: req.method!, path: req.url!, headers: req.headers, body: text ? JSON.parse(text) : undefined }
        this.seen.push(seen)
        const answer = this.route(seen)
        if (answer === 'hang') return
        if (answer === 'drop') return void req.socket.destroy()
        res.writeHead(answer.status ?? 200, answer.headers)
        res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body))
      })
    })
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/api/v1`
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise((resolve) => this.server?.close(resolve))
  }

  get chats(): Seen[] {
    return this.seen.filter((request) => request.path === '/api/v1/chat/completions')
  }

  private route(request: Seen): Answer {
    if (request.path === '/api/v1/chat/completions') {
      this.callsLeft -= 1
      return this.chat(request, this.chats.length)
    }
    if (request.path === '/api/v1/key') return this.key()
    if (request.path === '/api/v1/models/user') return this.accountModels()
    if (request.path === '/api/v1/models') return this.publicModels()
    return { status: 404, body: { error: { code: 404, message: 'No such address' } } }
  }
}

export function completion(content: string | null, more: { finish?: string; usage?: unknown; choice?: object } = {}): Answer {
  const usage = 'usage' in more ? more.usage : { prompt_tokens: 100, completion_tokens: 50, completion_tokens_details: { reasoning_tokens: 20 }, cost: 0 }
  return { body: { choices: [{ finish_reason: more.finish ?? 'stop', message: { role: 'assistant', content }, ...more.choice }], usage } }
}

export const listed = (...ids: string[]): Answer => ({ body: { data: ids.map((id) => ({ id, pricing: { prompt: '0', completion: '0' } })) } })
