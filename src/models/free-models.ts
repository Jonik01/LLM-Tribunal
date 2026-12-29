/** How much a model reasons before it answers. Reasoning counts against the longest answer allowed. */
export type Effort = 'low' | 'medium'

interface Candidate {
  model: string
  /** Left out for a model that has no such setting, or does not reason unless asked to. */
  effort?: Effort
}

/** The free models that turn 3 tries. See docs/plans/turn-3.md for why these. */
export const candidates: readonly Candidate[] = [
  { model: 'z-ai/glm-5.3:free', effort: 'low' },
  { model: 'prime-intellect/intellect-4:free', effort: 'low' },
  { model: 'google/gemma-4-26b-a4b-it:free' },
  { model: 'particle-ai/particle-1:free', effort: 'low' },
  { model: 'recursive/flint-v1.1:free' },
  { model: 'nvidia/nemotron-3-ultra-550b-a55b:free', effort: 'medium' }, // The lowest it offers.
  { model: 'google/gemma-4-31b-it:free' },
  { model: 'nvidia/nemotron-3.5-super-vl:free' },
]
