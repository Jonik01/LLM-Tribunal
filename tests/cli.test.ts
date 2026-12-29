import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { runCli } from '../src/cli.ts'
import { StandIn, standInReply } from '../src/models/stand-in.ts'
import { writeFixtureCase } from './fixtures/case.ts'

let dir: string
let lines: string[]
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tribunal-cli-'))
  writeFixtureCase(join(dir, 'case'))
  lines = []
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const run = (client: StandIn, ...more: string[]) =>
  runCli(['--case', join(dir, 'case'), '--out', join(dir, 'runs'), ...more], client, (line) => lines.push(line))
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
