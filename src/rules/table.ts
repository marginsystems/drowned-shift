import type { Gait, Habit, PerkId, PickupId, SpecialTide, WeaponId } from '../contract.ts'

export const TIDE = {
  first: 6,
  slack: (n: number): number => Math.min(6 + n, 12),
  count: (n: number): number => Math.min(6 + 4 * n + Math.floor((n * n) / 6), 90),
  health: (n: number): number => Math.round(n <= 9 ? 90 + 55 * (n - 1) : 530 * 1.09 ** (n - 9)),
  damage: (n: number): number => Math.min(34 + Math.max(0, n - 9) * 1.5, 50),
  crowd: (n: number): number => Math.min(6 + 2 * n, 24),
  level: (n: number): number => 0.55 + 0.45 * Math.min(1, n / 10),
  rise: 0.1,
  fall: 0.12,
}

export const FOREMAN = {
  place: (total: number): number => Math.max(2, Math.round(total * 0.6)),
  health: (base: number): number => base + Math.min(base, 280),
}

export function GAIT(n: number): { sprint: number; run: number } {
  const sprint = n < 9 ? 0 : Math.min(0.1 + 0.04 * (n - 9), 0.45)
  return { sprint, run: n < 3 ? 0 : n < 6 ? 0.15 * (n - 2) : Math.min(0.65, 0.95 - sprint) }
}

export function pickGait(n: number, roll: number, special?: SpecialTide | null, low = false): Gait {
  const { sprint, run } = GAIT(n)
  if (low && roll >= 1 - LEARN.low) return 'crawl'
  if (special === 'rush') return roll < sprint + SPECIAL.sprint ? 'sprint' : 'run'
  if (special === 'fog') return roll < (sprint + run) * SPECIAL.slow ? 'run' : 'walk'
  return roll < sprint ? 'sprint' : roll < sprint + run ? 'run' : 'walk'
}

export const BURST = {
  size: (n: number): number => Math.min(3 + Math.floor(n / 3), 8),
  gap: (n: number): number => Math.max(0.3, 1.1 * 0.92 ** (n - 1)),
  lull: (n: number): number => Math.max(2.5, 7 - 0.35 * n),
  few: 3,
  breath: 1.5,
}

export const HABITS: readonly { habit: Habit; from: number }[] = [
  { habit: 'planks', from: 10 },
  { habit: 'sides', from: 11 },
  { habit: 'low', from: 13 },
  { habit: 'rest', from: 15 },
]
export const LEARN = {
  planks: 2,
  low: 0.12,
  rest: 7,
}

export const SETTLED = { room: 4, after: 10, near: 22 }

export const CREST = {
  from: 4,
  to: 5,
  share: 0.5,
  lull: 3,
  gap: 0.25,
  more: 6,
}
export const STRAGGLER = { from: 3 }

export const HURRY = { last: 4, early: 2, wait: 20 }

export const SPECIAL = {
  from: 5,
  first: 3,
  every: 4,
  spread: 3,
  slack: 18,
  count: { fog: 0.9, rush: 0.6 } as Record<SpecialTide, number>,
  health: { fog: 1, rush: 0.7 } as Record<SpecialTide, number>,
  sprint: 0.1,
  slow: 0.5,
  pack: { size: 2, gap: 0.5, lull: 7 },
}

export const DIRECTOR = {
  near: 11,
  tooNear: 3.5,
  tooNearWeight: 0.25,
  again: 0.35,
  floor: 8,
  retry: 0.25,
  giveUp: 20,
  stuck: 75,
  roam: 3,
  patience: 300,
  lost: -8,
  getUp: 10,
}

export const LEFT = [3, 4, 2, 5, 3, 4]

export const SCRIP = {
  start: 500,
  hit: 10,
  kill: 50,
  head: 40,
  melee: 70,
  board: 10,
  blade: 30,
  boardsPerTide: 60,
  hitsPerBody: 10,
}

export const COMBO = {
  window: (n: number): number => Math.max(1.5, 3 - 0.1 * (n - 1)),
  pay: (n: number): number => 10 * Math.max(0, n - 2),
}
export const MOMENT = {
  first: 5,
  every: 10,
  multi: 3,
  span: 0.4,
  near: 2,
  health: 35,
  apart: 12,
  keep: (n: number): number => (n < 4 ? 0 : Math.min(n, 10)),
  safe: 4,
}

export const PRICE = {
  weapon: { pump: 700, smg: 1000, lever: 500, carbine: 1200, lmg: 1800, harpoon: 1500, flare: 1500 } as Record<
    WeaponId,
    number
  >,
  otherWeapon: 1000,
  ammo: 0.5,
}

export const OVERHAUL = { price: [3000, 6000, 12000], damage: [1.5, 2.2, 3.2] }

export const USE = {
  reach: { weapon: 1.9, door: 2, perk: 1.9, crate: 2.6, board: 1.7 },
  width: { weapon: 0.9, perk: 0.9, crate: 2 },
  cone: 0.72,
  height: 1.5,
  aim: 1.25,
  slack: 0.75,
  fresh: 0.2,
  hold: { board: 0.75, perk: 1.4, overhaul: 1.8 },
}

export const CRANE = {
  price: 900,
  lift: 2.4,
  roll: 3.2,
  offer: 10,
  sunk: 1.6,
  move: 4,
  safe: 3,
  step: 0.12,
  most: 0.5,
}

export const TIN = {
  price: { secondwind: 1500, sealegs: 2000, quickhands: 2500, ironbelly: 3000 } as Record<PerkId, number>,
  name: { secondwind: 'Second Wind', sealegs: 'Sea Legs', quickhands: 'Quick Hands', ironbelly: 'Ironbelly' } as Record<
    PerkId,
    string
  >,
  again: 1500,
  quick: 0.55,
}

export const FIND = {
  hope: (n: number): number => 2 + Math.min(2, Math.max(0, n - 6) * 0.35),
  most: (n: number): number => (n < 3 ? 1 : n < 8 ? 3 : n < 11 ? 4 : 5),
  apart: 8,
  life: 25,
  reach: 1.3,
  height: 1.6,
  weight: { fullcrate: 1, deadcalm: 0.7, doublescrip: 1, boards: 0.7 } as Record<PickupId, number>,
  low: 0.15,
  missing: 6,
  double: 30,
  calm: 20,
}
