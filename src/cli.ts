import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import type { ModelClient } from './models/client.ts'
import { StandIn } from './models/stand-in.ts'
import { loadCase } from './tribunal/case-files.ts'
import { trialFiles } from './tribunal/files.ts'
import { sameModel, seatName } from './tribunal/line-up.ts'
import { runTrial } from './tribunal/trial.ts'

/** Runs one trial and writes its two files. Gives 0 when complete, 1 when incomplete, 2 when it did not start or could not be run. */
export async function runCli(args: string[], client: ModelClient, print: (line: string) => void): Promise<number> {
  try {
    const { values } = parseArgs({
      args, options: { case: { type: 'string', default: 'case' }, out: { type: 'string', default: join('runs', 'stand-in') } },
    })
    const result = await runTrial({ case: await loadCase(values.case), lineUp: sameModel('stand-in/model:free'), client })
    if (result.outcome === 'not started') {
      print(`The trial did not start. ${result.reason}`)
      return 2
    }

    const { record, protocol, budget } = trialFiles(result)
    const folder = join(values.out, record.startedAt.toISOString().replace(/[:.]/g, '-'))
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
  process.exitCode = await runCli(process.argv.slice(2), new StandIn(), console.log)
}
