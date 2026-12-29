import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { candidates } from '../src/models/free-models.ts'
import { OpenRouter } from '../src/models/openrouter.ts'
import { standInReply } from '../src/models/stand-in.ts'
import { runTryModels, tryModels } from '../src/try-models.ts'
import { fixtureCase, writeFixtureCase } from './fixtures/case.ts'
import { completion, FakeServer, listed } from './fixtures/fake-server.ts'

const key = 'test-key-that-must-stay-hidden'
const good = standInReply('jon-snow').text
const names = ['a/one:free', 'b/two:free', 'c/three:free']
let server: FakeServer
let baseUrl: string
let saved: string[]
beforeEach(async () => {
  saved = []
  server = new FakeServer()
  server.accountModels = () => listed(...names)
  server.chat = () => completion(good)
  baseUrl = await server.start()
})
afterEach(() => server.stop())

const run = (models = names, maxCallMs?: number) => tryModels({
  case: fixtureCase, client: new OpenRouter(key, { baseUrl }), models, ...(maxCallMs ? { maxCallMs } : {}),
  save: async (text) => void saved.push(text),
})
const row = (text: string, model: string) => text.split('\n').find((line) => line.startsWith(`| \`${model}\``))

describe('trying the models', () => {
  test('makes one call to each, with the prompt of an advocate, and records the result', async () => {
    const text = await run()
    expect(server.chats.map((request) => request.body.model)).toEqual(names)
    expect(server.chats[0]!.body.messages[1].content).toContain('The kettle was on.')
    expect(row(text, names[0]!)).toMatch(/\| \d+\.\d \| yes \| yes \| 100 \| 50 \| 20 \| 0 \| 49 \|/)
    expect(text).toContain(good)
    expect(text).toContain('Calls made: 3')
  })

  test('records the reasoning setting that each model was given', async () => {
    const models = ['nvidia/nemotron-3.5-super-vl:free', 'z-ai/glm-5.3:free', 'a/one:free']
    server.accountModels = () => listed(...models)
    const text = await run(models)
    expect(row(text, models[0]!)).toMatch(/\| switched off \|/)
    expect(row(text, models[1]!)).toMatch(/\| effort: low \|/)
    expect(row(text, models[2]!)).toMatch(/\| not set \|/)
  })

  test('refuses more than eight models, and a model that is not free', async () => {
    await expect(run(Array.from({ length: 9 }, (_, i) => `a/m${i}:free`))).rejects.toThrow('8')
    await expect(run(['a/paid'])).rejects.toThrow(':free')
    expect(server.chats).toHaveLength(0)
  })

  test('does not start with too few calls left', async () => {
    server.callsLeft = 2
    await expect(run()).rejects.toThrow('2 free calls')
    expect(server.chats).toHaveLength(0)
  })

  test('a model that fails does not stop the others, and its exact error is kept', async () => {
    server.chat = (_, n) => (n === 1 ? { status: 503, body: { error: { code: 503, message: 'No provider | available' } } } : completion(good))
    const text = await run()
    expect(server.chats).toHaveLength(3)
    expect(row(text, names[0]!)).toContain('503')
    expect(row(text, names[0]!)).toContain('No provider \\| available')
    expect(row(text, names[0]!)).toContain('unknown')
  })

  test('tells valid JSON apart from an accepted answer', async () => {
    server.chat = (_, n) => completion(['{"position":"x"}', 'No JSON here', good][n - 1]!)
    const text = await run()
    expect(row(text, names[0]!)).toMatch(/\| yes \| no \|/)
    expect(row(text, names[1]!)).toMatch(/\| no \| no \|/)
    expect(row(text, names[2]!)).toMatch(/\| yes \| yes \|/)
  })

  test('a cost above zero stops everything', async () => {
    server.chat = () => completion(good, { usage: { cost: 0.01 } })
    const text = await run()
    expect(server.chats).toHaveLength(1)
    expect(text).toContain('Stopped')
  })

  test('says whether a missing model is blocked for this account or gone, without calling it', async () => {
    server.accountModels = () => listed(names[0]!)
    server.publicModels = () => listed(names[0]!, names[1]!)
    const text = await run()
    expect(server.chats).toHaveLength(1)
    expect(row(text, names[1]!)).toContain("this account's settings block it")
    expect(row(text, names[2]!)).toContain('not offered')
  })

  test('stops a call that takes too long and goes on', async () => {
    server.chat = (_, n) => (n === 1 ? 'hang' : completion(good))
    const text = await run(names, 50)
    expect(row(text, names[0]!)).toContain('too long')
    expect(row(text, names[1]!)).toMatch(/\| yes \| yes \|/)
  })

  test('stops asking for the calls left in between, if asking uses a call', async () => {
    const report = server.key
    server.key = () => { const answer = report(); server.callsLeft -= 1; return answer }
    const text = await run()
    expect(server.seen.filter((request) => request.path === '/api/v1/key')).toHaveLength(2)
    expect(text).toContain('Asking for the count uses a call: yes')
  })

  test('saves after every model, so that a later fault loses nothing', async () => {
    let asked = 0
    const report = server.key
    server.key = () => (++asked > 2 ? { status: 500, body: '' } : report())
    await run()
    expect(saved).toHaveLength(3)
    expect(row(saved[0]!, names[0]!)).toContain('unknown')
    expect(saved[0]).not.toContain('b/two')
    expect(saved[2]).toContain('c/three')
  })
})

describe('the command', () => {
  let dir: string
  let lines: string[]
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tribunal-models-'))
    writeFixtureCase(join(dir, 'case'))
    lines = []
    server.accountModels = () => listed(...candidates.map((candidate) => candidate.model))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  const command = (args: string[], env: Record<string, string> = { OPENROUTER_API_KEY: key }) =>
    runTryModels(['--case', join(dir, 'case'), '--out', join(dir, 'out'), ...args], {
      print: (line) => void lines.push(line), env, openRouter: (k) => new OpenRouter(k, { baseUrl }),
    })

  test('without --real it only says what it would do', async () => {
    expect(await command([])).toBe(0)
    expect(server.seen).toHaveLength(0)
    expect(lines.join('\n')).toContain('8 calls')
    expect(existsSync(join(dir, 'out'))).toBe(false)
  })

  test('with --real it tries every candidate once and writes one file', async () => {
    expect(await command(['--real'])).toBe(0)
    expect(server.chats).toHaveLength(8)
    const files = readdirSync(join(dir, 'out'))
    expect(files).toHaveLength(1)
    expect(readFileSync(join(dir, 'out', files[0]!), 'utf8')).toContain('Calls made: 8')
  })

  test('can try only the models that are named', async () => {
    expect(await command(['--real', '--model', candidates[0]!.model])).toBe(0)
    expect(server.chats).toHaveLength(1)
  })

  test('does not start without a key', async () => {
    expect(await command(['--real'], {})).toBe(2)
    expect(server.seen).toHaveLength(0)
  })

  test('never writes or shows the key', async () => {
    server.chat = () => ({ status: 401, body: { error: { code: 401, message: key } } })
    await command(['--real'])
    const file = readFileSync(join(dir, 'out', readdirSync(join(dir, 'out'))[0]!), 'utf8')
    expect(`${lines.join('\n')}${file}`).not.toContain(key)
    expect(file).toContain('[key hidden]')
  })
})
