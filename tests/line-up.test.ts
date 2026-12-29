import { expect, test } from 'vitest'
import { advocates, checkLineUp, judges, sameModel, seatIds } from '../src/tribunal/line-up.ts'

test('seats two advocates on each side and three judges', () => {
  expect(advocates.map((a) => a.side)).toEqual(['defense', 'defense', 'prosecution', 'prosecution'])
  expect(judges).toHaveLength(3)
  expect(seatIds).toHaveLength(7)
})

test('accepts free models', () => {
  expect(checkLineUp(sameModel('maker/model:free'))).toEqual([])
})

test('catches a model that is not free, and names the seat', () => {
  const problems = checkLineUp({ ...sameModel('maker/model:free'), 'judge-b': 'maker/model' })
  expect(problems).toHaveLength(1)
  expect(problems[0]).toContain('judge-b')
})
