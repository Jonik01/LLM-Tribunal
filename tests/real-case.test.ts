import { expect, test } from 'vitest'
import { checkCaseFiles, loadCase } from '../src/tribunal/case-files.ts'
import { advocates, judges } from '../src/tribunal/line-up.ts'

test('the case in this repository is unchanged', async () => {
  expect(await checkCaseFiles('case')).toEqual([])
})

test('has eight agreed facts and six open questions, numbered in order', async () => {
  const c = await loadCase('case')
  expect(c.factIds).toEqual(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'])
  expect([...c.chargeSheet.matchAll(/^(Q\d+)\. /gm)].map((match) => match[1])).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'])
})

test('gives every seat its own profile, and the rules and formats their own text', async () => {
  const c = await loadCase('case')
  for (const seat of [...advocates, ...judges]) expect(c.profiles[seat.id].split('\n')[0]).toContain(seat.name)
  expect(c.evidenceRules).toContain('Not allowed as evidence')
  expect(c.advocateFormat).toContain('Closing')
  expect(c.judgeFormat).toContain('Verdict')
})
