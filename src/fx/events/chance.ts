export const TAU = Math.PI * 2

export interface Chance {
  random: () => number
  between: (a: number, b: number) => number
  spread: (v: number) => number
  turn: () => number
}

export function createChance(random: () => number): Chance {
  const between = (a: number, b: number) => a + (b - a) * random()
  return { random, between, spread: v => (random() - 0.5) * 2 * v, turn: () => between(0, TAU) }
}
