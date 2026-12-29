import { ModelCallError, type ModelClient, type TokenCounts } from '../models/client.ts'
import type { TribunalCase } from './case-files.ts'
import { checkAdvocate, checkFullPanel, checkJudge, type Checked } from './checks.ts'
import { advocates, checkLineUp, judges, type AdvocateId, type JudgeId, type LineUp, type SeatId } from './line-up.ts'
import { advocatePrompt, judgePrompt, withCorrection, type FourArguments, type Prompt } from './prompts.ts'
import { checkRequest } from './separation.ts'
import { defaultSettings, type Settings } from './settings.ts'
import { renderAdvocate, type AdvocateStatement, type JudgeStatement } from './statements.ts'

export interface CallRecord {
  seat: SeatId
  model: string
  attempt: 1 | 2
  result: 'accepted' | 'rejected' | 'failed'
  problems: string[]
  tokens?: TokenCounts
  cost?: number
}

export interface TrialRecord {
  outcome: 'complete' | 'incomplete'
  source: ModelClient['source']
  startedAt: Date
  lineUp: LineUp
  chargeSheet: string
  arguments: Partial<Record<AdvocateId, AdvocateStatement>>
  rulings: Partial<Record<JudgeId, JudgeStatement>>
  /** Why the trial is incomplete. A failure without a seat concerns the whole trial. */
  failures: { seat?: SeatId; reason: string }[]
  /** Every call that was started, in order. */
  calls: CallRecord[]
  /** Free calls left today, after the trial. Missing when it could not be asked. */
  callsLeft?: number
  maxCalls: number
}

export type TrialResult = TrialRecord | { outcome: 'not started'; reason: string }

interface TrialOptions {
  case: TribunalCase
  lineUp: LineUp
  client: ModelClient
  settings?: Partial<Settings>
  /** Stops the trial, for example when the visitor closes the page. */
  signal?: AbortSignal
}

/** Gives up waiting when the signal fires, even if the work itself ignores the signal. */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const giveUp = () => reject(signal.reason)
    if (signal.aborted) giveUp()
    else signal.addEventListener('abort', giveUp, { once: true })
    // Always listen to the work, so that a failure after giving up is not left unhandled.
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', giveUp))
  })
}

/** Runs work with a time limit of its own. A signal from outside can end it earlier. */
async function within<T>(ms: number, message: string, work: (signal: AbortSignal) => Promise<T>, outside?: AbortSignal): Promise<T> {
  const limit = new AbortController()
  const stop = () => limit.abort(new Error('The trial was stopped from outside.'))
  if (outside?.aborted) stop()
  outside?.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(() => limit.abort(new Error(message)), ms)
  try {
    return await work(limit.signal)
  } finally {
    clearTimeout(timer)
    outside?.removeEventListener('abort', stop)
  }
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  let timer: NodeJS.Timeout
  return untilAborted(new Promise<void>((resolve) => { timer = setTimeout(resolve, ms) }), signal).finally(() => clearTimeout(timer))
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Finds a reason not to start, before any call is used. */
async function reasonNotToStart(lineUp: LineUp, client: ModelClient, settings: Settings, signal: AbortSignal): Promise<string | undefined> {
  const paid = checkLineUp(lineUp)
  if (paid.length > 0) return paid.join('. ')

  const { callsLeft, resetsAt } = await untilAborted(client.freeCallsLeft(signal), signal)
  // Written so that a count that is not a number also stops the trial.
  if (!(callsLeft >= settings.callsNeededToStart)) {
    return `Only ${callsLeft} free calls are left today, and a trial needs ${settings.callsNeededToStart}. The count resets at ${resetsAt.toISOString()}.`
  }
  const models = [...new Set(Object.values(lineUp))]
  const offered = await untilAborted(client.offered(models, signal), signal)
  const gone = models.filter((model) => !offered.includes(model))
  return gone.length > 0 ? `Not offered at the moment: ${gone.join(', ')}.` : undefined
}

export async function runTrial(options: TrialOptions): Promise<TrialResult> {
  const { case: c, lineUp, client } = options
  const settings = { ...defaultSettings, ...options.settings }
  const startedAt = new Date()
  const record: TrialRecord = {
    outcome: 'incomplete', source: client.source, startedAt, lineUp, chargeSheet: c.chargeSheet,
    arguments: {}, rulings: {}, failures: [], calls: [], maxCalls: settings.maxCallsPerTrial,
  }
  const late = `The deadline of ${settings.deadlineMs / 1000} seconds passed.`

  const refusal = await within(settings.deadlineMs, late, async (signal) => {
    const reason = await reasonNotToStart(lineUp, client, settings, signal).catch(
      (error: unknown) => `It could not be checked whether a trial can start. ${messageOf(error)}`,
    )
    if (reason) return reason
    await hearEveryone(c, client, settings, record, signal)
    return undefined
  }, options.signal)
  if (refusal) return { outcome: 'not started', reason: refusal }

  const missing = checkFullPanel({ ...record, outcome: 'complete' })
  if (missing.length === 0 && record.failures.length === 0) record.outcome = 'complete'

  const left = await within(5_000, 'No answer in time.', (signal) => untilAborted(client.freeCallsLeft(signal), signal), options.signal).catch(() => undefined)
  if (left) record.callsLeft = left.callsLeft
  return record
}

const isPaid = (call: CallRecord) => call.cost !== undefined && call.cost !== 0

function paidProblem(call: CallRecord): string {
  const problem = `The model reported a cost of ${call.cost} dollars. Only free calls are allowed.`
  call.problems = [problem]
  return problem
}

async function hearEveryone(c: TribunalCase, client: ModelClient, settings: Settings, record: TrialRecord, signal: AbortSignal): Promise<void> {
  const endsAt = record.startedAt.getTime() + settings.deadlineMs
  let retries = 0
  // Once the trial cannot be completed, calls under way may finish, but no new one starts.
  let ended = false

  function fail(reason: string, seat?: SeatId): undefined {
    ended = true
    record.failures.push(seat ? { seat, reason } : { reason })
  }

  /** Why the seat may not be asked again, if there is a reason. */
  function reasonNotToRetry(neededMs: number): string | undefined {
    if (signal.aborted) return messageOf(signal.reason)
    if (ended) return 'It was not asked again, because the trial had already ended.'
    if (retries >= settings.maxRetriesPerTrial) return 'It was not asked again, because the retries of this trial were used up.'
    if (endsAt - Date.now() < neededMs) return 'It was not asked again, because too little time was left.'
    return undefined
  }

  async function ask<T>(seat: SeatId, prompt: Prompt, args: FourArguments | undefined, check: (answer: string) => Checked<T>): Promise<T | undefined> {
    let own: { answer: string; problems: string[] } | undefined
    for (const attempt of [1, 2] as const) {
      if (record.calls.length >= settings.maxCallsPerTrial) {
        return fail(`It was not asked, because the trial had used its ${settings.maxCallsPerTrial} calls.`, seat)
      }
      const request = own ? withCorrection(prompt, own.answer, own.problems) : prompt
      const leaks = checkRequest(request, c, seat, args, own)
      if (leaks.length > 0) return fail(`A fault in this app: the request was stopped before it was sent. ${leaks.join(' ')}`, seat)

      const call: CallRecord = { seat, model: record.lineUp[seat], attempt, result: 'failed', problems: [] }
      record.calls.push(call)
      const askedAt = Date.now()
      let canRetry = true
      let waitMs = 0
      try {
        const reply = await untilAborted(
          client.call({ model: call.model, ...request, maxAnswerTokens: settings.maxAnswerTokens, signal }), signal)
        if (reply.tokens) call.tokens = reply.tokens
        if (reply.cost !== undefined) call.cost = reply.cost
        if (isPaid(call)) {
          call.result = 'rejected'
          return fail(paidProblem(call), seat)
        }
        const checked = check(reply.text)
        if (checked.ok) {
          call.result = 'accepted'
          return checked.statement
        }
        call.result = 'rejected'
        call.problems = checked.problems
        own = { answer: reply.text, problems: checked.problems }
      } catch (error) {
        call.problems = [messageOf(error)]
        if (error instanceof ModelCallError) {
          const { details } = error
          canRetry = details.canRetry ?? true
          waitMs = details.waitMs ?? 0
          if (details.tokens) call.tokens = details.tokens
          if (details.cost !== undefined) call.cost = details.cost
          if (isPaid(call)) return fail(paidProblem(call), seat)
        }
      }

      const why = call.problems.join(' ')
      if (attempt === 2 || !canRetry) return fail(why, seat)
      const noRetry = reasonNotToRetry(Date.now() - askedAt + waitMs)
      if (noRetry) return fail(noRetry === why ? why : `${why} ${noRetry}`, seat)
      retries += 1
      if (waitMs > 0) {
        await pause(waitMs, signal).catch(() => undefined)
        // The trial may have ended while this seat was waiting.
        const noLonger = reasonNotToRetry(0)
        if (signal.aborted || ended) return fail(`${why} ${noLonger ?? ''}`.trim(), seat)
      }
    }
    return undefined
  }

  await Promise.all(advocates.map(async ({ id }) => {
    const statement = await ask(id, advocatePrompt(c, id), undefined, (answer) => checkAdvocate(answer, c.factIds))
    if (statement) record.arguments[id] = statement
  }))

  const args = advocates.map(({ id }) => record.arguments[id]).filter((statement) => statement !== undefined).map(renderAdvocate)
  if (ended || args.length !== advocates.length) return

  const four = args as unknown as FourArguments
  await Promise.all(judges.map(async ({ id }) => {
    const statement = await ask(id, judgePrompt(c, id, four), four, (answer) => checkJudge(answer, c.factIds))
    if (statement) record.rulings[id] = statement
  }))
}
