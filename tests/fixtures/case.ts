// FIXTURE. Made-up text for tests. It is not the case and never stands in for it.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { caseFiles, fingerprint, type TribunalCase } from '../../src/tribunal/case-files.ts'
import { seatIds, type SeatId } from '../../src/tribunal/line-up.ts'

const profiles = Object.fromEntries(
  seatIds.map((seat) => [seat, `Fixture profile of ${seat}. This one must stay calm.\n`]),
) as Record<SeatId, string>

export const fixtureCase: TribunalCase = {
  chargeSheet: 'Fixture charge sheet.\n\nF1. The kettle was on.\nF2. The kitchen was empty.\nF3. The toast burned.\n\nQ1. Was there time?\n',
  evidenceRules: 'Fixture evidence rules. Rumors are not allowed.\n',
  advocateFormat: 'Fixture advocate format. Give three points.\n',
  judgeFormat: 'Fixture judge format. Give a verdict and reasons.\n',
  profiles,
  factIds: ['F1', 'F2', 'F3'],
}

/** Writes the fixture to a folder, laid out like the real case folder. */
export function writeFixtureCase(dir: string, changes: Record<string, string> = {}): void {
  const texts: Record<string, string> = {
    'charge-sheet.md': fixtureCase.chargeSheet,
    'evidence-rules.md': fixtureCase.evidenceRules,
    'advocate-format.md': fixtureCase.advocateFormat,
    'judge-format.md': fixtureCase.judgeFormat,
    ...changes,
  }
  for (const seat of seatIds) texts[caseFiles.profiles[seat]] ??= profiles[seat]
  for (const [file, text] of Object.entries(texts)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  const prints = Object.fromEntries(Object.entries(texts).map(([file, text]) => [file, fingerprint(text)]))
  writeFileSync(join(dir, 'fingerprints.json'), JSON.stringify(prints, null, 2))
}
