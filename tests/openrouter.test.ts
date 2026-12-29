import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { ModelCallError } from '../src/models/client.ts'
import { candidates } from '../src/models/free-models.ts'
import { OpenRouter } from '../src/models/openrouter.ts'
import { completion, FakeServer, listed, type Answer } from './fixtures/fake-server.ts'

const key = 'test-key-that-must-stay-hidden'
const signal = new AbortController().signal
let server: FakeServer
let client: OpenRouter
beforeEach(async () => {
  server = new FakeServer()
  client = new OpenRouter(key, { baseUrl: await server.start() })
})
afterEach(() => server.stop())

const ask = (model = 'maker/model:free', using = signal) =>
  client.call({ model, instructions: 'Be brief.', material: 'The case.', maxAnswerTokens: 123, signal: using })
async function failure(answer: Answer): Promise<ModelCallError> {
  server.chat = () => answer
  const error = await ask().then(() => undefined, (e: unknown) => e)
  expect(error).toBeInstanceOf(ModelCallError)
  return error as ModelCallError
}
const problem = (status: number, message = 'What went wrong', headers = {}): Answer => ({ status, headers, body: { error: { code: status, message } } })

describe('what is sent', () => {
  test('the model, both texts and the longest answer, with the key in the header only', async () => {
    await ask()
    const [request] = server.chats
    expect(request).toMatchObject({ method: 'POST', headers: { authorization: `Bearer ${key}` } })
    expect(request!.body).toEqual({
      model: 'maker/model:free',
      messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: 'The case.' }],
      max_tokens: 123,
    })
  })

  test('the effort, for a model that offers it', async () => {
    await ask('z-ai/glm-5.3:free')
    await ask('recursive/flint-v1.1:free')
    expect(server.chats[0]!.body.reasoning).toEqual({ effort: 'low' })
    expect(server.chats[1]!.body).not.toHaveProperty('reasoning')
  })

  test('reasoning switched off, in the way each model offers', async () => {
    await ask('nvidia/nemotron-3.5-super-vl:free')
    await ask('particle-ai/particle-1:free')
    expect(server.chats[0]!.body.reasoning).toEqual({ enabled: false })
    expect(server.chats[1]!.body.reasoning).toEqual({ effort: 'none' })
  })

  test('nothing at all for a model that is not free', async () => {
    await expect(ask('maker/model')).rejects.toMatchObject({ message: expect.stringContaining(':free'), details: { canRetry: false } })
    expect(server.seen).toHaveLength(0)
  })

  test('every candidate is a free model', () => {
    expect(candidates).toHaveLength(8)
    expect(candidates.filter((c) => !c.model.endsWith(':free'))).toEqual([])
  })
})

describe('what comes back', () => {
  test('text, counts and cost as reported', async () => {
    server.chat = () => completion('Hello')
    expect(await ask()).toEqual({ text: 'Hello', tokens: { input: 100, output: 50, reasoning: 20 }, cost: 0 })
  })

  test('a cost above zero is passed on, not hidden', async () => {
    server.chat = () => completion('Hello', { usage: { cost: 0.01 } })
    expect(await ask()).toMatchObject({ cost: 0.01 })
  })

  test.each([[undefined], [null], [{}], [{ prompt_tokens: null, cost: 'free' }]])('usage of %j leaves the counts and cost blank', async (usage) => {
    server.chat = () => completion('Hello', { usage })
    expect(await ask()).toEqual({ text: 'Hello', tokens: {} })
  })
})

describe('what can go wrong', () => {
  test.each([400, 401, 402, 403, 404])('%i is not tried again', async (status) => {
    const error = await failure(problem(status))
    expect(error.details.canRetry).toBe(false)
    expect(error.message).toContain(String(status))
    expect(error.message).toContain('What went wrong')
  })

  test.each([408, 500, 502, 503])('%i may be tried again', async (status) => {
    expect((await failure(problem(status))).details.canRetry).toBe(true)
  })

  test('429 with a short time to wait', async () => {
    expect((await failure(problem(429, 'Busy', { 'Retry-After': '7' }))).details).toMatchObject({ canRetry: true, waitMs: 7_000 })
  })

  test('429 with a reset time shortly ahead', async () => {
    const { details } = await failure(problem(429, 'Busy', { 'X-RateLimit-Reset': String(Date.now() + 20_000) }))
    expect(details.canRetry).toBe(true)
    expect(details.waitMs).toBeGreaterThan(15_000)
    expect(details.waitMs).toBeLessThanOrEqual(20_000)
  })

  test('429 because the day is used up is not tried again', async () => {
    const midnight = String(Date.now() + 5 * 3_600_000)
    expect((await failure(problem(429, 'Daily limit', { 'X-RateLimit-Reset': midnight }))).details.canRetry).toBe(false)
  })

  describe.each([
    ['in the body of a 429', (error: object): Answer => ({ status: 429, body: { error } })],
    ['in an error inside a 200', (error: object): Answer => ({ body: { error } })],
    ['in an error on the choice of a 200', (error: object): Answer => completion(null, { choice: { error } })],
  ])('rate-limit headers %s', (_, answer) => {
    const limited = (headers: object) => failure(answer({ code: 429, message: 'Limit', metadata: { headers } }))

    test('a used-up day is not tried again', async () => {
      const { details } = await limited({ 'X-RateLimit-Limit': '50', 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(Date.now() + 5 * 3_600_000) })
      expect(details.canRetry).toBe(false)
    })

    test('a short wait is kept to, whatever the case of the names', async () => {
      const { details } = await limited({ 'x-ratelimit-reset': Date.now() + 20_000 })
      expect(details.canRetry).toBe(true)
      expect(details.waitMs).toBeGreaterThan(15_000)
      expect(details.waitMs).toBeLessThanOrEqual(20_000)
    })
  })

  test('the longer wait counts when the response and the body differ', async () => {
    const error = { code: 429, message: 'Limit', metadata: { headers: { 'X-RateLimit-Reset': String(Date.now() + 5 * 3_600_000) } } }
    expect((await failure({ status: 429, headers: { 'Retry-After': '3' }, body: { error } })).details.canRetry).toBe(false)
  })

  test('429 without a time waits ten seconds', async () => {
    expect((await failure(problem(429))).details).toMatchObject({ canRetry: true, waitMs: 10_000 })
  })

  test('an error at the top of a 200 response', async () => {
    const error = await failure({ body: { error: { code: 502, message: 'Provider down' }, usage: { cost: 0 } } })
    expect(error.message).toContain('Provider down')
    expect(error.details).toMatchObject({ canRetry: true, cost: 0 })
  })

  test('an error on the choice of a 200 response, next to half an answer', async () => {
    const error = await failure(completion('{"position": "He', { finish: 'error', choice: { error: { code: 403, message: 'Flagged' } } }))
    expect(error.message).toContain('Flagged')
    expect(error.details.canRetry).toBe(false)
    expect(error.details.tokens).toMatchObject({ output: 50 })
  })

  test("the provider's own words are included", async () => {
    const error = await failure({ status: 502, body: { error: { code: 502, message: 'Provider returned error', metadata: { provider_name: 'Acme', raw: 'out of memory' } } } })
    expect(error.message).toContain('Acme')
    expect(error.message).toContain('out of memory')
  })

  test.each([
    ['empty', completion(''), 'empty'],
    ['only spaces', completion(' \n'), 'empty'],
    ['null', completion(null), 'empty'],
    ['cut off by the length limit', completion('{"a":1}', { finish: 'length' }), 'length'],
    ['stopped by an error without details', completion('Half', { finish: 'error' }), 'error'],
  ])('an answer that is %s may be tried again, and keeps its counts', async (_, answer, why) => {
    const error = await failure(answer)
    expect(error.message).toContain(why)
    expect(error.details).toMatchObject({ canRetry: true, tokens: { input: 100, output: 50 }, cost: 0 })
  })

  test('an answer stopped by a content filter is not tried again', async () => {
    expect((await failure(completion('Half', { finish: 'content_filter' }))).details.canRetry).toBe(false)
  })

  test.each<[string, Answer]>([
    ['no choices', { body: { choices: [] } }],
    ['a web page', { body: '<html>Bad gateway</html>' }],
    ['half a JSON text', { body: '{"choices": [' }],
    ['a list', { body: [] }],
    ['a closed connection', 'drop'],
  ])('%s is a failed call that may be tried again', async (_, answer) => {
    expect((await failure(answer)).details.canRetry).toBe(true)
  })

  test('an abort stops the call at once', async () => {
    server.chat = () => 'hang'
    const stop = new AbortController()
    const waiting = ask('maker/model:free', stop.signal)
    setTimeout(() => stop.abort(new Error('Time is up.')), 20)
    await expect(waiting).rejects.toThrow('Time is up.')
  })
})

describe('the key', () => {
  test('is hidden in an error text that repeats it', async () => {
    const error = await failure(problem(401, `Bad key: ${key}`))
    expect(error.message).not.toContain(key)
    expect(inspect(error, { depth: 9 })).not.toContain(key)
  })

  test.each([
    ['message', { message: `${'x'.repeat(280)}${key}` }],
    ['raw', { message: 'Refused', metadata: { raw: `${'x'.repeat(280)}${key}` } }],
  ])('leaves no part behind when a long %s is shortened in the middle of it', async (_, error) => {
    const { message } = await failure({ status: 401, body: { error: { code: 401, ...error } } })
    expect(message).toContain('xxx')
    expect(message).not.toContain(key.slice(0, 6))
  })

  test('cannot be read from the client', () => {
    for (const text of [String(client), JSON.stringify(client), inspect(client, { depth: 9, showHidden: true })]) expect(text).not.toContain(key)
  })

  test('an unusable key does not show up in the error either', async () => {
    const odd = new OpenRouter(`${key}\nmore`, { baseUrl: 'http://127.0.0.1:1' })
    const error = await odd.call({ model: 'a/b:free', instructions: '', material: '', maxAnswerTokens: 1, signal }).catch((e: unknown) => e)
    expect(inspect(error, { depth: 9 })).not.toContain(key)
  })

  test('must not be blank', () => {
    expect(() => new OpenRouter('  ')).toThrow('key')
  })

  test('is not sent when the public list is read', async () => {
    server.publicModels = () => listed('a/b:free')
    expect(await client.publiclyListed(['a/b:free', 'c/d:free'], signal)).toEqual(['a/b:free'])
    expect(server.seen[0]!.headers.authorization).toBeUndefined()
  })
})

describe('the calls left today', () => {
  test('come from the account, and reset at the next midnight UTC', async () => {
    server.callsLeft = 42
    const { callsLeft, resetsAt } = await client.freeCallsLeft(signal)
    expect(callsLeft).toBe(42)
    expect(resetsAt.toISOString()).toMatch(/T00:00:00\.000Z$/)
    expect(resetsAt.getTime() - Date.now()).toBeGreaterThan(0)
    expect(resetsAt.getTime() - Date.now()).toBeLessThanOrEqual(24 * 3_600_000)
  })

  test.each([
    [{}], [{ data: {} }], [{ data: { free_model_daily_requests: {} } }],
    [{ data: { free_model_daily_requests: { remaining: '50' } } }], [{ data: { free_model_daily_requests: { remaining: 1.5 } } }],
  ])('%j is not taken for a number', async (body) => {
    server.key = () => ({ body })
    await expect(client.freeCallsLeft(signal)).rejects.toThrow('calls left')
  })

  test('a refused key is an error', async () => {
    server.key = () => problem(401)
    await expect(client.freeCallsLeft(signal)).rejects.toThrow('401')
  })
})

describe('the models that can be called', () => {
  test("come from the account's own list", async () => {
    server.accountModels = () => listed('a/b:free', 'other/model:free')
    server.publicModels = () => listed('a/b:free', 'c/d:free')
    expect(await client.offered(['a/b:free', 'c/d:free'], signal)).toEqual(['a/b:free'])
    expect(server.seen[0]).toMatchObject({ path: '/api/v1/models/user', headers: { authorization: `Bearer ${key}` } })
  })

  test.each([
    ['a price above zero', { prompt: '0', completion: '0.000001' }],
    ['a price for each request', { prompt: '0', completion: '0', request: '0.01' }],
    ['no price', undefined],
    ['half a price', { prompt: '0' }],
  ])('a model with %s does not count', async (_, pricing) => {
    server.accountModels = () => ({ body: { data: [{ id: 'a/b:free', pricing }] } })
    expect(await client.offered(['a/b:free'], signal)).toEqual([])
  })

  test('a missing list is an error', async () => {
    server.accountModels = () => ({ body: {} })
    await expect(client.offered(['a/b:free'], signal)).rejects.toThrow('list')
  })
})

test('the tests themselves cannot reach OpenRouter', async () => {
  await expect(fetch('https://openrouter.ai/api/v1/models')).rejects.toThrow('may not reach')
  expect(server.seen).toHaveLength(0)
})
