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

/** Where the object that opens at this brace closes, or -1. Braces inside a JSON text value do not count. */
function closingBrace(text: string, open: number): number {
  let depth = 0
  let quoted = false
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '\\') i += 1
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{') depth += 1
    else if (c === '}' && --depth === 0) return i
  }
  return -1
}

/**
 * Reads the JSON object in an answer. A code fence, or text around it that has braces of its own, is fine.
 * There must be exactly one object, and it is taken as it stands: nothing is added, removed or repaired.
 */
export function readJson(answer: string): { ok: true; value: unknown } | { ok: false; problem: string } {
  if (answer.trim() === '') return { ok: false, problem: 'The answer was empty.' }
  if (!answer.includes('{')) return { ok: false, problem: 'The answer contained no JSON.' }
  const broken = { ok: false, problem: 'The answer was not one complete, valid JSON object.' } as const

  const found: unknown[] = []
  for (let open = answer.indexOf('{'); open !== -1; ) {
    const close = closingBrace(answer, open)
    // Something that never closes was cut off. An object inside it is only a part of the answer.
    if (close === -1) return broken
    try {
      found.push(JSON.parse(answer.slice(open, close + 1)))
    } catch {
      // Braces in prose. Skipped as a whole.
    }
    open = answer.indexOf('{', close + 1)
  }
  if (found.length > 1) return { ok: false, problem: 'The answer contained more than one JSON object.' }
  return found.length === 1 ? { ok: true, value: found[0] } : broken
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
