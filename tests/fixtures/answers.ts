// FIXTURE. Made-up answers for tests, matching the made-up case.
import type { AdvocateStatement, JudgeStatement } from '../../src/tribunal/statements.ts'

export function goodAdvocate(marker = 'plain'): AdvocateStatement {
  const point = (n: number) => ({ claim: `Claim ${n} by ${marker}.`, facts: ['F1'], scenes: [], guesses: [] })
  return {
    position: `The kettle was right, says ${marker}.`,
    points: [
      point(1),
      { ...point(2), scenes: [`Scene seen by ${marker}`] },
      { ...point(3), guesses: [{ guess: `Guess made by ${marker}.`, facts: ['F2', 'F3'] }] },
    ],
    strongestPointAgainst: { point: `Counterpoint for ${marker}.`, answer: `Reply from ${marker}.` },
    doubt: `Doubt of ${marker}.`,
    closing: `Closing of ${marker}.`,
  }
}

export function goodJudge(marker = 'plain', verdict: JudgeStatement['verdict'] = 'JUSTIFIED'): JudgeStatement {
  return {
    verdict,
    mainPrinciple: `Principle of ${marker}.`,
    reasons: [
      { claim: `First reason of ${marker}.`, facts: ['F1'], scenes: [], guesses: [] },
      { claim: `Second reason of ${marker}.`, facts: [], scenes: [`Scene recalled by ${marker}`], guesses: [] },
    ],
    strongestObjection: { objection: `Objection to ${marker}.`, answer: `Answer of ${marker}.` },
    doubtThatWouldFlip: `Flip doubt of ${marker}.`,
  }
}
