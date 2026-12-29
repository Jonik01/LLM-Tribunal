import { afterEach, expect, test, vi } from 'vitest'
import { StandIn } from '../src/models/stand-in.ts'
import * as budget from '../src/tribunal/budget.ts'
import { trialFiles } from '../src/tribunal/files.ts'
import { sameModel } from '../src/tribunal/line-up.ts'
import * as protocol from '../src/tribunal/protocol.ts'
import { runTrial, type TrialRecord } from '../src/tribunal/trial.ts'
import { fixtureCase } from './fixtures/case.ts'

vi.mock('../src/tribunal/budget.ts', { spy: true })
vi.mock('../src/tribunal/protocol.ts', { spy: true })
afterEach(() => void vi.resetAllMocks())

async function record(): Promise<TrialRecord> {
  const result = await runTrial({ case: fixtureCase, lineUp: sameModel('stand-in/model:free'), client: new StandIn() })
  if (result.outcome === 'not started') throw new Error(result.reason)
  return result
}

test('gives both files of a sound trial', async () => {
  const files = trialFiles(await record())
  expect(files.record.outcome).toBe('complete')
  expect(files.protocol).toContain('# Protocol of the Tribunal')
  expect(files.budget).toContain('TOTAL')
})

test('a budget that does not add up makes the trial incomplete', async () => {
  vi.mocked(budget.renderBudget).mockReturnValue('seat\nTOTAL,,,,1,1,1,1\n')
  const files = trialFiles(await record())
  expect(files.record.outcome).toBe('incomplete')
  expect(files.protocol).toContain('INCOMPLETE')
  expect(files.protocol).toContain('budget')
})

test('a protocol that combines the verdicts makes the trial incomplete', async () => {
  const good = await record()
  vi.mocked(protocol.renderProtocol).mockReturnValueOnce('The judges ruled 2-1.')
  const files = trialFiles(good)
  expect(files.record.outcome).toBe('incomplete')
  expect(files.protocol).not.toContain('2-1')
})
