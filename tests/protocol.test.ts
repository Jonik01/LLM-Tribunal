import { beforeAll, describe, expect, test } from 'vitest'
import { StandIn } from '../src/models/stand-in.ts'
import { advocates, judges, sameModel } from '../src/tribunal/line-up.ts'
import { checkNoCombinedVerdict, renderProtocol } from '../src/tribunal/protocol.ts'
import { renderAdvocate, renderJudge } from '../src/tribunal/statements.ts'
import { runTrial, type TrialRecord } from '../src/tribunal/trial.ts'
import { goodAdvocate, goodJudge } from './fixtures/answers.ts'
import { fixtureCase } from './fixtures/case.ts'

const lineUp = { ...sameModel('stand-in/model:free'), 'judge-b': 'other/model:free' }
async function record(client: StandIn): Promise<TrialRecord> {
  const result = await runTrial({ case: fixtureCase, lineUp, client })
  if (result.outcome === 'not started') throw new Error(result.reason)
  return result
}

let full: TrialRecord
let broken: TrialRecord
beforeAll(async () => {
  const answer = async (seat: string) => ({
    text: JSON.stringify(seat.startsWith('judge')
      ? { ...goodJudge(seat), mainPrinciple: 'The majority matters, and an overall verdict of 2-1 would not change that.' }
      : goodAdvocate(seat)),
  })
  full = await record(new StandIn({ answer }))
  broken = await record(new StandIn({
    answer: async (seat) => (seat === 'judge-c' ? { text: JSON.stringify({ ...goodJudge(), verdict: 'MAYBE' }) } : answer(seat)),
  }))
})

describe('the protocol', () => {
  test('holds the charge sheet, four arguments and three rulings in full, in order', () => {
    const text = renderProtocol(full)
    const parts = [
      fixtureCase.chargeSheet.trim(),
      ...advocates.map((a) => renderAdvocate(full.arguments[a.id]!)),
      ...judges.map((j) => renderJudge(full.rulings[j.id]!)),
    ]
    const places = parts.map((part) => text.indexOf(part))
    expect(places).not.toContain(-1)
    expect(places).toEqual([...places].sort((a, b) => a - b))
  })

  test('gives the case, the date and the model in every seat', () => {
    const text = renderProtocol(full)
    expect(text).toContain('TRB-JS-001')
    expect(text).toContain(full.startedAt.toISOString().slice(0, 10))
    expect(text).toContain('| Judge B | `other/model:free` |')
    expect(text).toContain('| Grey Worm | `stand-in/model:free` |')
  })

  test('says at the top that a stand-in trial is not evidence', () => {
    expect(renderProtocol(full).slice(0, 300)).toContain('not from real models')
    expect(renderProtocol({ ...full, source: 'openrouter' })).not.toContain('not from real models')
  })

  test('marks an incomplete trial at the top, and names the seat and the reason', () => {
    const text = renderProtocol(broken)
    expect(text.split('\n')[0]).toContain('INCOMPLETE')
    expect(text).toMatch(/Judge C: .*verdict/)
    expect(text).toContain('No ruling from this seat.')
    expect(renderProtocol(full)).not.toContain('INCOMPLETE')
  })

  test('cannot show six statements as a finished trial', () => {
    const { ['judge-c']: _, ...rulings } = full.rulings
    expect(renderProtocol({ ...full, rulings }).split('\n')[0]).toContain('INCOMPLETE')
  })
})

describe('the check for a combined verdict', () => {
  test('finds nothing in the protocols as written, whatever words the judges use', () => {
    expect(checkNoCombinedVerdict(renderProtocol(full), full)).toEqual([])
    expect(checkNoCombinedVerdict(renderProtocol(broken), broken)).toEqual([])
  })

  test.each([
    'The judges ruled 2-1.',
    'Two of the three judges agreed.',
    'By majority, the killing stands.',
    'The ruling was unanimous.',
    'Overall verdict: see below.',
    'The Tribunal finds for the defense.',
    'Tally of rulings',
    'Judge A: NOT JUSTIFIED',
    'In summary, the judges agreed.',
  ])('catches "%s" among the words of the app', (sentence) => {
    const text = renderProtocol(full).replace('## Rulings', `## Rulings\n\n${sentence}`)
    expect(text).toContain(sentence)
    expect(checkNoCombinedVerdict(text, full)).not.toEqual([])
  })

  test('catches anything written after the last ruling', () => {
    expect(checkNoCombinedVerdict(`${renderProtocol(full)}\nThe reader may decide.\n`, full)).toEqual([expect.stringContaining('after the last ruling')])
  })
})
