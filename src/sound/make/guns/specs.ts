import type { Mode } from '../../dsp.ts'

interface Crack {
  ms: number
  bite: number
  fade: number
  push: number
}

interface Body {
  bands: [hz: number, level: number][]
  fade: number
  push: number
  close: [from: number, to: number]
}

interface Thump {
  from: number
  to: number
  fade: number
  grit: number
  drop?: number
}

interface Gun {
  crack: Crack
  body: Body
  thump: Thump
  steel: Mode[]
  action: [when: number, kind: 'knock' | 'spring' | 'belt' | 'air', level: number][]
}

export const GUNS: Record<string, Gun> = {
  sidearm: {
    crack: { ms: 1.4, bite: 2340, fade: 0.046, push: 3.6 },
    body: {
      bands: [
        [232, 1.5],
        [370, 1.25],
        [740, 0.6],
        [1420, 0.3],
      ],
      fade: 0.195,
      push: 3.5,
      close: [3400, 310],
    },
    thump: { from: 185, to: 76, fade: 0.135, grit: 2.7, drop: 0.022 },
    steel: [
      [1420, 1, 0.042],
      [2930, 0.75, 0.031],
      [4960, 0.4, 0.021],
    ],
    action: [
      [0.025, 'knock', 0.84],
      [0.075, 'knock', 1],
    ],
  },
  pump: {
    crack: { ms: 2.45, bite: 2900, fade: 0.11, push: 4.8 },
    body: {
      bands: [
        [105, 1.25],
        [225, 1.3],
        [385, 0.95],
        [850, 0.5],
      ],
      fade: 0.52,
      push: 4.2,
      close: [4800, 185],
    },
    thump: { from: 155, to: 54, fade: 0.43, grit: 3.6, drop: 0.045 },
    steel: [],
    action: [],
  },
  carbine: {
    crack: { ms: 0.38, bite: 4600, fade: 0.06, push: 5 },
    body: {
      bands: [
        [230, 1],
        [520, 0.7],
        [2700, 0.5],
      ],
      fade: 0.15,
      push: 3.2,
      close: [8200, 480],
    },
    thump: { from: 150, to: 62, fade: 0.17, grit: 2 },
    steel: [
      [1640, 0.8, 0.05],
      [2870, 1, 0.045],
      [4720, 0.5, 0.03],
    ],
    action: [
      [0.04, 'knock', 0.8],
      [0.05, 'spring', 0.75],
      [0.1, 'knock', 0.9],
    ],
  },
  smg: {
    crack: { ms: 0.5, bite: 1500, fade: 0.028, push: 2.6 },
    body: {
      bands: [
        [290, 1],
        [610, 0.75],
        [1250, 0.7],
      ],
      fade: 0.055,
      push: 2.2,
      close: [3800, 700],
    },
    thump: { from: 240, to: 178, fade: 0.05, grit: 1.2 },
    steel: [
      [690, 0.9, 0.03],
      [1180, 1, 0.028],
      [1930, 0.8, 0.025],
      [3140, 0.5, 0.018],
    ],
    action: [
      [0.03, 'knock', 1],
      [0.052, 'knock', 0.7],
    ],
  },
  lever: {
    crack: { ms: 0.8, bite: 3200, fade: 0.1, push: 5 },
    body: {
      bands: [
        [165, 1.2],
        [350, 0.7],
        [1180, 0.8],
      ],
      fade: 0.32,
      push: 3.4,
      close: [6400, 260],
    },
    thump: { from: 138, to: 55, fade: 0.31, grit: 1.5 },
    steel: [],
    action: [],
  },
  lmg: {
    crack: { ms: 1.2, bite: 2100, fade: 0.045, push: 4.4 },
    body: {
      bands: [
        [118, 1.4],
        [255, 1],
        [540, 0.55],
      ],
      fade: 0.13,
      push: 4,
      close: [3600, 300],
    },
    thump: { from: 116, to: 54, fade: 0.15, grit: 3.2 },
    steel: [
      [470, 1, 0.06],
      [1010, 0.9, 0.05],
      [1730, 0.7, 0.04],
      [3300, 0.35, 0.02],
    ],
    action: [
      [0.034, 'knock', 1],
      [0.05, 'belt', 0.8],
    ],
  },
  harpoon: {
    crack: { ms: 3.5, bite: 4200, fade: 0.2, push: 1.4 },
    body: {
      bands: [
        [208, 1],
        [415, 0.7],
        [930, 0.35],
      ],
      fade: 0.2,
      push: 1.5,
      close: [2600, 900],
    },
    thump: { from: 98, to: 58, fade: 0.2, grit: 0.8 },
    steel: [
      [612, 1, 0.16],
      [1231, 0.7, 0.12],
      [2510, 0.4, 0.07],
    ],
    action: [
      [0.03, 'air', 0.9],
      [0.06, 'knock', 0.9],
      [0.075, 'spring', 0.5],
    ],
  },
  flare: {
    crack: { ms: 4.2, bite: 650, fade: 0.1, push: 1.6 },
    body: {
      bands: [
        [232, 1.2],
        [478, 0.8],
        [715, 0.3],
      ],
      fade: 0.22,
      push: 1.7,
      close: [1300, 360],
    },
    thump: { from: 142, to: 66, fade: 0.17, grit: 1 },
    steel: [
      [840, 1, 0.07],
      [1490, 0.7, 0.05],
      [2600, 0.3, 0.03],
    ],
    action: [[0.07, 'knock', 0.6]],
  },
}

export const GUN_IDS = Object.keys(GUNS)

export const heavy = (id: string): number =>
  id === 'lmg' ? 1.55 : id === 'harpoon' || id === 'pump' ? 1.35 : id === 'sidearm' ? 0.85 : id === 'smg' ? 0.95 : 1.1
