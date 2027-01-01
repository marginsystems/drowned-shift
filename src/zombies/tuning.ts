import type { Gait } from '../contract.ts'

export const MAX = 24,
  SLOTS = 40

export const RADIUS = 0.27,
  HEIGHT = 1.6

interface GaitNumbers {
  speed: [number, number]
  turn: number
  board: number
  climb: number
  windup: number
}

export const GAITS: Record<Gait, GaitNumbers> = {
  walk: { speed: [0.72, 1.02], turn: 2.6, board: 2.1, climb: 1.9, windup: 0.62 },
  run: { speed: [2.3, 3.1], turn: 4.6, board: 1.45, climb: 1.35, windup: 0.5 },
  sprint: { speed: [4.3, 5.0], turn: 6, board: 1.05, climb: 1.05, windup: 0.42 },
  crawl: { speed: [0.75, 1.0], turn: 2.2, board: 2.4, climb: 2.2, windup: 0.6 },
}

export const QUICKER = { perTide: 0.015, most: 1.22 }
export const RATE: [number, number] = [0.7, 1.95]

export const CHARGE = { wind: 0.86, run: 1.05, rest: 0.68, again: 5, near: 3, turn: 1.65 }

export const ATTACK = {
  after: 0.95,
  start: 1.32,
  reach: 1.62,
  stand: 1.05,
  high: 1.3,
  angle: 1.0,
  pause: [0.5, 1.3] as [number, number],
  atOnce: 3,
  apart: 0.3,
  lunge: { walk: 0.55, run: 1.5, sprint: 2.2, crawl: 0.5 } as Record<Gait, number>,
}

export const CLAW = { out: 0.2, up: 0.46, ahead: 0.12, rear: 75, leg: 0.35 }

export const SWIPE = { from: 0.45, near: 0.36, wide: 0.3, high: 0.12, down: 0.5, much: 0.92 }

export const SPRING: Record<Gait, number> = { walk: 0, run: 0.7, sprint: 0.9, crawl: 0 }

export const POUR: [number, number, number, number][] = [
  [0, 0, 0, -1.5],
  [0.26, -0.4, -0.02, -1.0],
  [0.48, -0.2, 0.17, -0.3],
  [0.74, 0.12, 0.17, 0.2],
  [1, 0.55, -0.12, 0.95],
]

export const POURED: [number, number] = [0.05, 0.5]

export const WINDOW = {
  front: 0.66,
  gap: 0.58,
  queue: 0.75,
  through: 1.55,
  hoist: 0.8,
  lean: 0.35,
  further: 1.2,
  nearer: 0.16,
}

export const GRIP = {
  off: 0.2,
  next: 0.4,
  tilt: [-1.35, 0.35, 0.8, -0.2] as [number, number, number, number],
  slant: 0.5,
  over: 0.05,
  below: 0.1,
  back: 0.2,
  open: 0.12,
  elbow: [0.1, -0.16] as [number, number],
  stretch: 0.95,
  quick: 12,
  ahead: 0.34,
  up: [-0.2, 0.16] as [number, number],
  bow: 0.5,
  shrug: 0.5,
  fast: 0.11,
}

export const PLANKS = [0, 5, 1, 4, 2, 3]
export const RISE = { under: 1.95, seconds: [2.4, 3.6] as [number, number], stare: [0.3, 1.6] as [number, number] }
export const STUCK = { seconds: 6, moved: 0.6, seen: 9 }

export const APART = {
  haste: 25,
  sole: 0.06,
  arm: 0.05,
  wall: 0.03,
  dodge: 3,
  back: 0.8,
  player: 0.62,
  trunk: 0.18,
  feet: 0.42,
  you: 0.24,
  sees: 0.5,
  soft: 0.08,
  most: 1.8,
  near: 0.05,
  fast: 0.15,
  aside: 0.35,
  rounds: 12,
  lean: 1.5,
  strong: 1.6,
  fastest: 3,
  follow: 0.35,
  shove: 0.3,
}

export const STRIDE = {
  still: 0.1,
  far: 0.24,
  most: 0.34,
  high: 0.07,
  seconds: { walk: 0.24, run: 0.15, sprint: 0.11, crawl: 0.2 } as Record<Gait, number>,
}

export const BROKEN: Record<Gait, { shows: number; lurch: number; limp: number }> = {
  walk: { shows: 1, lurch: 0.38, limp: 0.065 },
  run: { shows: 0.8, lurch: 0.16, limp: 0.045 },
  sprint: { shows: 0.55, lurch: 0.08, limp: 0.02 },
  crawl: { shows: 0, lurch: 0.3, limp: 0 },
}

export const FAN = { wide: 2.4, share: 0.5, sway: 0.35, ahead: 3.5, off: 0.6, turn: 0.9 }

export const FACE = {
  from: 5,
  full: 2.6,
  up: 1.5,
  down: 0.4,
  side: 0.9,
  quick: 9,
  low: 1.3,
  most: 1.45,
  sight: 0.45,
  back: 170,
}

export const WATCH = {
  from: 17,
  much: 0.3,
  hard: 0.8,
  lag: 2.4,
  jerk: 15,
  every: 4.6,
  forgets: 0.24,
  lost: 5,
  close: 3.2,
  eye: [0.09, 0.09],
  side: 0.5,
  updown: 0.35,
  behind: 1.9,
  dart: 24,
}

export const LISTEN = {
  share: 0.6,
  first: 8,
  pause: [14, 30] as [number, number],
  up: 3,
  near: 4,
  far: 14,
  heard: 8,
  side: 0.6,
  still: [1.1, 1.8] as [number, number],
  snap: 0.45,
  keen: 1.15,
  after: 3.5,
}

export const SILL = {
  share: 0.2,
  seen: 13,
  sink: 0.45,
  under: 0.18,
  arm: 0.32,
  off: 0.37,
  slap: 0.85,
  hold: [0.9, 1.3] as [number, number],
  rise: 0.6,
  quick: 0.65,
}

export const CORPSE = {
  share: 0.22,
  first: 15,
  pause: [25, 50] as [number, number],
  up: 4,
  dead: 2,
  lie: [4.5, 6.5] as [number, number],
  reach: 1.05,
  arm: 0.98,
  wind: 0.8,
  hold: 0.4,
  back: 0.35,
  step: 0.55,
  prop: [0.3, 0.42, 0.56],
  face: 1.15,
  mouth: 0.4,
}

export const DEAD = { lie: 7, fade: 1.6 }

export const DEATH = {
  chance: {
    head: [5, 2, 2.5, 0.5, 0],
    arm: [1, 2, 1.5, 5, 0.5],
    chest: [1.5, 3, 3, 1, 1.5],
    belly: [1, 1.5, 2.5, 0, 5],
    leg: [1.5, 4.5, 3.5, 0.5, 0],
  } as Record<'head' | 'arm' | 'chest' | 'belly' | 'leg', [number, number, number, number, number]>,
  fast: 1.6,
  step: 0.2,
  high: 0.06,
  splay: 0.15,
  stands: 0.6,
  most: 0.85,
  kneel: 0.34,
  spin: [5, 8.5] as [number, number],
  tip: 0.5,
  lean: [0.3, 0.85] as [number, number],
  pace: 1.5,
  sink: 0.3,
  limp: [0.1, 0.12, 0.55, 0.6, 0.15, 0.3, 0],
  grip: 0.006,
  lies: 0.004,
  side: 0.9,
  roll: 0.018,
  off: 1.5,
  slump: 5,
  slip: 0.008,
  rise: [0.0008, 0.006] as [number, number],
  rest: [0.5, 1.5] as [number, number],
  sits: 0.3,
}

export const HEAP = {
  near: 0.25,
  soft: 0.025,
  push: 0.03,
  firm: 0.5,
  drag: 0.12,
  up: 0.02,
  gone: 0.3,
  stir: 0.02,
  again: 0.8,
}

export const ARMS = { lag: 8, whip: 0.6, far: 0.3, most: 0.35 }
export const STAGGER = { share: 0.34, push: 3.2, again: 1.1 }

export const DOWN = { push: 5.5, share: 0.3, lie: [0.5, 1.1] as [number, number], legs: 0.55, blast: 0.4, rate: 1.7 }

export const WOUNDS = 6

export const SEVER = { share: 0.5, least: 42, most: 86, keep: 12, seconds: 9, fade: 1.3, bite: 0.94 }

export const WOUND = {
  pellet: 0.011,
  pellets: 4,
  whole: 7,
  arm: 0.5,
  shot: 0.014,
  more: 0.014,
  out: 1.45,
  blade: 0.012,
  torn: 0.03,
  run: 1.2,
  soak: 7,
  through: 0.34,
  places: 3,
  bone: { head: 0.95, ribs: 0.75, limb: 0.6, shin: 0.85, soft: 0.12 },
}

export const FEEL = {
  hang: [0.04, 0.16] as [number, number],
  drop: [0.2, 0.42] as [number, number],
  pant: 0.1,
  breath: [0.27, 1.15] as [number, number],
  open: 5,
  snap: 16,
  fall: 2.2,
  most: 0.8,
  shut: -0.02,
  bite: 0.17,
  quick: 9,
  slow: 3.2,
  lids: 14,
  last: 0.5,
  wince: 0.4,
  slack: [0.15, 0.75] as [number, number],
  heavy: [0.02, 0.3] as [number, number],
  follow: 0.9,
  blink: [5, 13] as [number, number],
  lips: 1.25,
  voice: {
    idle: [1.9, 0.14, 0.2, 0, 0, 0, 0],
    chase: [1.1, 0.26, 0.55, 0.15, 0, 0, 0],
    attack: [0.65, 0.42, 1, 0.3, 0, 0, 0],
    hurt: [0.45, 0.28, 0.1, 0.1, 1, 0, 0],
    scream: [1.85, 0.64, 0.35, 1, 0, 0.6, 0.34],
  } as Record<
    'idle' | 'chase' | 'attack' | 'hurt' | 'scream',
    [number, number, number, number, number, number, number]
  >,
}
