import { beforeAll, describe, expect, test } from 'vitest'
import { StandIn, standInReply } from '../src/models/stand-in.ts'
import { checkBudget, renderBudget } from '../src/tribunal/budget.ts'
import { sameModel } from '../src/tribunal/line-up.ts'
import { runTrial, type TrialRecord } from '../src/tribunal/trial.ts'
import { fixtureCase } from './fixtures/case.ts'

const lineUp = sameModel('stand-in/model:free')
async function record(client: StandIn): Promise<TrialRecord> {
  const result = await runTrial({ case: fixtureCase, lineUp, client })
  if (result.outcome === 'not started') throw new Error(result.reason)
  return result
}

let withRetry: TrialRecord
beforeAll(async () => {
  withRetry = await record(new StandIn({
    answer: async (seat, attempt) => (seat === 'judge-a' && attempt === 1 ? { ...standInReply(seat), text: '' } : standInReply(seat)),
  }))
})
const line = (csv: string, start: string) => csv.split('\n').find((row) => row.startsWith(start))

test('has one row per call, retries included, then the totals', () => {
  const csv = renderBudget(withRetry)
  const rows = csv.trimEnd().split('\n')
  expect(rows[0]).toBe('seat,model,attempt,result,input_tokens,output_tokens,reasoning_tokens,cost_usd,seconds')
  expect(rows.slice(1, 9).every((row) => row.includes('stand-in/model:free'))).toBe(true)
  expect(csv).toMatch(/^judge-a,stand-in\/model:free,1,rejected,1000,100,0,0,\d+(\.\d)?$/m)
  expect(csv).toMatch(/^judge-a,stand-in\/model:free,2,accepted,1000,100,0,0,\d+(\.\d)?$/m)
  expect(line(csv, 'TOTAL')).toBe('TOTAL,,,,8000,800,0,0,')
  expect(line(csv, 'CALLS USED')).toContain('8 of 10')
  expect(line(csv, 'FREE CALLS LEFT TODAY')).toContain('42')
  expect(line(csv, 'SOURCE')).toContain('not from real models')
  expect(checkBudget(csv, withRetry)).toEqual([])
})

test('every row has the same number of columns', () => {
  const widths = renderBudget(withRetry).trimEnd().split('\n').map((row) => row.split(',').length)
  expect(new Set(widths)).toEqual(new Set([9]))
})

test('writes what was not reported as unknown, in the row and in the total', async () => {
  const partly = await record(new StandIn({
    answer: async (seat) => (seat === 'jon-snow' ? { text: standInReply(seat).text, tokens: { input: 5 } } : standInReply(seat)),
  }))
  const csv = renderBudget(partly)
  expect(line(csv, 'jon-snow')).toMatch(/^jon-snow,stand-in\/model:free,1,accepted,5,unknown,unknown,unknown,\d+(\.\d)?$/)
  expect(line(csv, 'TOTAL')).toBe('TOTAL,,,,6005,unknown,unknown,unknown,')
  expect(checkBudget(csv, partly)).toEqual([])
})

test('catches a retry that is left out', () => {
  const csv = renderBudget(withRetry).split('\n').filter((row) => !row.includes(',1,rejected')).join('\n')
  expect(checkBudget(csv, withRetry)).not.toEqual([])
})

test('catches a total that differs from its rows', () => {
  const csv = renderBudget(withRetry).replace('TOTAL,,,,8000', 'TOTAL,,,,7000')
  expect(checkBudget(csv, withRetry)).toEqual([expect.stringContaining('total')])
})

test('catches an unknown cost written as zero', async () => {
  const unknown = await record(new StandIn({ answer: async (seat) => ({ text: standInReply(seat).text }) }))
  const csv = renderBudget(unknown)
  expect(checkBudget(csv, unknown)).toEqual([])
  const row = 'jon-snow,stand-in/model:free,1,accepted,unknown,unknown,unknown,unknown'
  expect(csv).toContain(row)
  expect(checkBudget(csv.replace(row, row.replace(/unknown$/, '0')), unknown)).not.toEqual([])
  expect(checkBudget(csv.replace('TOTAL,,,,unknown,unknown,unknown,unknown', 'TOTAL,,,,unknown,unknown,unknown,0'), unknown)).not.toEqual([])
})

test.each([
  ['a blank cost', '1000,100,0,'],
  ['a blank token count', ',100,0,0'],
  ['a cost of spaces', '1000,100,0,  '],
])('catches %s where a zero or a count was reported', (_, amounts) => {
  const row = 'jon-snow,stand-in/model:free,1,accepted,'
  const csv = renderBudget(withRetry).replace(`${row}1000,100,0,0`, `${row}${amounts}`)
  expect(checkBudget(csv, withRetry).join()).toContain('Row 1')
})

test('catches a wrong count of calls', () => {
  expect(checkBudget(renderBudget(withRetry).replace('8 of 10', '7 of 10'), withRetry)).not.toEqual([])
})

describe('seconds', () => {
  const timed = (): TrialRecord => ({
    ...withRetry, seconds: 95.5, calls: withRetry.calls.map((call, i) => ({ ...call, seconds: i + 0.5 })),
  })

  test('are given for each call and for the whole trial', () => {
    const csv = renderBudget(timed())
    expect(csv).toMatch(/^jon-snow,.*,0\.5$/m)
    expect(line(csv, 'TRIAL SECONDS')).toBe('TRIAL SECONDS,,,,,,,,95.5')
    expect(checkBudget(csv, timed())).toEqual([])
  })

  test('are not added up, because calls run at the same time', () => {
    expect(line(renderBudget(timed()), 'TOTAL')).toMatch(/,$/)
  })

  test('a changed time is caught, for a call and for the trial', () => {
    const csv = renderBudget(timed())
    expect(checkBudget(csv.replace(/^(jon-snow,.*),0\.5$/m, '$1,9.5'), timed()).join()).toContain('seconds')
    expect(checkBudget(csv.replace(',95.5', ',9.5'), timed()).join()).toContain('seconds')
  })
})
