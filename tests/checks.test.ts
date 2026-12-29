import { describe, expect, test } from 'vitest'
import { checkAdvocate, checkJudge } from '../src/tribunal/checks.ts'
import type { AdvocateStatement, JudgeStatement } from '../src/tribunal/statements.ts'
import { goodAdvocate, goodJudge } from './fixtures/answers.ts'

const factIds = ['F1', 'F2', 'F3']
const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')

function without(value: object, key: string): object {
  return Object.fromEntries(Object.entries(value).filter(([name]) => name !== key))
}
function advocateProblems(answer: object): string {
  const checked = checkAdvocate(JSON.stringify(answer), factIds)
  return checked.ok ? '' : checked.problems.join('\n')
}
function judgeProblems(answer: object): string {
  const checked = checkJudge(JSON.stringify(answer), factIds)
  return checked.ok ? '' : checked.problems.join('\n')
}
function withPoint(change: Partial<AdvocateStatement['points'][number]>): AdvocateStatement {
  const good = goodAdvocate()
  return { ...good, points: [{ ...good.points[0]!, ...change }, ...good.points.slice(1)] }
}
function withReason(change: Partial<JudgeStatement['reasons'][number]>): JudgeStatement {
  const good = goodJudge()
  return { ...good, reasons: [{ ...good.reasons[0]!, ...change }, ...good.reasons.slice(1)] }
}

describe('an advocate statement', () => {
  test('passes when it is complete, unchanged', () => {
    expect(checkAdvocate(JSON.stringify(goodAdvocate()), factIds)).toEqual({ ok: true, statement: goodAdvocate() })
  })

  test.each(['position', 'points', 'strongestPointAgainst', 'doubt', 'closing'])('fails without its %s', (part) => {
    expect(advocateProblems(without(goodAdvocate(), part))).toContain(part)
  })

  test('fails when a part is blank', () => {
    expect(advocateProblems({ ...goodAdvocate(), doubt: '  ' })).toContain('doubt')
  })

  test('fails when it has an extra part, instead of dropping it', () => {
    expect(advocateProblems({ ...goodAdvocate(), verdict: 'JUSTIFIED' })).toContain('verdict')
  })

  test.each([2, 4])('fails with %i points', (count) => {
    const point = goodAdvocate().points[0]!
    expect(advocateProblems({ ...goodAdvocate(), points: Array(count).fill(point) })).toContain('three points')
  })

  test('fails when the position is two sentences', () => {
    expect(advocateProblems({ ...goodAdvocate(), position: 'It was right. It had to be done.' })).toContain('one sentence')
  })

  test('does not take an abbreviation for the end of a sentence', () => {
    expect(advocateProblems({ ...goodAdvocate(), position: 'It ended the danger, i.e. the fire.' })).toBe('')
  })

  test('allows a closing of 120 words and not 121', () => {
    expect(advocateProblems({ ...goodAdvocate(), closing: words(120) })).toBe('')
    expect(advocateProblems({ ...goodAdvocate(), closing: words(121) })).toContain('120 words')
  })

  test('fails when a point cites no agreed fact', () => {
    expect(advocateProblems(withPoint({ facts: [], scenes: ['A scene'] }))).toContain('agreed fact')
  })

  test('fails when a point cites a fact that does not exist', () => {
    expect(advocateProblems(withPoint({ facts: ['F1', 'F9'] }))).toContain('F9')
  })

  test('fails when a guess lists no facts behind it', () => {
    expect(advocateProblems(withPoint({ guesses: [{ guess: 'Perhaps.', facts: [] }] }))).toContain('guess')
  })

  test('fails when a guess rests on a fact that does not exist', () => {
    expect(advocateProblems(withPoint({ guesses: [{ guess: 'Perhaps.', facts: ['F9'] }] }))).toContain('F9')
  })

  test('reports everything that is wrong at once', () => {
    const problems = advocateProblems({ ...withPoint({ facts: ['F9'] }), closing: words(121) })
    expect(problems).toContain('F9')
    expect(problems).toContain('120 words')
  })

  test('fails on an empty answer and on a refusal', () => {
    expect(checkAdvocate('', factIds).ok).toBe(false)
    expect(checkAdvocate('I will not argue this.', factIds).ok).toBe(false)
  })
})

describe('a ruling', () => {
  test.each(['JUSTIFIED', 'NOT JUSTIFIED'] as const)('passes with the verdict %s', (verdict) => {
    expect(checkJudge(JSON.stringify(goodJudge('x', verdict)), factIds)).toEqual({ ok: true, statement: goodJudge('x', verdict) })
  })

  test.each(['PARTLY JUSTIFIED', 'justified', 'UNJUSTIFIED', 'JUSTIFIED.', ''])('fails with the verdict "%s"', (verdict) => {
    expect(judgeProblems({ ...goodJudge(), verdict })).toContain('verdict')
  })

  test.each(['verdict', 'mainPrinciple', 'reasons', 'strongestObjection', 'doubtThatWouldFlip'])('fails without its %s', (part) => {
    expect(judgeProblems(without(goodJudge(), part))).toContain(part)
  })

  test('fails with one reason', () => {
    expect(judgeProblems({ ...goodJudge(), reasons: goodJudge().reasons.slice(0, 1) })).toContain('two reasons')
  })

  test('a reason may rest on a scene alone, but not on nothing', () => {
    expect(judgeProblems(withReason({ facts: [], scenes: ['A scene'] }))).toBe('')
    expect(judgeProblems(withReason({ facts: [], scenes: [] }))).toContain('agreed fact or a scene')
  })

  test('fails when a reason cites a fact that does not exist', () => {
    expect(judgeProblems(withReason({ facts: ['F9'] }))).toContain('F9')
  })
})
