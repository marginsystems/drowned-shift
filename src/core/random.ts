// The one source of chance in the simulation: the same seed gives the same run.
export interface Dice {
  random(): number
  seed(n: number): void
}
export function createDice(first = 1): Dice {
  let s = first >>> 0
  return {
    seed(n) {
      s = n >>> 0
    },
    random() {
      // mulberry32
      s = (s + 0x6d2b79f5) >>> 0
      let t = Math.imul(s ^ (s >>> 15), 1 | s)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
  }
}
