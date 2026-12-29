import type { CallRecord, TrialRecord } from './trial.ts'

const header = ['seat', 'model', 'attempt', 'result', 'input_tokens', 'output_tokens', 'reasoning_tokens', 'cost_usd', 'seconds']
const unknown = 'unknown'

/** The amounts of a call, in the order of the columns. What was not reported stays undefined. */
function amounts(call: CallRecord): (number | undefined)[] {
  return [call.tokens?.input, call.tokens?.output, call.tokens?.reasoning, call.cost, call.seconds]
}

/** A total is unknown if any part of it is, because a partial sum would look like a real total. */
function sum(values: (number | undefined)[]): number | undefined {
  return values.reduce<number | undefined>((total, value) => (total === undefined || value === undefined ? undefined : total + value), 0)
}

const show = (value: number | undefined) => (value === undefined ? unknown : String(value))
const cell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)

export function renderBudget(record: TrialRecord): string {
  const rows = record.calls.map((call) => [call.seat, call.model, String(call.attempt), call.result, ...amounts(call).map(show)])
  const totals = [0, 1, 2, 3].map((column) => show(sum(record.calls.map((call) => amounts(call)[column]))))
  const note = (label: string, value: string) => [label, '', '', value, '', '', '', '', '']
  return [
    header,
    ...rows,
    // Seconds have no total, because calls run at the same time.
    ['TOTAL', '', '', '', ...totals, ''],
    ['TRIAL SECONDS', '', '', '', '', '', '', '', show(record.seconds)],
    note('CALLS USED', `${record.calls.length} of ${record.maxCalls}`),
    note('FREE CALLS LEFT TODAY', show(record.callsLeft)),
    note('SOURCE', record.source === 'stand-in' ? 'stand-in text and made-up counts; not from real models' : 'reported by OpenRouter'),
  ].map((row) => `${row.map(cell).join(',')}\n`).join('')
}

/** Reads a written budget back and compares it with the calls that were made. */
export function checkBudget(csv: string, record: TrialRecord): string[] {
  const rows = csv.trimEnd().split('\n').slice(1).map((row) => row.split(','))
  const end = rows.findIndex((row) => row[0] === 'TOTAL')
  if (end === -1) return ['The budget has no total.']
  const calls = rows.slice(0, end)
  const problems: string[] = []

  if (calls.length !== record.calls.length) {
    problems.push(`The budget lists ${calls.length} calls, but ${record.calls.length} were made.`)
  }
  record.calls.forEach((call, i) => {
    const row = calls[i]
    if (!row) return
    if (row[0] !== call.seat || row[2] !== String(call.attempt) || row[3] !== call.result) {
      problems.push(`Row ${i + 1} of the budget is not call ${i + 1} of the trial.`)
    }
    // Compared as text: a blank cell converted to a number would pass as zero.
    amounts(call).forEach((amount, column) => {
      const written = row[4 + column]
      if (written !== show(amount)) {
        problems.push(`Row ${i + 1} of the budget gives ${header[4 + column]} as "${written}", but the call reported ${amount ?? 'nothing'}.`)
      }
    })
  })
  // Added up from the written rows, not from the calls, so that the file agrees with itself.
  for (const column of [4, 5, 6, 7]) {
    const parts = calls.map((row) => row[column])
    const expected = parts.includes(unknown) ? unknown : String(parts.reduce((total, part) => total + Number(part), 0))
    if (rows[end]![column] !== expected) {
      problems.push(`The total of ${header[column]} is "${rows[end]![column]}", but its rows add up to "${expected}".`)
    }
  }
  const used = rows.find((row) => row[0] === 'CALLS USED')?.[3]
  if (used !== `${record.calls.length} of ${record.maxCalls}`) problems.push(`The budget gives the calls used as "${used}".`)
  const seconds = rows.find((row) => row[0] === 'TRIAL SECONDS')?.[8]
  if (seconds !== show(record.seconds)) problems.push(`The budget gives the seconds of the trial as "${seconds}", but it took ${record.seconds}.`)
  return problems
}
