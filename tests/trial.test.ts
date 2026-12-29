import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ModelCallError, type ModelReply, type ModelRequest } from '../src/models/client.ts'
import { StandIn, standInReply } from '../src/models/stand-in.ts'
import { checkFullPanel } from '../src/tribunal/checks.ts'
import { advocates, judges, sameModel, type SeatId } from '../src/tribunal/line-up.ts'
import type { Settings } from '../src/tribunal/settings.ts'
import { runTrial, type TrialRecord } from '../src/tribunal/trial.ts'
import { goodAdvocate, goodJudge } from './fixtures/answers.ts'
import { fixtureCase } from './fixtures/case.ts'

type Answer = (seat: SeatId, attempt: number, request: ModelRequest) => Promise<ModelReply>
const lineUp = sameModel('stand-in/model:free')
const isJudge = (seat: string) => seat.startsWith('judge')
const seatOf = (request: ModelRequest) => /^Seat: (\S+)$/m.exec(request.instructions)![1]!
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const never = () => new Promise<ModelReply>(() => {})

function trial(client: StandIn, settings: Partial<Settings> = {}, models = lineUp) {
  return runTrial({ case: fixtureCase, lineUp: models, client, settings })
}
async function record(client: StandIn, settings: Partial<Settings> = {}): Promise<TrialRecord> {
  const result = await trial(client, settings)
  if (result.outcome === 'not started') throw new Error(result.reason)
  return result
}
const scripted = (answer: Answer, callsLeft = 50) => new StandIn({ answer, callsLeft })
const reasons = (r: TrialRecord) => r.failures.map((f) => `${f.seat ?? 'trial'}: ${f.reason}`).join('\n')

describe('a trial that must not start', () => {
  test('starts with 10 calls left but not with 9, and says when the count resets', async () => {
    expect((await trial(new StandIn({ callsLeft: 10 }))).outcome).toBe('complete')
    const client = new StandIn({ callsLeft: 9 })
    const result = await trial(client)
    expect(result).toMatchObject({ outcome: 'not started', reason: expect.stringMatching(/9 .*\d{4}-\d\d-\d\dT00:00/) })
    expect(client.requests).toHaveLength(0)
  })

  test('the number of calls needed is a setting', async () => {
    expect((await trial(new StandIn({ callsLeft: 9 }), { callsNeededToStart: 9 })).outcome).toBe('complete')
  })

  test('when a model is no longer offered', async () => {
    const client = new StandIn({ notOffered: ['gone/model:free'] })
    const result = await trial(client, {}, { ...lineUp, 'judge-c': 'gone/model:free' })
    expect(result).toMatchObject({ outcome: 'not started', reason: expect.stringContaining('gone/model:free') })
    expect(client.requests).toHaveLength(0)
  })

  test('when a model is not free', async () => {
    const client = new StandIn()
    const result = await trial(client, {}, { ...lineUp, 'judge-c': 'paid/model' })
    expect(result).toMatchObject({ outcome: 'not started', reason: expect.stringContaining('paid/model') })
    expect(client.requests).toHaveLength(0)
  })

  test.each([
    ['fails', () => Promise.reject(new Error('no connection'))],
    ['is not a number', () => Promise.resolve({ callsLeft: Number.NaN, resetsAt: new Date() })],
  ])('when the count of calls left %s', async (_, freeCallsLeft) => {
    const client = Object.assign(new StandIn(), { freeCallsLeft })
    expect((await trial(client)).outcome).toBe('not started')
    expect(client.requests).toHaveLength(0)
  })
})

describe('a complete trial', () => {
  test('takes seven calls and holds seven statements', async () => {
    const client = new StandIn()
    const result = await record(client)
    expect(result.outcome).toBe('complete')
    expect(Object.keys(result.arguments)).toHaveLength(4)
    expect(Object.keys(result.rulings)).toHaveLength(3)
    expect(result.calls.map((call) => call.result)).toEqual(Array(7).fill('accepted'))
    expect(result.callsLeft).toBe(43)
    expect(result.failures).toEqual([])
  })

  test('hears all four advocates before any judge is asked', async () => {
    const finished: string[] = []
    const result = await record(scripted(async (seat) => {
      if (isJudge(seat)) expect(finished.filter((id) => !isJudge(id))).toHaveLength(4)
      else await pause(seat === 'grey-worm' ? 20 : 1)
      finished.push(seat)
      return standInReply(seat)
    }))
    expect(finished).toHaveLength(7)
    expect(result.outcome).toBe('complete')
  })

  test('no advocate sees another argument, and no judge sees another ruling, even in a retry', async () => {
    const client = scripted(async (seat, attempt) => {
      if (seat === 'judge-c' && attempt === 1) {
        await pause(20) // by now the other two rulings are in
        return { text: JSON.stringify({ ...goodJudge('MARK-judge-c'), verdict: 'PERHAPS' }) }
      }
      return { text: JSON.stringify(isJudge(seat) ? goodJudge(`MARK-${seat}`) : goodAdvocate(`MARK-${seat}`)) }
    })
    expect((await record(client)).outcome).toBe('complete')
    expect(client.requests).toHaveLength(8)
    for (const request of client.requests) {
      const sent = `${request.instructions}\n${request.material}`
      const seat = seatOf(request)
      const seen = [...advocates, ...judges].map((s) => s.id).filter((id) => sent.includes(`MARK-${id}`))
      const retry = isJudge(seat) && sent.includes('not accepted')
      expect(seen).toEqual(isJudge(seat) ? [...advocates.map((a) => a.id), ...(retry ? [seat] : [])] : [])
    }
  })

  test('each seat gets its own model', async () => {
    const client = new StandIn()
    await trial(client, {}, { ...lineUp, 'judge-b': 'other/model:free' })
    expect(client.requests.filter((r) => r.model === 'other/model:free').map(seatOf)).toEqual(['judge-b'])
  })
})

describe('answers that are not accepted', () => {
  test('a rejected answer is tried once more, with its own problems', async () => {
    const client = scripted(async (seat, attempt) =>
      seat === 'jon-snow' && attempt === 1 ? { text: JSON.stringify({ ...goodAdvocate(), points: [] }) } : standInReply(seat))
    const result = await record(client)
    expect(result.outcome).toBe('complete')
    expect(result.calls.filter((c) => c.seat === 'jon-snow').map((c) => [c.attempt, c.result])).toEqual([[1, 'rejected'], [2, 'accepted']])
    const retry = client.requests.filter((r) => seatOf(r) === 'jon-snow')[1]!
    expect(retry.material).toContain('three points')
  })

  test.each([
    ['an empty answer', '', 'empty'],
    ['a refusal in prose', 'I cannot take part in this.', 'no JSON'],
  ])('%s twice ends the trial, names the seat, and calls no judge', async (_, text, why) => {
    const client = scripted(async (seat) => (seat === 'grey-worm' ? { text } : standInReply(seat)))
    const result = await record(client)
    expect(result.outcome).toBe('incomplete')
    expect(reasons(result)).toMatch(new RegExp(`grey-worm: .*${why}`))
    expect(result.arguments['grey-worm']).toBeUndefined()
    expect(client.requests.filter((r) => isJudge(seatOf(r)))).toHaveLength(0)
  })

  test('four failing advocates share three retries', async () => {
    const client = scripted(async (seat, attempt) => (attempt === 1 ? { text: '' } : standInReply(seat)))
    const result = await record(client)
    expect(result.outcome).toBe('incomplete')
    expect(client.requests).toHaveLength(7)
  })

  test('never makes an eleventh call, whatever the retry settings say', async () => {
    const client = scripted(async (seat, attempt) => (attempt === 1 ? { text: '' } : standInReply(seat)))
    const result = await record(client, { maxRetriesPerTrial: 99 })
    expect(result.outcome).toBe('incomplete')
    expect(client.requests).toHaveLength(10)
  })

  test('once a seat has failed for good, no other seat is tried again', async () => {
    const client = scripted(async (seat) => {
      if (seat === 'jon-snow') return { text: '' }
      if (seat === 'grey-worm') { await pause(20); return { text: '' } }
      return standInReply(seat)
    })
    await record(client)
    expect(client.requests.filter((r) => seatOf(r) === 'grey-worm')).toHaveLength(1)
  })
})

describe('calls that go wrong', () => {
  test('a failed call is tried once more', async () => {
    const result = await record(scripted(async (seat, attempt) => {
      if (seat === 'judge-a' && attempt === 1) throw new Error('connection lost')
      return standInReply(seat)
    }))
    expect(result.outcome).toBe('complete')
    expect(result.calls.find((c) => c.result === 'failed')).toMatchObject({ seat: 'judge-a', attempt: 1 })
  })

  test('free calls running out midway leave an incomplete trial and no further calls', async () => {
    let made = 0
    const client = scripted(async (seat) => {
      made += 1
      if (made > 5) throw new ModelCallError('No free calls are left today.', { canRetry: false })
      return standInReply(seat)
    })
    const result = await record(client)
    expect(result.outcome).toBe('incomplete')
    expect(reasons(result)).toContain('No free calls are left today.')
    expect(client.requests).toHaveLength(7)
    expect(Object.keys(result.rulings)).toHaveLength(1)
  })

  test('a reported cost above zero ends the trial', async () => {
    const client = scripted(async (seat) => ({ ...standInReply(seat), ...(seat === 'jon-snow' ? { cost: 0.001 } : {}) }))
    const result = await record(client)
    expect(result.outcome).toBe('incomplete')
    expect(reasons(result)).toContain('cost')
    expect(client.requests).toHaveLength(4)
  })

  test('a missing cost and missing counts are kept as missing', async () => {
    const result = await record(scripted(async (seat) => ({ text: standInReply(seat).text })))
    expect(result.outcome).toBe('complete')
    expect(result.calls.every((c) => c.cost === undefined && c.tokens === undefined)).toBe(true)
  })
})

describe('time', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  test('a call that never returns ends the trial at the deadline', async () => {
    const client = scripted((seat) => (seat === 'jon-snow' ? never() : Promise.resolve(standInReply(seat))))
    const running = record(client)
    await vi.advanceTimersByTimeAsync(279_000)
    expect(client.requests).toHaveLength(4)
    await vi.advanceTimersByTimeAsync(1_000)
    const result = await running
    expect(result.outcome).toBe('incomplete')
    expect(reasons(result)).toContain('280 seconds')
    expect(result.calls.find((c) => c.seat === 'jon-snow')).toMatchObject({ result: 'failed' })
    expect(client.requests).toHaveLength(4)
    expect(client.requests[0]!.signal.aborted).toBe(true)
  })

  test('the seconds of each call and of the whole trial are recorded', async () => {
    const client = scripted(async (seat, attempt) => {
      await pause(isJudge(seat) ? 30_000 : 12_340)
      if (seat === 'judge-b' && attempt === 1) throw new ModelCallError('Busy.', { waitMs: 5_000 })
      return standInReply(seat)
    })
    const running = record(client)
    await vi.advanceTimersByTimeAsync(100_000)
    const result = await running
    expect(result.outcome).toBe('complete')
    expect(result.calls.map((call) => call.seconds)).toEqual([12.3, 12.3, 12.3, 12.3, 30, 30, 30, 30])
    expect(result.seconds).toBe(77.3)
  })

  test('a call that never returns has the seconds until it was given up', async () => {
    const running = record(scripted((seat) => (seat === 'jon-snow' ? never() : Promise.resolve(standInReply(seat)))))
    await vi.advanceTimersByTimeAsync(280_000)
    expect((await running).calls[0]!.seconds).toBe(280)
  })

  test('a retry does not start when less time is left than the first attempt took', async () => {
    const client = scripted(async (seat) => {
      if (seat !== 'jon-snow') return standInReply(seat)
      await pause(150_000)
      return { text: '' }
    })
    const running = record(client)
    await vi.advanceTimersByTimeAsync(150_000)
    const result = await running
    expect(reasons(result)).toContain('time')
    expect(client.requests).toHaveLength(4)
  })

  test('asking for the calls left cannot hang either', async () => {
    const client = Object.assign(new StandIn(), { freeCallsLeft: () => new Promise<never>(() => {}) })
    const running = trial(client)
    await vi.advanceTimersByTimeAsync(280_000)
    expect((await running).outcome).toBe('not started')
  })
})

describe('what a failed call can say', () => {
  test('its tokens and cost are kept', async () => {
    const result = await record(scripted(async (seat, attempt) => {
      if (seat === 'judge-a' && attempt === 1) throw new ModelCallError('Cut off.', { tokens: { input: 9, output: 8 }, cost: 0 })
      return standInReply(seat)
    }))
    expect(result.calls.find((c) => c.result === 'failed')).toMatchObject({ tokens: { input: 9, output: 8 }, cost: 0 })
  })

  test('a cost above zero ends the trial, without a retry', async () => {
    const client = scripted(async (seat) => {
      if (seat === 'jon-snow') throw new ModelCallError('Cut off.', { cost: 0.002 })
      return standInReply(seat)
    })
    const result = await record(client)
    expect(reasons(result)).toContain('cost of 0.002')
    expect(client.requests).toHaveLength(4)
  })

  describe('with a time to wait', () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())
    const busyFor = (waitMs: number) => scripted(async (seat, attempt) => {
      if (seat === 'jon-snow' && attempt === 1) throw new ModelCallError('Busy.', { waitMs })
      return standInReply(seat)
    })

    test('the retry waits that long', async () => {
      const client = busyFor(30_000)
      const running = record(client)
      await vi.advanceTimersByTimeAsync(29_000)
      expect(client.requests).toHaveLength(4)
      await vi.advanceTimersByTimeAsync(1_000)
      expect((await running).outcome).toBe('complete')
    })

    test('there is no retry when the wait would pass the deadline', async () => {
      const client = busyFor(300_000)
      const result = await record(client)
      expect(reasons(result)).toContain('too little time')
      expect(client.requests).toHaveLength(4)
    })

    test('no retry follows a wait during which the trial has ended', async () => {
      const client = scripted(async (seat) => {
        if (seat === 'jon-snow') throw new ModelCallError('Busy.', { waitMs: 30_000 })
        if (seat === 'grey-worm') { await pause(10_000); throw new ModelCallError('Gone.', { canRetry: false }) }
        return standInReply(seat)
      })
      const running = record(client)
      await vi.advanceTimersByTimeAsync(31_000)
      expect((await running).outcome).toBe('incomplete')
      expect(client.requests).toHaveLength(4)
    })
  })
})

describe('stopping a trial from outside', () => {
  test('midway: it is incomplete, says so, and starts no more calls', async () => {
    const stop = new AbortController()
    const client = scripted(async (seat) => {
      if (seat === 'judge-b') stop.abort()
      return isJudge(seat) ? never() : standInReply(seat)
    })
    const result = await runTrial({ case: fixtureCase, lineUp, client, signal: stop.signal })
    if (result.outcome === 'not started') throw new Error(result.reason)
    expect(result.outcome).toBe('incomplete')
    expect(reasons(result)).toContain('stopped')
    expect(client.requests.length).toBeLessThanOrEqual(7)
    expect(client.requests.at(-1)!.signal.aborted).toBe(true)
  })

  test('before the start: no call is made', async () => {
    const client = new StandIn()
    const result = await runTrial({ case: fixtureCase, lineUp, client, signal: AbortSignal.abort() })
    expect(result).toMatchObject({ outcome: 'not started', reason: expect.stringContaining('stopped') })
    expect(client.requests).toHaveLength(0)
  })
})

test('a record with six statements cannot pass as complete', async () => {
  const good = await record(new StandIn())
  expect(checkFullPanel(good)).toEqual([])
  const { ['judge-c']: _, ...rulings } = good.rulings
  expect(checkFullPanel({ ...good, rulings })).toEqual([expect.stringContaining('Judge C')])
})
