import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { seatIds, type SeatId } from './line-up.ts'

export interface TribunalCase {
  chargeSheet: string
  evidenceRules: string
  advocateFormat: string
  judgeFormat: string
  profiles: Record<SeatId, string>
  /** The numbers of the agreed facts, such as F1. */
  factIds: string[]
}

export const caseFiles = {
  chargeSheet: 'charge-sheet.md',
  evidenceRules: 'evidence-rules.md',
  advocateFormat: 'advocate-format.md',
  judgeFormat: 'judge-format.md',
  profiles: {
    'jon-snow': 'advocates/jon-snow.md',
    'tyrion-lannister': 'advocates/tyrion-lannister.md',
    'daenerys-targaryen': 'advocates/daenerys-targaryen.md',
    'grey-worm': 'advocates/grey-worm.md',
    'judge-a': 'judges/judge-a.md',
    'judge-b': 'judges/judge-b.md',
    'judge-c': 'judges/judge-c.md',
  } satisfies Record<SeatId, string>,
}

const { profiles: profileFiles, ...sharedFiles } = caseFiles
const allFiles = [...Object.values(sharedFiles), ...Object.values(profileFiles)]

export function fingerprint(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** Compares every case file with its stored fingerprint. */
export async function checkCaseFiles(dir: string): Promise<string[]> {
  const stored = JSON.parse(await readFile(join(dir, 'fingerprints.json'), 'utf8')) as Record<string, string>
  const problems = await Promise.all(
    allFiles.map(async (file) => {
      if (!stored[file]) return `${file}: has no stored fingerprint`
      const text = await readFile(join(dir, file), 'utf8').catch(() => undefined)
      if (text === undefined) return `${file}: cannot be read`
      return fingerprint(text) === stored[file] ? undefined : `${file}: differs from its stored fingerprint`
    }),
  )
  return problems.filter((problem) => problem !== undefined)
}

export async function loadCase(dir: string): Promise<TribunalCase> {
  const problems = await checkCaseFiles(dir)
  if (problems.length > 0) throw new Error(`The case files are not as stored. ${problems.join('. ')}`)

  const read = (file: string) => readFile(join(dir, file), 'utf8')
  const chargeSheet = await read(caseFiles.chargeSheet)
  const factIds = [...chargeSheet.matchAll(/^(F\d+)\. /gm)].map((match) => match[1]!)
  if (factIds.length === 0) throw new Error('The charge sheet has no numbered facts, such as "F1. "')

  const profiles = await Promise.all(seatIds.map(async (seat) => [seat, await read(caseFiles.profiles[seat])]))
  return {
    chargeSheet,
    evidenceRules: await read(caseFiles.evidenceRules),
    advocateFormat: await read(caseFiles.advocateFormat),
    judgeFormat: await read(caseFiles.judgeFormat),
    profiles: Object.fromEntries(profiles) as Record<SeatId, string>,
    factIds,
  }
}
