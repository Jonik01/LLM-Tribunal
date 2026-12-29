import { expect, test } from 'vitest'
import { ModelCallError, type ModelRequest } from '../src/models/client.ts'
import { StandIn, standInReply } from '../src/models/stand-in.ts'
import { checkAdvocate, checkJudge } from '../src/tribunal/checks.ts'
import { advocates, judges } from '../src/tribunal/line-up.ts'

const signal = new AbortController().signal
const request = (seat: string): ModelRequest => ({
  model: 'stand-in/model:free', instructions: `Seat: ${seat}\nMore text.`, material: '', maxAnswerTokens: 100, signal,
})

test.each(advocates.map((a) => a.id))('gives an acceptable statement for %s, marked as a stand-in', async (seat) => {
  const reply = await new StandIn().call(request(seat))
  expect(checkAdvocate(reply.text, ['F1'])).toMatchObject({ ok: true })
  expect(reply.text).toContain('Stand-in')
  expect(reply.cost).toBe(0)
})

test.each(judges.map((j) => j.id))('gives an acceptable ruling for %s, marked as a stand-in', async (seat) => {
  const reply = await new StandIn().call(request(seat))
  expect(checkJudge(reply.text, ['F1'])).toMatchObject({ ok: true })
  expect(reply.text).toContain('Stand-in')
})

test('counts calls, and refuses once none are left', async () => {
  const client = new StandIn({ callsLeft: 1 })
  await client.call(request('jon-snow'))
  expect((await client.freeCallsLeft(signal)).callsLeft).toBe(0)
  const error = await client.call(request('jon-snow')).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ModelCallError)
  expect((error as ModelCallError).details.canRetry).toBe(false)
})

test('counts a failed call too', async () => {
  const client = new StandIn({ callsLeft: 5, answer: async () => { throw new Error('down') } })
  await expect(client.call(request('jon-snow'))).rejects.toThrow('down')
  expect((await client.freeCallsLeft(signal)).callsLeft).toBe(4)
})

test('says which models are offered', async () => {
  const client = new StandIn({ notOffered: ['b:free'] })
  expect(await client.offered(['a:free', 'b:free'], signal)).toEqual(['a:free'])
})

test('a test can script the answers by seat and attempt', async () => {
  const client = new StandIn({ answer: async (seat, attempt) => attempt === 1 ? { text: `${seat} ${attempt}` } : standInReply(seat) })
  expect((await client.call(request('judge-a'))).text).toBe('judge-a 1')
  expect((await client.call(request('judge-a'))).text).toContain('Stand-in')
  expect(client.requests).toHaveLength(2)
})
