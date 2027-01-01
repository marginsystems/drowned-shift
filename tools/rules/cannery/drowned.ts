import type { Gait, WindowSpot, ZombieView } from '../../../src/contract.ts'

interface Pace {
  speed: readonly [number, number]
  board: number
  climb: number
  windup: number
  after: number
}

const GAITS: Record<Gait, Pace> = {
  walk: { speed: [0.72, 1.02], board: 2.1, climb: 1.9, windup: 0.62, after: 0.82 },
  run: { speed: [2.3, 3.1], board: 1.45, climb: 1.35, windup: 0.5, after: 0.61 },
  sprint: { speed: [4.3, 5], board: 1.05, climb: 1.05, windup: 0.42, after: 0.61 },
  crawl: { speed: [0.75, 1], board: 2.4, climb: 2.2, windup: 0.6, after: 0.7 },
}

export const DROWNED = {
  gait: GAITS,
  quicker: 0.015,
  most: 1.22,
  rise: [2.4, 3.6],
  look: [0.3, 1.6],
  way: [8.2, 9],
  slip: [11.9, 12.7],
  stare: [0.8, 1.6],
  glance: [0.5, 1.4],
  first: [6, 20],
  again: [9, 25],
  start: 1.32,
  reach: 1.62,
  atOnce: 3,
  apart: 0.3,
  pause: [0.5, 1.3],
  stagger: 0.34,
  push: 3.2,
  stun: (share: number): number => 0.42 + Math.min(0.5, share * 0.6),
  steady: 1.1,
  body: 0.62,
  down: { push: 5.5, share: 0.3, lie: [0.7, 1.3], up: [1.1, 2.4] },
}

export interface Body extends ZombieView {
  damage: number
  at: WindowSpot
  timer: number
  swing: boolean
  rest: number
  full: number
  speed: number
  quick: number
  stared: boolean
  way: number
  glance: number
  steady: number
  lies: number
  up: number
}
