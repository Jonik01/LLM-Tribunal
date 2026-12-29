import type { TribunalCase } from './case-files.ts'
import { advocates, type AdvocateId, type JudgeId, type SeatId } from './line-up.ts'
import { argumentHeadings, fixed, seatLine, type FourArguments, type Prompt } from './prompts.ts'

interface Piece {
  name: string
  text: string
}

/** Takes the allowed pieces out of a text. Reports a piece that is missing, and anything that is left over. */
function compare(where: string, text: string, pieces: Piece[]): string[] {
  const problems: string[] = []
  let rest = text
  // Longest first, so that a short piece is never cut out of the middle of a longer one.
  const inOrder = pieces.map((p) => ({ ...p, text: p.text.trim() })).filter((p) => p.text).sort((a, b) => b.text.length - a.text.length)
  for (const piece of inOrder) {
    const at = rest.indexOf(piece.text)
    if (at === -1) problems.push(`The ${where} lacks ${piece.name}, or has it changed.`)
    else rest = `${rest.slice(0, at)}\0${rest.slice(at + piece.text.length)}`
  }
  const extra = rest.replace(/[\0\s]/g, '').length
  if (extra > 0) problems.push(`The ${where} contains ${extra} characters that this seat may not see.`)
  return problems
}

const wording = (...texts: string[]): Piece[] => texts.map((text) => ({ name: 'some of the fixed wording', text }))

/**
 * Checks a request just before it is sent. It does not trust the code that built the prompt: it works out from the
 * case and the accepted arguments what this seat may see, and allows nothing else.
 */
export function checkRequest(
  prompt: Prompt,
  c: TribunalCase,
  seat: SeatId,
  args: FourArguments | undefined,
  own?: { answer: string; problems: string[] },
): string[] {
  const isAdvocate = advocates.some((a) => a.id === (seat as AdvocateId))
  const instructions: Piece[] = [
    ...wording(seatLine(seat), fixed.rulesHeading, fixed.profileHeading, fixed.profileNote, fixed.formatHeading, fixed.killingRule, fixed.alternativesRule, fixed.jsonRules),
    { name: 'the evidence rules', text: c.evidenceRules },
    { name: "the seat's own profile", text: c.profiles[seat] },
    ...(isAdvocate
      ? [...wording(fixed.advocateRole, fixed.advocateDuty, fixed.advocateJson), { name: 'the advocate format', text: c.advocateFormat }]
      : [
          ...wording(fixed.judgeRole, fixed.judgeDuty, fixed.judgeJson, fixed.judgeLimits[seat as JudgeId]),
          { name: 'the judge format', text: c.judgeFormat },
        ]),
  ]
  const material: Piece[] = [...wording(fixed.chargeHeading), { name: 'the charge sheet', text: c.chargeSheet }]
  if (!isAdvocate) {
    if (!args) return ['A judge cannot be asked before all four arguments are in.']
    material.push(
      ...wording(fixed.argumentsHeading, fixed.argumentsNote),
      // Heading and argument together, so that no argument can stand under another advocate's name.
      ...advocates.map((a, i) => ({ name: `the argument of ${a.name}`, text: `${argumentHeadings[i]}\n\n${args[i]!.trim()}` })),
    )
  }
  if (own) {
    material.push(
      ...wording(fixed.correctionHeading, fixed.correctionNote, fixed.previousHeading, ...own.problems.map((p) => `- ${p}`)),
      { name: "the seat's own first answer", text: own.answer },
    )
  }
  return [...compare('instructions', prompt.instructions, instructions), ...compare('material', prompt.material, material)]
}
