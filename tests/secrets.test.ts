import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { checkTrackedFiles, findKeys } from '../scripts/secrets.ts'

// Put together at run time, so this file never contains something that looks like a key.
const fakeKey = ['sk', 'or', 'v1', '0123456789abcdef'.repeat(4)].join('-')

let repo: string
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'tribunal-secrets-'))
  execFileSync('git', ['init', '-q'], { cwd: repo })
})
afterEach(() => rmSync(repo, { recursive: true, force: true }))

function track(name: string, text: string) {
  writeFileSync(join(repo, name), text)
  execFileSync('git', ['-c', 'core.autocrlf=false', 'add', '-f', name], { cwd: repo })
}

test('finds an OpenRouter-style key, without repeating it', () => {
  const found = findKeys(`OPENROUTER_API_KEY=${fakeKey}`)
  expect(found).toHaveLength(1)
  expect(found[0]).not.toContain(fakeKey)
})

test('leaves prose about keys alone', () => {
  expect(findKeys('Keys look like sk-or-v1-... and stay out of Git.')).toEqual([])
})

test('catches a key in a tracked file', () => {
  track('notes.txt', `my key is ${fakeKey}\n`)
  expect(checkTrackedFiles(repo).join()).toContain('notes.txt')
})

test('catches a tracked .env file', () => {
  track('.env', 'NOTHING=1\n')
  expect(checkTrackedFiles(repo).join()).toContain('.env')
})

test('ignores files that Git does not track', () => {
  writeFileSync(join(repo, 'local.txt'), fakeKey)
  expect(checkTrackedFiles(repo)).toEqual([])
})

test('this repository has no key in a tracked file', () => {
  expect(checkTrackedFiles(process.cwd())).toEqual([])
})
