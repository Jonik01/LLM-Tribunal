import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { loadDotEnv, openRouterKey } from './environment.ts'
import type { ModelClient } from './models/client.ts'
import { OpenRouter } from './models/openrouter.ts'
import { StandIn } from './models/stand-in.ts'
import { loadCase } from './tribunal/case-files.ts'
import { trialFiles } from './tribunal/files.ts'
import { sameModel, seatName } from './tribunal/line-up.ts'
import { defaultSettings } from './tribunal/settings.ts'
import { runTrial } from './tribunal/trial.ts'

interface CliParts {
  print: (line: string) => void
  env?: Record<string, string | undefined>
  standIn?: () => ModelClient
  openRouter?: (key: string) => ModelClient
}

const standInModel = 'stand-in/model:free'

export function defaultFolder(real: boolean): string {
  return join('runs', real ? 'real' : 'stand-in')
}

/** Runs one trial and writes its two files. Gives 0 when complete, 1 when incomplete, 2 when it did not start or could not be run. */
export async function runCli(args: string[], parts: CliParts): Promise<number> {
  const { print, env = {}, standIn = () => new StandIn(), openRouter = (key) => new OpenRouter(key) } = parts
  try {
    const { values } = parseArgs({
      args,
      options: {
        case: { type: 'string', default: 'case' }, out: { type: 'string' },
        real: { type: 'boolean', default: false }, model: { type: 'string' },
      },
    })
    if (values.real && !values.model) throw new Error('A real trial needs --model and the name of a free model.')
    if (!values.real && values.model) throw new Error('--model is only for a real trial. Add --real to run one.')

    const tribunalCase = await loadCase(values.case)
    const client = values.real ? openRouter(openRouterKey(env)) : standIn()
    if (values.real) print(`A real trial with ${values.model}. It uses up to ${defaultSettings.maxCallsPerTrial} free calls and takes up to ${defaultSettings.deadlineMs / 1000} seconds.`)
    const result = await runTrial({ case: tribunalCase, lineUp: sameModel(values.model ?? standInModel), client })
    if (result.outcome === 'not started') {
      print(`The trial did not start. ${result.reason}`)
      return 2
    }

    const { record, protocol, budget } = trialFiles(result)
    const folder = join(values.out ?? defaultFolder(values.real), record.startedAt.toISOString().replace(/[:.]/g, '-'))
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'protocol.md'), protocol)
    await writeFile(join(folder, 'budget.csv'), budget)

    for (const call of record.calls) print(`${seatName(call.seat)}, attempt ${call.attempt}: ${call.result}`)
    for (const { seat, reason } of record.failures) print(`Problem. ${seat ? `${seatName(seat)}: ` : ''}${reason}`)
    print(`The trial is ${record.outcome}. Both files are in ${folder}`)
    return record.outcome === 'complete' ? 0 : 1
  } catch (error) {
    print(`The trial could not be run. ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.includes('--real')) loadDotEnv()
  process.exitCode = await runCli(args, { print: console.log, env: process.env })
}
