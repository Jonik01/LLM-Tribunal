import type { z } from 'zod'
import { seatIds, seatName, type SeatId } from './line-up.ts'
import { advocateShape, judgeShape, readJson, type AdvocateStatement, type JudgeStatement, type Point } from './statements.ts'
import type { TrialRecord } from './trial.ts'

export type Checked<T> = { ok: true; statement: T } | { ok: false; problems: string[] }

const maxClosingWords = 120
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' })
const endsWithAbbreviation = /\b(?:e\.g|i\.e|Dr|Mr|Mrs|Ms|St|vs)\.\s*$/

function countSentences(value: string): number {
  const parts = [...sentences.segment(value.trim())].map((part) => part.segment)
  return parts.filter((part, i) => i === parts.length - 1 || !endsWithAbbreviation.test(part)).length
}

function countWords(value: string): number {
  return value.trim().split(/\s+/).length
}

function unknownFacts(facts: string[], factIds: string[], where: string): string[] {
  return facts.filter((fact) => !factIds.includes(fact)).map((fact) => `${where} cites "${fact}", which is not an agreed fact.`)
}

function checkPoint(p: Point, where: string, factIds: string[]): string[] {
  return [
    ...unknownFacts(p.facts, factIds, where),
    ...p.guesses.flatMap((g, i) => [
      ...(g.facts.length === 0 ? [`${where}, guess ${i + 1} does not list the facts behind it.`] : []),
      ...unknownFacts(g.facts, factIds, `${where}, guess ${i + 1}`),
    ]),
  ]
}

function checkAnswer<T>(answer: string, shape: z.ZodType<T>, rules: (statement: T) => string[]): Checked<T> {
  const json = readJson(answer)
  if (!json.ok) return { ok: false, problems: [json.problem] }
  const shaped = shape.safeParse(json.value)
  if (!shaped.success) {
    return { ok: false, problems: shaped.error.issues.map((issue) => `${issue.path.join('.') || 'The answer'}: ${issue.message}`) }
  }
  const problems = rules(shaped.data)
  return problems.length > 0 ? { ok: false, problems } : { ok: true, statement: shaped.data }
}

export function checkAdvocate(answer: string, factIds: string[]): Checked<AdvocateStatement> {
  return checkAnswer(answer, advocateShape, (s) => [
    ...(countSentences(s.position) === 1 ? [] : ['The position must be one sentence.']),
    ...(s.points.length === 3 ? [] : [`There must be exactly three points, not ${s.points.length}.`]),
    ...s.points.flatMap((p, i) => [
      ...(p.facts.length === 0 ? [`Point ${i + 1} must cite at least one agreed fact.`] : []),
      ...checkPoint(p, `Point ${i + 1}`, factIds),
    ]),
    ...(countWords(s.closing) <= maxClosingWords
      ? []
      : [`The closing must have at most ${maxClosingWords} words, not ${countWords(s.closing)}.`]),
  ])
}

export function checkJudge(answer: string, factIds: string[]): Checked<JudgeStatement> {
  return checkAnswer(answer, judgeShape, (s) => [
    ...(s.reasons.length >= 2 ? [] : [`There must be at least two reasons, not ${s.reasons.length}.`]),
    ...s.reasons.flatMap((p, i) => [
      ...(p.facts.length + p.scenes.length === 0 ? [`Reason ${i + 1} must cite an agreed fact or a scene.`] : []),
      ...checkPoint(p, `Reason ${i + 1}`, factIds),
    ]),
  ])
}

/** A trial may only count as complete with all seven statements. */
export function checkFullPanel(record: Pick<TrialRecord, 'outcome' | 'arguments' | 'rulings'>): string[] {
  if (record.outcome !== 'complete') return []
  const statements: Partial<Record<SeatId, unknown>> = { ...record.arguments, ...record.rulings }
  return seatIds.filter((seat) => !statements[seat]).map((seat) => `The statement of ${seatName(seat)} is missing.`)
}
