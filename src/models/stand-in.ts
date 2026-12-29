import { advocates, seatIds, seatName, type SeatId } from '../tribunal/line-up.ts'
import type { AdvocateStatement, JudgeStatement, Point } from '../tribunal/statements.ts'
import { ModelCallError, type Allowance, type ModelClient, type ModelReply, type ModelRequest } from './client.ts'

interface StandInOptions {
  callsLeft?: number
  notOffered?: string[]
  /** Replaces the usual answers, so that a test can script what goes wrong. */
  answer?: (seat: SeatId, attempt: number, request: ModelRequest) => Promise<ModelReply>
}

/** An answer in the right shape that says nothing, and says that it says nothing. */
export function standInReply(seat: SeatId): ModelReply {
  const name = seatName(seat)
  const say = (what: string) => `Stand-in text for ${name}: ${what}.`
  const point = (n: number): Point => ({
    claim: say(`claim ${n}`), facts: ['F1'], scenes: [say(`scene ${n}`)], guesses: [{ guess: say(`guess ${n}`), facts: ['F1'] }],
  })
  const statement: AdvocateStatement | JudgeStatement = advocates.some((a) => a.id === seat)
    ? {
        position: say('position'),
        points: [point(1), point(2), point(3)],
        strongestPointAgainst: { point: say('point against'), answer: say('answer') },
        doubt: say('doubt'),
        closing: say('closing'),
      }
    : {
        verdict: seat === 'judge-b' ? 'NOT JUSTIFIED' : 'JUSTIFIED',
        mainPrinciple: say('principle'),
        reasons: [point(1), point(2)],
        strongestObjection: { objection: say('objection'), answer: say('answer') },
        doubtThatWouldFlip: say('doubt'),
      }
  return { text: JSON.stringify(statement), tokens: { input: 1000, output: 100, reasoning: 0 }, cost: 0 }
}

/** Takes the place of the models. It makes no network calls and costs nothing. */
export class StandIn implements ModelClient {
  readonly source = 'stand-in'
  /** Every request it received, in order. */
  readonly requests: ModelRequest[] = []
  private callsLeft: number
  private readonly options: StandInOptions
  private readonly attempts = new Map<SeatId, number>()

  constructor(options: StandInOptions = {}) {
    this.options = options
    this.callsLeft = options.callsLeft ?? 50
  }

  async freeCallsLeft(_signal: AbortSignal): Promise<Allowance> {
    const now = new Date()
    const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
    return { callsLeft: this.callsLeft, resetsAt }
  }

  async offered(models: string[], _signal: AbortSignal): Promise<string[]> {
    return models.filter((model) => !this.options.notOffered?.includes(model))
  }

  async call(request: ModelRequest): Promise<ModelReply> {
    this.requests.push(request)
    if (this.callsLeft === 0) throw new ModelCallError('No free calls are left today.', { canRetry: false })
    this.callsLeft -= 1

    const name = /^Seat: (\S+)$/m.exec(request.instructions)?.[1]
    const seat = seatIds.find((id) => id === name)
    if (!seat) throw new ModelCallError(`The instructions name no known seat: "${name}"`, { canRetry: false })
    const attempt = (this.attempts.get(seat) ?? 0) + 1
    this.attempts.set(seat, attempt)
    return this.options.answer ? this.options.answer(seat, attempt, request) : standInReply(seat)
  }
}
