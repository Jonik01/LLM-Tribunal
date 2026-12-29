import { checkBudget, renderBudget } from './budget.ts'
import { checkNoCombinedVerdict, renderProtocol } from './protocol.ts'
import type { TrialRecord } from './trial.ts'

export interface TrialFiles {
  record: TrialRecord
  protocol: string
  budget: string
}

/** Makes the two files and checks them. A file that fails its check makes the trial incomplete. */
export function trialFiles(record: TrialRecord): TrialFiles {
  const budget = renderBudget(record)
  const protocol = renderProtocol(record)
  const problems = [...checkBudget(budget, record), ...checkNoCombinedVerdict(protocol, record)]
  if (problems.length === 0) return { record, protocol, budget }

  const failed: TrialRecord = {
    ...record, outcome: 'incomplete', failures: [...record.failures, ...problems.map((reason) => ({ reason }))],
  }
  return { record: failed, protocol: renderProtocol(failed), budget }
}
