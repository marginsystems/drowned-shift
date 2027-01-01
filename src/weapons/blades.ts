// The numbers of what cuts and has a slot of its own: the cleaver, machete and saw. table.ts has the guns, ARMS is all of them together.
import { GUNS, type Feel, type Gun } from './table.ts'

/** What a gun has and these have not: no sights, no rounds, no kick of a shot. */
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
  // One short, top-heavy cut. Less reach and fewer targets than the Kelpcutter.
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
  // For the weed on the slip. One sweep is for everybody who stands in it.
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
  // Built in the yard to cut hulls off the slip. Whoever is on the bar stays there until it is through. mag: a full tank.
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
/** Everything that can lie in a slot. */
export const ARMS: Record<string, Gun> = { ...GUNS, ...BLADES }

/** The machete. Seconds from the press. */
export const SWING = {
  /** From when to when the edge cuts, when the next one may begin, and when the arm is home again. */
  slash: { from: 0.1, to: 0.215, next: 0.4, all: 0.62 },
  /** From above. raised: so much of the way up is done already when it was held up there. */
  heavy: { from: 0.41, to: 0.47, next: 0.8, all: 1.02, raised: 0.22 },
  /** A press this long before it is free still counts. */
  early: 0.2,
  /** What the one from above does more, and how hard it pushes: whoever still lives goes down. */
  hard: 2.4,
  throws: 6.2,
  /** Who is up to `find` metres off brings the feet along, to `keep` metres and at most `step` of them. */
  find: 2.5,
  keep: 1.12,
  step: 1.25,
  dash: 0.12,
  /** Who the sweep can reach: metres from the eye along the floor, and radians beside the blade and above or below it. */
  reach: 1.55,
  pad: 0.12,
  high: 0.62,
  /** Seconds that everything stands still: for the first body, for each one behind it, and for one from above. */
  stop: 0.045,
  more: 0.022,
  crash: 0.085,
  /** So much slower the blade is for so many seconds while it goes through somebody. */
  drag: 0.3,
  sticks: 0.05,
} as const

/** A shorter step keeps the cleaver close. It hangs in the cut before the wrist pulls it free. */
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

/** The saw. */
export const SAW = {
  /** Seconds after it is up until the engine has caught. */
  catches: 0.3,
  /** How fast it gets up to speed and falls back, a second, and from where on it cuts. */
  up: 8,
  down: 3.6,
  cuts: 0.55,
  /** Hundredths of the tank a second with the trigger pulled, and so much more in a body. */
  burns: 2.3,
  bites: 1.5,
  /** Metres from the eye along the floor, radians to the side and up or down. A body on the bar is held between `near` and `far`, for so long after each tooth. */
  reach: 1.5,
  wide: 0.42,
  high: 0.7,
  near: 0.92,
  far: 1.16,
  holds: 0.16,
  /** Nobody is through before the chain has been in them for so many seconds, however little there is left of them: else the weak ones only vanish. */
  through: 0.28,
  /** The push forward: who it finds, how close it brings one, seconds of it, until the next one, and what its first bite does more. */
  find: 2.7,
  keep: 1.0,
  step: 1.5,
  dash: 0.14,
  lunge: 0.42,
  again: 1.1,
  first: 2.5,
  /** The chain, as tools/weapons/models/keelhauler.py has it: the middle of the bar, its two wheels, and how far the rivets are from them. */
  chain: { x: 0.012, y: -0.018, from: -0.235, to: -0.69, ride: 0.0365, links: 120 },
  /** Metres a second it runs at full speed. */
  speed: 9.5,
} as const
