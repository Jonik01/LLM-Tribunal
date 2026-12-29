import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { checkCaseFiles, loadCase } from '../src/tribunal/case-files.ts'
import { fixtureCase, writeFixtureCase } from './fixtures/case.ts'

const files = [
  'charge-sheet.md', 'evidence-rules.md', 'advocate-format.md', 'judge-format.md',
  'advocates/jon-snow.md', 'advocates/tyrion-lannister.md', 'advocates/daenerys-targaryen.md', 'advocates/grey-worm.md',
  'judges/judge-a.md', 'judges/judge-b.md', 'judges/judge-c.md',
]

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tribunal-case-'))
  writeFixtureCase(dir)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('loads an unchanged case', async () => {
  expect(await checkCaseFiles(dir)).toEqual([])
  expect(await loadCase(dir)).toEqual(fixtureCase)
})

test.each(files)('catches one changed letter in %s, and does not load', async (file) => {
  const path = join(dir, file)
  writeFileSync(path, readFileSync(path, 'utf8').replace('Fixture', 'Fixtura'))
  expect(await checkCaseFiles(dir)).toEqual([expect.stringContaining(file)])
  await expect(loadCase(dir)).rejects.toThrow(file)
})

test('catches an addition at the end of a file', async () => {
  appendFileSync(join(dir, 'charge-sheet.md'), '\n')
  expect(await checkCaseFiles(dir)).toHaveLength(1)
})

test('catches a missing file', async () => {
  rmSync(join(dir, 'judges/judge-c.md'))
  expect(await checkCaseFiles(dir)).toEqual([expect.stringContaining('judges/judge-c.md')])
})

test('catches a missing fingerprint', async () => {
  const path = join(dir, 'fingerprints.json')
  const { ['judge-format.md']: _, ...rest } = JSON.parse(readFileSync(path, 'utf8'))
  writeFileSync(path, JSON.stringify(rest))
  expect(await checkCaseFiles(dir)).toEqual([expect.stringContaining('judge-format.md')])
})

test('does not load a case without numbered facts', async () => {
  writeFixtureCase(dir, { 'charge-sheet.md': 'No facts here.\n' })
  await expect(loadCase(dir)).rejects.toThrow('fact')
})
