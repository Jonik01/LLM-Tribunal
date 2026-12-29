import { checkFullPanel } from './checks.ts'
import { advocates, judges, seatIds, seatName } from './line-up.ts'
import { renderAdvocate, renderJudge } from './statements.ts'
import type { TrialRecord } from './trial.ts'

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
const argumentTexts = (record: TrialRecord) => advocates.map(({ id }) => record.arguments[id]).map((s) => (s ? renderAdvocate(s) : undefined))
const rulingTexts = (record: TrialRecord) => judges.map(({ id }) => record.rulings[id]).map((s) => (s ? renderJudge(s) : undefined))

function reasons(record: TrialRecord): string[] {
  const failures = record.failures.map(({ seat, reason }) => `${seat ? seatName(seat) : 'The trial'}: ${oneLine(reason)}`)
  return failures.length > 0 ? failures : checkFullPanel({ ...record, outcome: 'complete' })
}

const noRuling = 'No ruling from this seat.'

/** The three rulings come last, with equal weight and nothing after them. */
export function renderProtocol(record: TrialRecord): string {
  const complete = record.outcome === 'complete' && checkFullPanel(record).length === 0
  const args = argumentTexts(record)
  const rulings = rulingTexts(record)
  const blocks = [
    complete ? '# Protocol of the Tribunal' : '# INCOMPLETE: protocol of the Tribunal',
    ...(record.source === 'stand-in'
      ? ['**This is a test run. Its text comes from a stand-in and not from real models. It is not evidence of anything.**']
      : []),
    ...(complete ? [] : ['This trial was not finished:', reasons(record).map((reason) => `- ${reason}`).join('\n')]),
    'Case TRB-JS-001: was Jon Snow justified in killing Daenerys Targaryen?',
    `Started: ${record.startedAt.toISOString()}`,
    ['| Seat | Model |', '| --- | --- |', ...seatIds.map((seat) => `| ${seatName(seat)} | \`${record.lineUp[seat]}\` |`)].join('\n'),
    '## Charge sheet',
    record.chargeSheet.trim(),
    '## Arguments',
    ...advocates.flatMap(({ name, side }, i) => [`### ${name}, for the ${side}`, args[i] ?? 'No argument from this seat.']),
    '## Rulings',
    'Each judge ruled alone, without seeing the other rulings.',
    ...judges.flatMap(({ name }, i) => [`### ${name}`, rulings[i] ?? noRuling]),
  ]
  return `${blocks.join('\n\n')}\n`
}

const combining: [RegExp, string][] = [
  [/JUSTIFIED/, 'repeats a verdict outside its ruling'],
  [/\b[0-3]\s*(?:-|–|:|to)\s*[0-3]\b(?!\d)/, 'gives a count of verdicts'],
  [/\b(?:one|two|three|[1-3]) (?:out )?of (?:the )?(?:three|3)\b/i, 'gives a count of verdicts'],
  [/majority|unanim|tally|split decision/i, 'counts the verdicts'],
  [/\b(?:overall|final|combined|joint) (?:verdict|ruling|answer|decision)/i, 'gives one overall verdict'],
  [/\b(?:tribunal|panel|court) (?:finds|rules|ruled|decides|decided|holds)/i, 'speaks for the whole panel'],
  [/in summary|in conclusion|summary of/i, 'sums up the rulings'],
]

/** Looks at the app's own words in the protocol. What the case and the agents wrote is taken out first. */
export function checkNoCombinedVerdict(protocol: string, record: TrialRecord): string[] {
  const rulings = rulingTexts(record)
  const written = [record.chargeSheet.trim(), ...argumentTexts(record), ...rulings, ...reasons(record), record.startedAt.toISOString()]
    .filter((text) => text !== undefined)
    .sort((a, b) => b.length - a.length)
  let own = protocol
  for (const text of written) own = own.replace(text, () => '\n')

  const problems = combining.filter(([pattern]) => pattern.test(own)).map(([, what]) => `The protocol ${what}.`)
  if (!protocol.trimEnd().endsWith(rulings.at(-1) ?? noRuling)) problems.push('The protocol has something after the last ruling.')
  return problems
}
