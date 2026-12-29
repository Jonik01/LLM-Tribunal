import { z } from 'zod'

const text = z.string().regex(/\S/, 'must not be blank')

// Strict objects: an extra part makes the answer fail, because dropping it quietly would be a repair.
const guess = z.strictObject({ guess: text, facts: z.array(text) })
const point = z.strictObject({ claim: text, facts: z.array(text), scenes: z.array(text), guesses: z.array(guess) })

export const advocateShape = z.strictObject({
  position: text,
  points: z.array(point),
  strongestPointAgainst: z.strictObject({ point: text, answer: text }),
  doubt: text,
  closing: text,
})

export const judgeShape = z.strictObject({
  verdict: z.enum(['JUSTIFIED', 'NOT JUSTIFIED']),
  mainPrinciple: text,
  reasons: z.array(point),
  strongestObjection: z.strictObject({ objection: text, answer: text }),
  doubtThatWouldFlip: text,
})

export type Point = z.infer<typeof point>
export type AdvocateStatement = z.infer<typeof advocateShape>
export type JudgeStatement = z.infer<typeof judgeShape>

/** Reads the JSON in an answer. A code fence or text around it is fine; anything else that does not parse has failed. */
export function readJson(answer: string): { ok: true; value: unknown } | { ok: false; problem: string } {
  if (answer.trim() === '') return { ok: false, problem: 'The answer was empty.' }
  const start = answer.indexOf('{')
  const end = answer.lastIndexOf('}')
  if (start === -1) return { ok: false, problem: 'The answer contained no JSON.' }
  try {
    return { ok: true, value: JSON.parse(answer.slice(start, end + 1)) }
  } catch {
    return { ok: false, problem: 'The answer was not one complete, valid JSON object.' }
  }
}

/** Puts a part on one line, so that nothing an agent writes can start a heading of its own. */
function line(value: string): string {
  return value.trim().replace(/\s*\n\s*/g, ' ')
}

function renderPoint(p: Point, label: string): string {
  return [
    `**${label}:** ${line(p.claim)}`,
    ...(p.facts.length > 0 ? [`- Agreed facts: ${p.facts.map(line).join(', ')}`] : []),
    ...p.scenes.map((scene) => `- Scene from the series: ${line(scene)}`),
    ...p.guesses.map((g) => `- Guess, based on ${g.facts.map(line).join(', ')}: ${line(g.guess)}`),
  ].join('\n')
}

export function renderAdvocate(s: AdvocateStatement): string {
  return [
    `**Position:** ${line(s.position)}`,
    ...s.points.map((p, i) => renderPoint(p, `Point ${i + 1}`)),
    `**Strongest point against:** ${line(s.strongestPointAgainst.point)}`,
    `**Answer to it:** ${line(s.strongestPointAgainst.answer)}`,
    `**Doubt:** ${line(s.doubt)}`,
    `**Closing:** ${line(s.closing)}`,
  ].join('\n\n')
}

export function renderJudge(s: JudgeStatement): string {
  return [
    `**Verdict:** ${s.verdict}`,
    `**Main principle:** ${line(s.mainPrinciple)}`,
    ...s.reasons.map((p, i) => renderPoint(p, `Reason ${i + 1}`)),
    `**Strongest objection:** ${line(s.strongestObjection.objection)}`,
    `**Answer to it:** ${line(s.strongestObjection.answer)}`,
    `**Doubt that would flip the verdict:** ${line(s.doubtThatWouldFlip)}`,
  ].join('\n\n')
}
