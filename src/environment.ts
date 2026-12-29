import { existsSync } from 'node:fs'

type Environment = Record<string, string | undefined>

/** Lets Node read .env, if there is one. A value that is already set wins. Nothing from the file is ever printed. */
export function loadDotEnv(): void {
  if (existsSync('.env')) process.loadEnvFile('.env')
}

export function openRouterKey(env: Environment): string {
  const key = env['OPENROUTER_API_KEY']?.trim()
  if (!key) throw new Error('OPENROUTER_API_KEY is not set. Put it in a file named .env, which Git ignores.')
  return key
}
