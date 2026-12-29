import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { loadDotEnv, openRouterKey } from './environment.ts'
import { ModelCallError, type ModelReply, type TokenCounts } from './models/client.ts'
import { candidates, reasoningFor } from './models/free-models.ts'
import { OpenRouter } from './models/openrouter.ts'
import { within, untilAborted } from './time.ts'
import { loadCase, type TribunalCase } from './tribunal/case-files.ts'
import { checkAdvocate } from './tribunal/checks.ts'
import { advocatePrompt } from './tribunal/prompts.ts'
import { defaultSettings } from './tribunal/settings.ts'
import { readJson } from './tribunal/statements.ts'

export const mostCalls = 8
/** A trial has two rounds, so a call that takes longer than half of its time does not fit. */
const defaultCallMs = defaultSettings.deadlineMs / 2
const seat = 'jon-snow'

interface Try {
  model: string
  seconds?: number
  validJson: boolean
  accepted: boolean
  tokens?: TokenCounts
  cost?: number
  callsLeft?: number
  problems: string[]
  answer?: string
}

interface TryOptions {
  case: TribunalCase
  client: OpenRouter
  models: string[]
  /** Gets the whole results text after every model. */
  save: (text: string) => Promise<void>
  maxCallMs?: number
}

function showReasoning(model: string): string {
  const reasoning = reasoningFor(model)
  if (!reasoning) return 'not set'
  return 'effort' in reasoning ? `effort: ${reasoning.effort}` : 'switched off'
}

const show = (value: number | undefined) => (value === undefined ? 'unknown' : String(value))
const cell = (value: string) => value.replace(/\s+/g, ' ').replaceAll('|', '\\|')

/** A fence that is longer than any row of tildes in the answer, so that the answer cannot close it. */
function fenced(text: string): string {
  const longest = Math.max(3, ...[...text.matchAll(/~+/g)].map(([run]) => run.length))
  const fence = '~'.repeat(longest + 1)
  return `${fence}\n${text}\n${fence}`
}

function render(tries: Try[], startedAt: Date, callsMade: number, askingUsesCall: boolean, stopped?: string): string {
  const rows = tries.map((t) => [
    `\`${t.model}\``, showReasoning(t.model), t.seconds === undefined ? 'not called' : t.seconds.toFixed(1), t.validJson ? 'yes' : 'no', t.accepted ? 'yes' : 'no',
    show(t.tokens?.input), show(t.tokens?.output), show(t.tokens?.reasoning), show(t.cost), show(t.callsLeft), cell(t.problems.join(' ')) || 'none',
  ])
  const table = [
    ['Model', 'Reasoning setting', 'Seconds', 'Valid JSON', 'Accepted', 'Input tokens', 'Output tokens', 'Of which reasoning', 'Cost in dollars', 'Free calls left after', 'Problems'],
    Array<string>(11).fill('---'),
    ...rows,
  ].map((row) => `| ${row.join(' | ')} |`).join('\n')
  return `${[
    '# Test of free models',
    `Started: ${startedAt.toISOString()}. One call for each model, all with the same prompt: the advocate for Jon Snow, on the real case. At most ${defaultSettings.maxAnswerTokens} tokens for an answer, reasoning included.`,
    'This compares models. It is not a trial, and these answers are not evidence.',
    `Calls made: ${callsMade}. Asking for the count uses a call: ${askingUsesCall ? 'yes' : 'no'}.`,
    ...(stopped ? [`**Stopped: ${stopped}**`] : []),
    table,
    '## Answers',
    ...tries.flatMap((t) => [`### ${t.model}`, t.answer === undefined ? 'No answer.' : fenced(t.answer)]),
  ].join('\n\n')}\n`
}

/** Calls each model once, one after another, and gives the text of the results file. */
export async function tryModels(options: TryOptions): Promise<string> {
  const { case: c, client, models, save, maxCallMs = defaultCallMs } = options
  if (models.length > mostCalls) throw new Error(`At most ${mostCalls} models can be tried at once.`)
  const paid = models.filter((model) => !model.endsWith(':free'))
  if (paid.length > 0) throw new Error(`Not free, because the name does not end in ":free": ${paid.join(', ')}`)

  const quick = <T>(work: (signal: AbortSignal) => Promise<T>) => within(10_000, 'OpenRouter took too long.', (signal) => untilAborted(work(signal), signal))
  const askCallsLeft = async () => (await quick((signal) => client.freeCallsLeft(signal))).callsLeft
  const first = await askCallsLeft()
  const second = await askCallsLeft()
  const askingUsesCall = second < first
  if (second < models.length) throw new Error(`Only ${second} free calls are left today, and this needs ${models.length}.`)
  const allowed = await quick((signal) => client.offered(models, signal))
  const listed = await quick((signal) => client.publiclyListed(models, signal))

  const startedAt = new Date()
  const prompt = advocatePrompt(c, seat)
  const tries: Try[] = []
  let callsMade = 0
  let text = ''
  for (const model of models) {
    const result: Try = { model, validJson: false, accepted: false, problems: [] }
    tries.push(result)
    if (!allowed.includes(model)) {
      result.problems = [listed.includes(model) ? "Not called: this account's settings block it." : 'Not called: it is not offered for free at the moment.']
    } else {
      callsMade += 1
      const askedAt = performance.now()
      try {
        const reply: ModelReply = await within(maxCallMs, `It took too long: more than ${maxCallMs / 1000} seconds.`, (signal) =>
          untilAborted(client.call({ model, ...prompt, maxAnswerTokens: defaultSettings.maxAnswerTokens, signal }), signal))
        if (reply.tokens) result.tokens = reply.tokens
        if (reply.cost !== undefined) result.cost = reply.cost
        result.answer = reply.text
        result.validJson = readJson(reply.text).ok
        const checked = checkAdvocate(reply.text, c.factIds)
        result.accepted = checked.ok
        if (!checked.ok) result.problems = checked.problems
      } catch (error) {
        result.problems = [error instanceof Error ? error.message : String(error)]
        if (error instanceof ModelCallError) {
          if (error.details.tokens) result.tokens = error.details.tokens
          if (error.details.cost !== undefined) result.cost = error.details.cost
        }
      }
      result.seconds = (performance.now() - askedAt) / 1000
      if (!askingUsesCall) {
        const left = await askCallsLeft().catch(() => undefined)
        if (left !== undefined) result.callsLeft = left
      }
    }
    const stopped = result.cost !== undefined && result.cost !== 0 ? `${model} reported a cost of ${result.cost} dollars.` : undefined
    text = render(tries, startedAt, callsMade, askingUsesCall, stopped)
    await save(text)
    if (stopped) break
  }
  return text
}

interface CommandParts {
  print: (line: string) => void
  env: Record<string, string | undefined>
  openRouter?: (key: string) => OpenRouter
}

export async function runTryModels(args: string[], parts: CommandParts): Promise<number> {
  const { print, env, openRouter = (key) => new OpenRouter(key) } = parts
  try {
    const { values } = parseArgs({
      args,
      options: {
        case: { type: 'string', default: 'case' }, out: { type: 'string', default: join('runs', 'model-tests') },
        real: { type: 'boolean', default: false }, model: { type: 'string', multiple: true },
      },
    })
    const models = values.model ?? candidates.map((candidate) => candidate.model)
    print(`${values.real ? 'Trying' : 'This would try'} ${models.length} free models with one call each, ${models.length} calls in all, and at most ${defaultCallMs / 1000} seconds for each:`)
    for (const model of models) print(`- ${model}`)
    if (!values.real) {
      print('Nothing was sent. Add --real to do it.')
      return 0
    }

    const client = openRouter(openRouterKey(env))
    const file = join(values.out, `${new Date().toISOString().replace(/[:.]/g, '-')}.md`)
    await tryModels({
      case: await loadCase(values.case), client, models,
      save: async (text) => {
        await mkdir(values.out, { recursive: true })
        await writeFile(file, text)
      },
    })
    print(`The results are in ${file}`)
    return 0
  } catch (error) {
    print(`The models could not be tried. ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.includes('--real')) loadDotEnv()
  process.exitCode = await runTryModels(args, { print: console.log, env: process.env })
}
