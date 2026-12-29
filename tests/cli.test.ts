import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { defaultFolder, runCli } from '../src/cli.ts'
import { OpenRouter } from '../src/models/openrouter.ts'
import { StandIn, standInReply } from '../src/models/stand-in.ts'
import type { SeatId } from '../src/tribunal/line-up.ts'
import { writeFixtureCase } from './fixtures/case.ts'
import { completion, FakeServer, listed } from './fixtures/fake-server.ts'

let dir: string
let lines: string[]
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tribunal-cli-'))
  writeFixtureCase(join(dir, 'case'))
  lines = []
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const print = (line: string) => void lines.push(line)
const run = (client: StandIn, ...more: string[]) =>
  runCli(['--case', join(dir, 'case'), '--out', join(dir, 'runs'), ...more], { print, standIn: () => client })
function written(name: string): string {
  const [folder] = readdirSync(join(dir, 'runs'))
  return readFileSync(join(dir, 'runs', folder!, name), 'utf8')
}

test('writes both files of a complete trial', async () => {
  expect(await run(new StandIn())).toBe(0)
  expect(written('protocol.md')).toContain('### Judge C')
  expect(written('budget.csv')).toContain('7 of 10')
})

test('writes both files of an incomplete trial, and says why', async () => {
  const client = new StandIn({ answer: async (seat) => (seat === 'judge-a' ? { text: '' } : standInReply(seat)) })
  expect(await run(client)).toBe(1)
  expect(written('protocol.md')).toContain('INCOMPLETE')
  expect(written('budget.csv')).toContain('judge-a')
  expect(lines.join('\n')).toMatch(/Judge A.*empty/)
})

test('writes nothing when the trial does not start', async () => {
  expect(await run(new StandIn({ callsLeft: 3 }))).toBe(2)
  expect(existsSync(join(dir, 'runs'))).toBe(false)
  expect(lines.join('\n')).toContain('3 free calls')
})

test('does not start on a changed case', async () => {
  writeFixtureCase(join(dir, 'case'))
  rmSync(join(dir, 'case', 'judge-format.md'))
  const client = new StandIn()
  expect(await run(client)).toBe(2)
  expect(client.requests).toHaveLength(0)
  expect(lines.join('\n')).toContain('judge-format.md')
})

test('explains an option it does not know', async () => {
  expect(await run(new StandIn(), '--verdict')).toBe(2)
  expect(lines.join('\n')).toContain('--verdict')
})

test('never prints a verdict, so nobody counts them on the screen', async () => {
  await run(new StandIn())
  expect(lines.join('\n')).not.toContain('JUSTIFIED')
})

describe('a real trial', () => {
  let server: FakeServer
  let baseUrl: string
  const key = 'test-key-that-must-stay-hidden'
  const model = 'maker/model:free'
  const real = (args: string[], env: Record<string, string> = { OPENROUTER_API_KEY: key }) =>
    runCli(['--case', join(dir, 'case'), '--out', join(dir, 'runs'), ...args], { print, env, openRouter: (k) => new OpenRouter(k, { baseUrl }) })
  beforeEach(async () => {
    server = new FakeServer()
    server.accountModels = () => listed(model)
    server.chat = ({ body }) => completion(standInReply(/^Seat: (\S+)$/m.exec(body.messages[0].content)![1] as SeatId).text)
    baseUrl = await server.start()
  })
  afterEach(() => server.stop())

  test('uses the model that was named, and is not labeled as a test run', async () => {
    expect(await real(['--real', '--model', model])).toBe(0)
    expect(server.chats).toHaveLength(7)
    expect(server.chats.every((request) => request.body.model === model)).toBe(true)
    expect(written('protocol.md')).not.toContain('test run')
    expect(written('budget.csv')).toContain('reported by OpenRouter')
    expect(written('budget.csv')).toContain('FREE CALLS LEFT TODAY,,,43')
  })

  test('is only run when asked for', async () => {
    expect(await real([])).toBe(0)
    expect(server.seen).toHaveLength(0)
    expect(written('protocol.md')).toContain('test run')
  })

  test.each<[string, string[], Record<string, string> | undefined, string]>([
    ['without a model', ['--real'], undefined, '--model'],
    ['with a model that is not free', ['--real', '--model', 'maker/model'], undefined, ':free'],
    ['without a key', ['--real', '--model', model], {}, 'OPENROUTER_API_KEY'],
    ['when a model is named without --real', ['--model', model], undefined, '--real'],
  ])('does not start %s', async (_, args, env, why) => {
    expect(await real(args, env)).toBe(2)
    expect(server.chats).toHaveLength(0)
    expect(lines.join('\n')).toContain(why)
  })

  test('never shows the key, even when the server repeats it', async () => {
    server.chat = () => ({ status: 401, body: { error: { code: 401, message: `Bad key ${key}` } } })
    expect(await real(['--real', '--model', model])).toBe(1)
    expect([lines.join('\n'), written('protocol.md'), written('budget.csv')].join('\n')).not.toContain(key)
    expect(written('protocol.md')).toContain('[key hidden]')
  })
})

test('real trials and stand-in trials go to different folders', () => {
  expect(defaultFolder(true)).toBe(join('runs', 'real'))
  expect(defaultFolder(false)).toBe(join('runs', 'stand-in'))
})
