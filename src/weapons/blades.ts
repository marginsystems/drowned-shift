import { GUNS, type Feel, type Gun } from './table.ts'

const NONE: Omit<Feel, 'raise' | 'lower' | 'weight' | 'push'> = {
  reload: { kind: 'mag', out: 0.1, in: 0.2, end: 0.3, rack: 0 },
  aim: 0.2,
  wake: 0.05,
  zoom: 1,
  pattern: [[0, 0]],
  loop: 0,
  settle: { hold: 0, rate: 20 },
  calm: 0.5,
  bloom: 0,
  bloomMax: 0,
  bloomBack: 1,
  far: 1,
  through: 0.8,
  shake: 0,
  punch: 0,
  tilt: 0,
  bite: { punch: 0, hold: 0, kill: 0 },
  heat: 0,
}

export const BLADES: Record<string, Gun> = {
  cleaver: {
    stats: {
      id: 'cleaver',
      name: 'Dock Cleaver',
      kind: 'melee',
      damage: 205,
      head: 1.8,
      pellets: 1,
      rpm: 125,
      auto: true,
      mag: 0,
      reserve: 0,
      reload: 0,
      range: 1.16,
      pierce: 2,
      spread: 0.012,
      aimSpread: 0.012,
      recoil: { pitch: 0, yaw: 0 },
      cost: 300,
      ammoCost: 0,
      crateOdds: 0,
    },
    feel: { ...NONE, raise: 0.22, lower: 0.13, weight: 1.06, push: 4.1, through: 0.62 },
  },

  machete: {
    stats: {
      id: 'machete',
      name: 'Kelpcutter',
      kind: 'melee',
      damage: 170,
      head: 1.7,
      pellets: 1,
      rpm: 150,
      auto: true,
      mag: 0,
      reserve: 0,
      reload: 0,
      range: 1.5,
      pierce: 3,
      spread: 0.012,
      aimSpread: 0.012,
      recoil: { pitch: 0, yaw: 0 },
      cost: 600,
      ammoCost: 0,
      crateOdds: 0,
    },
    feel: { ...NONE, raise: 0.24, lower: 0.13, weight: 1.03, push: 3.4 },
  },

  saw: {
    stats: {
      id: 'saw',
      name: 'Keelhauler',
      kind: 'melee',
      damage: 62,
      head: 1.5,
      pellets: 1,
      rpm: 600,
      auto: true,
      fuel: true,
      mag: 100,
      reserve: 0,
      reload: 0,
      range: 1.45,
      pierce: 2,
      spread: 0.012,
      aimSpread: 0.012,
      recoil: { pitch: 0, yaw: 0 },
      cost: 2200,
      ammoCost: 700,
      crateOdds: 0,
    },
    feel: { ...NONE, raise: 0.42, lower: 0.2, weight: 0.93, push: 0.7 },
  },
}

export const ARMS: Record<string, Gun> = { ...GUNS, ...BLADES }

export const SWING = {
  slash: { from: 0.1, to: 0.215, next: 0.4, all: 0.62 },

  heavy: { from: 0.41, to: 0.47, next: 0.8, all: 1.02, raised: 0.22 },

  early: 0.2,

  hard: 2.4,
  throws: 6.2,

  find: 2.5,
  keep: 1.12,
  step: 1.25,
  dash: 0.12,

  reach: 1.55,
  pad: 0.12,
  high: 0.62,

  stop: 0.045,
  more: 0.022,
  crash: 0.085,

  drag: 0.3,
  sticks: 0.05,
} as const

export const CHOP = {
  ...SWING,
  slash: { from: 0.133, to: 0.246, next: 0.48, all: 0.73 },
  heavy: { from: 0.38, to: 0.465, next: 0.81, all: 1.02, raised: 0.22 },
  find: 1.85,
  keep: 0.84,
  step: 0.86,
  reach: 1.16,
  stop: 0.063,
  more: 0.016,
  crash: 0.098,
  drag: 0.21,
  sticks: 0.073,
} as const

export const SAW = {
  catches: 0.3,

  up: 8,
  down: 3.6,
  cuts: 0.55,

  burns: 2.3,
  bites: 1.5,

  reach: 1.5,
  wide: 0.42,
  high: 0.7,
  near: 0.92,
  far: 1.16,
  holds: 0.16,

  through: 0.28,

  find: 2.7,
  keep: 1.0,
  step: 1.5,
  dash: 0.14,
  lunge: 0.42,
  again: 1.1,
  first: 2.5,

  chain: { x: 0.012, y: -0.018, from: -0.235, to: -0.69, ride: 0.0365, links: 120 },

  speed: 9.5,
} as const
