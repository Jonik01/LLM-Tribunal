import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const openRouterKey = /sk-or-(?:v\d+-)?[A-Za-z0-9]{16,}/g

/** Finds text that looks like an OpenRouter key. Hits are shortened, so a report never repeats a key. */
export function findKeys(text: string): string[] {
  return [...text.matchAll(openRouterKey)].map(([key]) => `${key.slice(0, 12)}...`)
}

/** Looks through every file that Git tracks in this folder. */
export function checkTrackedFiles(cwd: string): string[] {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd, encoding: 'utf8' }).split('\0').filter(Boolean)
  return files.flatMap((file) => {
    if (/^\.env(\.|$)/.test(basename(file))) return [`${file}: files that hold keys must not be tracked`]
    const path = join(cwd, file)
    if (!existsSync(path)) return []
    return findKeys(readFileSync(path, 'latin1')).map((key) => `${file}: looks like a key (${key})`)
  })
}
