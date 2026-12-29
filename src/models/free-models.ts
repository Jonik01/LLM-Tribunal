/** How much a model reasons before it answers. Reasoning takes time, and counts against the longest answer allowed. */
export type Reasoning = { effort: 'none' | 'low' | 'medium' } | { enabled: false }

interface Candidate {
  model: string
  /** Sent as it stands. Left out for a model that offers no choice, or does not reason unless asked to. */
  reasoning?: Reasoning
}

/** The free models that turn 3 tries. See docs/plans/turn-3.md for why these. */
export const candidates: readonly Candidate[] = [
  { model: 'z-ai/glm-5.3:free', reasoning: { effort: 'low' } },
  { model: 'prime-intellect/intellect-4:free', reasoning: { effort: 'low' } },
  { model: 'google/gemma-4-26b-a4b-it:free' },
  { model: 'particle-ai/particle-1:free', reasoning: { effort: 'none' } },
  { model: 'recursive/flint-v1.1:free' },
  { model: 'nvidia/nemotron-3-ultra-550b-a55b:free', reasoning: { effort: 'medium' } }, // The lowest it lists above none.
  { model: 'google/gemma-4-31b-it:free' },
  { model: 'nvidia/nemotron-3.5-super-vl:free', reasoning: { enabled: false } }, // It lists no levels, only that reasoning is optional.
]

export function reasoningFor(model: string): Reasoning | undefined {
  return candidates.find((candidate) => candidate.model === model)?.reasoning
}
