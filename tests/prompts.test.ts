import { describe, expect, test } from 'vitest'
import { advocatePrompt, fixed, judgeMaterial, judgePrompt, withCorrection, type FourArguments } from '../src/tribunal/prompts.ts'
import { checkRequest } from '../src/tribunal/separation.ts'
import { advocates, judges, type SeatId } from '../src/tribunal/line-up.ts'
import { readJson, renderAdvocate, renderJudge } from '../src/tribunal/statements.ts'
import { goodAdvocate, goodJudge } from './fixtures/answers.ts'
import { fixtureCase as c } from './fixtures/case.ts'

const args = advocates.map((a) => renderAdvocate(goodAdvocate(a.name))) as unknown as FourArguments
const otherRuling = renderJudge(goodJudge('Judge A'))

describe('what an advocate is told', () => {
  test.each(advocates.map((a) => a.id))('%s gets the rules, its own profile, the format and the charge sheet', (seat) => {
    const prompt = advocatePrompt(c, seat)
    expect(prompt.instructions).toContain(c.evidenceRules.trim())
    expect(prompt.instructions).toContain(c.profiles[seat].trim())
    expect(prompt.instructions).toContain(c.advocateFormat.trim())
    expect(prompt.instructions).toContain('describes the speaker and is not evidence')
    expect(prompt.material).toContain(c.chargeSheet.trim())
    for (const other of advocates) {
      if (other.id !== seat) expect(prompt.instructions).not.toContain(c.profiles[other.id].trim())
    }
  })

  test('all four get the same material', () => {
    expect(new Set(advocates.map((a) => advocatePrompt(c, a.id).material)).size).toBe(1)
  })
})

describe('what a judge is told', () => {
  test.each(judges.map((j) => j.id))('%s gets the rules, its own profile, the format, the charge sheet and four arguments', (seat) => {
    const prompt = judgePrompt(c, seat, args)
    expect(prompt.instructions).toContain(c.evidenceRules.trim())
    expect(prompt.instructions).toContain(c.profiles[seat].trim())
    expect(prompt.instructions).toContain(c.judgeFormat.trim())
    expect(prompt.material).toContain(c.chargeSheet.trim())
    for (const argument of args) expect(prompt.material).toContain(argument)
  })

  test('each judge is reminded of the limit in its own profile', () => {
    expect(judgePrompt(c, 'judge-a', args).instructions).toContain('goes beyond the books')
    expect(judgePrompt(c, 'judge-b', args).instructions).toContain('likelihoods in words')
    expect(judgePrompt(c, 'judge-c', args).instructions).toContain('banality of evil')
  })

  test('the arguments are in the order of the case pack', () => {
    const material = judgeMaterial(c.chargeSheet, args)
    const places = args.map((argument) => material.indexOf(argument))
    expect(places).toEqual([...places].sort((a, b) => a - b))
  })
})

describe('rules that the first real trial showed are needed', () => {
  const toAdvocates = advocates.map((a) => advocatePrompt(c, a.id).instructions)
  const toJudges = judges.map((j) => judgePrompt(c, j.id, args).instructions)

  test('advocates are told to make every admission in their profile', () => {
    for (const text of toAdvocates) expect(text).toMatch(/every admission listed under "Must admit"/)
    for (const text of toJudges) expect(text).not.toContain('Must admit')
  })

  test('judges are told to deal with all five of their questions', () => {
    for (const text of toJudges) {
      expect(text).toMatch(/each of the five questions in your profile/)
      expect(text).toMatch(/more than two reasons/)
    }
    for (const text of toAdvocates) expect(text).not.toContain('five questions')
  })

  test('everyone is told what a fact, a scene and a guess may be used for', () => {
    for (const text of [...toAdvocates, ...toJudges]) {
      expect(text).toMatch(/only for what that fact itself says/)
      expect(text).toMatch(/as a scene, not under a fact number/)
      expect(text).toMatch(/would do or would have done is a guess, wherever it stands/)
      expect(text).toMatch(/only guesses you rely on, under the point they support/)
    }
  })

  test('everyone is told, in a line of its own, to leave out what happens after the killing', () => {
    for (const text of [...toAdvocates, ...toJudges]) {
      expect(text).toMatch(/^Do not cite anything that happens after the killing, not even as a sign of motive\.$/m)
    }
  })

  test('everyone is told to test an alternative with the four questions of the evidence rules', () => {
    for (const text of [...toAdvocates, ...toJudges]) {
      expect(text).toMatch(/propose or reject an alternative to killing.*could it work, was there time, who controlled Drogon and the armies, and what would failure cost/)
    }
  })

  test('the wording is the same for all advocates, and the same for all judges', () => {
    const plain = (text: string, seat: SeatId) =>
      [seat, c.profiles[seat].trim(), ...Object.values(fixed.judgeLimits)].reduce((rest, own) => rest.replace(own, ''), text)
    expect(new Set(advocates.map((a, i) => plain(toAdvocates[i]!, a.id))).size).toBe(1)
    expect(new Set(judges.map((j, i) => plain(toJudges[i]!, j.id))).size).toBe(1)
  })
})

test('a correction says what was wrong and shows the first answer', () => {
  const corrected = withCorrection(advocatePrompt(c, 'jon-snow'), 'my first answer', ['Point 1 is missing a fact.'])
  expect(corrected.material).toContain('my first answer')
  expect(corrected.material).toContain('Point 1 is missing a fact.')
})

describe('the check on every request', () => {
  test('finds nothing wrong with the prompts as built', () => {
    for (const a of advocates) expect(checkRequest(advocatePrompt(c, a.id), c, a.id, undefined)).toEqual([])
    for (const j of judges) expect(checkRequest(judgePrompt(c, j.id, args), c, j.id, args)).toEqual([])
  })

  test('finds nothing wrong with a correction of the seat\'s own answer', () => {
    const own = { answer: JSON.stringify(goodJudge('Judge B')), problems: ['The verdict is wrong.'] }
    const prompt = withCorrection(judgePrompt(c, 'judge-b', args), own.answer, own.problems)
    expect(checkRequest(prompt, c, 'judge-b', args, own)).toEqual([])
  })

  test('catches an advocate given a different charge sheet', () => {
    const changed = { ...c, chargeSheet: c.chargeSheet.replace('burned', 'was fine') }
    expect(checkRequest(advocatePrompt(changed, 'grey-worm'), c, 'grey-worm', undefined)).not.toEqual([])
  })

  test('catches an advocate given another advocate\'s text', () => {
    const prompt = advocatePrompt(c, 'grey-worm')
    const leaked = { ...prompt, material: `${prompt.material}\n${args[0]}` }
    expect(checkRequest(leaked, c, 'grey-worm', undefined)).not.toEqual([])
  })

  test('catches another profile in place of the seat\'s own', () => {
    expect(checkRequest(advocatePrompt(c, 'jon-snow'), c, 'grey-worm', undefined)).not.toEqual([])
  })

  test.each(['instructions', 'material'] as const)('catches another judge\'s ruling in the %s', (part) => {
    const prompt = judgePrompt(c, 'judge-b', args)
    const leaked = { ...prompt, [part]: `${prompt[part]}\n\n${otherRuling}` }
    expect(checkRequest(leaked, c, 'judge-b', args)).not.toEqual([])
  })

  test('catches another judge\'s ruling inside a correction', () => {
    const own = { answer: 'my own answer', problems: ['No JSON.'] }
    const prompt = withCorrection(judgePrompt(c, 'judge-b', args), own.answer, [...own.problems, otherRuling])
    expect(checkRequest(prompt, c, 'judge-b', args, own)).not.toEqual([])
  })

  test('catches a verdict alone, without the ruling around it', () => {
    const prompt = judgePrompt(c, 'judge-b', args)
    expect(checkRequest({ ...prompt, material: `${prompt.material}\nJudge A: JUSTIFIED` }, c, 'judge-b', args)).not.toEqual([])
  })

  test('catches a ruling in the place of an argument', () => {
    const swapped = [args[0], args[1], args[2], otherRuling] as const
    expect(checkRequest(judgePrompt(c, 'judge-b', swapped), c, 'judge-b', args)).not.toEqual([])
  })

  test('catches two arguments under each other\'s names', () => {
    const swapped = [args[2], args[1], args[0], args[3]] as const
    expect(checkRequest(judgePrompt(c, 'judge-b', swapped), c, 'judge-b', args)).not.toEqual([])
  })

  test('catches a missing argument', () => {
    const prompt = judgePrompt(c, 'judge-b', args)
    const short = { ...prompt, material: prompt.material.replace(args[3], '') }
    expect(checkRequest(short, c, 'judge-b', args).join()).toContain('Grey Worm')
  })
})

test('the answer shapes shown to the agents name exactly the parts that are checked', () => {
  const shown = (instructions: string) => {
    const json = readJson(instructions.slice(instructions.indexOf('Answer with one JSON object')))
    return json.ok ? Object.keys(json.value as object) : json.problem
  }
  expect(shown(advocatePrompt(c, 'jon-snow').instructions)).toEqual(Object.keys(goodAdvocate()))
  expect(shown(judgePrompt(c, 'judge-a', args).instructions)).toEqual(Object.keys(goodJudge()))
})
