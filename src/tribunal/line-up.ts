/** The panel is fixed by the assignment. The order is the one in the case pack. */
export const advocates = [
  { id: 'jon-snow', name: 'Jon Snow', side: 'defense' },
  { id: 'tyrion-lannister', name: 'Tyrion Lannister', side: 'defense' },
  { id: 'daenerys-targaryen', name: 'Daenerys Targaryen', side: 'prosecution' },
  { id: 'grey-worm', name: 'Grey Worm', side: 'prosecution' },
] as const

export const judges = [
  { id: 'judge-a', name: 'Judge A' },
  { id: 'judge-b', name: 'Judge B' },
  { id: 'judge-c', name: 'Judge C' },
] as const

export type AdvocateId = (typeof advocates)[number]['id']
export type JudgeId = (typeof judges)[number]['id']
export type SeatId = AdvocateId | JudgeId

export const seatIds: readonly SeatId[] = [...advocates, ...judges].map((seat) => seat.id)

export function seatName(id: SeatId): string {
  return [...advocates, ...judges].find((seat) => seat.id === id)?.name ?? id
}

/** Which model sits in each seat. */
export type LineUp = Record<SeatId, string>

export function sameModel(model: string): LineUp {
  return Object.fromEntries(seatIds.map((seat) => [seat, model])) as LineUp
}

/** Finds every seat whose model is not a free one. */
export function checkLineUp(lineUp: LineUp): string[] {
  return seatIds
    .filter((seat) => !lineUp[seat].endsWith(':free'))
    .map((seat) => `${seat}: "${lineUp[seat]}" is not a free model, because its name does not end in ":free"`)
}
