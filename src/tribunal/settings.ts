export interface Settings {
  /** Free calls that must be left today before a trial may start. A starting value: see SPEC.md, section 5. */
  callsNeededToStart: number
  maxCallsPerTrial: number
  maxRetriesPerTrial: number
  /** For the whole trial. Leaves room inside the host's limit of 300 seconds. */
  deadlineMs: number
  /** Includes the model's reasoning. A starting value until turn 3 measures real answers. */
  maxAnswerTokens: number
}

export const defaultSettings: Settings = {
  callsNeededToStart: 10,
  maxCallsPerTrial: 10,
  maxRetriesPerTrial: 3,
  deadlineMs: 280_000,
  maxAnswerTokens: 10_000,
}
