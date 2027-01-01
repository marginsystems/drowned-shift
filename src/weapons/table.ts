// The numbers of every weapon. stats is what the rest of the game sees, feel is how it behaves in the hand.
import type { WeaponStats } from '../contract.ts'

export type Reload =
  /** A magazine: out, in (the rounds move here and nowhere else), then an optional rack. Its duration is added to end. */
  | { kind: 'mag'; out: number; in: number; end: number; rack: number; alwaysRack?: boolean }
  /** One at a time. each repeats and moves one round; a shot stops it after any of them. */
  | { kind: 'single'; open: number; each: number; close: number }

/** A round that takes time to get there. Metres per second, and how fast it drops. */
export interface Flight {
  speed: number
  drop: number
  blast?: { radius: number; damage: number; self: number }
}

export interface Feel {
  reload: Reload
  /** Seconds to bring the sights up, to raise the gun and to put it away. */
  aim: number
  raise: number
  lower: number
  /** Seconds that the sights wait after a sprint. The shot waits for nothing. */
  wake: number
  /** Magnification when aimed. */
  zoom: number
  /** Walking speed with it in hand. */
  weight: number
  /** The kick, shot by shot, as shares of stats.recoil. After the last one it goes round from `loop`. Learnable on purpose. */
  pattern: readonly (readonly [pitch: number, yaw: number])[]
  loop: number
  /** How the aim comes back: it hangs for `hold` seconds after a shot and then falls by `rate`. High and it snaps, low and it sinks. */
  settle: { hold: number; rate: number }
  /** Seconds without a shot after which the pattern starts again. */
  calm: number
  /** Cone added by one shot, the most it can add, and how fast it goes away in a second. */
  bloom: number
  bloomMax: number
  bloomBack: number
  /** Metres per second given to what is hit. */
  push: number
  /** Share of the damage left at and after twice the range, and after each body it goes through. */
  far: number
  through: number
  /** Camera shake of a shot. */
  shake: number
  /** What a shot does to the eye besides: how much closer the picture jumps, as a share, and how far it tilts, now to one side and now to the other. */
  punch: number
  tilt: number
  /** A body that is hit gives some of that back: the same share, and seconds that the picture holds. `kill`: seconds for the shot that ends it. */
  bite: { punch: number; hold: number; kill: number }
  /** How much one shot heats the barrel, 0..1. That is what smokes afterwards. */
  heat: number
  /** The lever is worked this long after a shot. */
  cycle?: number
  flight?: Flight | undefined
  /** Of a gun that feeds itself: one shot in `odds` leaves its bolt caught half open. `clear`: seconds of the rack until the bolt has run home, `back`: until the
   *  hand is on the grip again. None: a hand feeds it, and it never jams. */
  jam?: { odds: number; clear: number; back: number }
}
/** So many shots of a run come before the first magazine that may jam: nobody should meet that before they know the gun. */
export const TRUST = 30
export interface Gun {
  stats: WeaponStats
  feel: Feel
}

export const GUNS: Record<string, Gun> = {
  // What the night watchman hands over with the keys. Quick, honest, a head shot kills on the first tide.
  sidearm: {
    stats: {
      id: 'sidearm',
      name: 'Tallyman',
      kind: 'pistol',
      damage: 34,
      head: 2.8,
      pellets: 1,
      rpm: 400,
      auto: false,
      mag: 9,
      reserve: 72,
      reload: 1.65,
      range: 22,
      pierce: 1,
      spread: 0.014,
      aimSpread: 0.0012,
      recoil: { pitch: 0.042, yaw: 0.007 },
      cost: 500,
      ammoCost: 250,
      crateOdds: 0,
    },
    feel: {
      reload: { kind: 'mag', out: 0.3, in: 0.82, end: 1.22, rack: 0.43, alwaysRack: true },
      aim: 0.13,
      wake: 0.03,
      raise: 0.24,
      lower: 0.13,
      zoom: 1.18,
      weight: 1,
      // Twice the rise, then recover quickly enough to reacquire the head at 400 rpm.
      pattern: [
        [1, 0.2],
        [0.95, -0.5],
        [1.05, 0.6],
        [1, -0.2],
        [1, 0.5],
        [0.95, -0.4],
      ],
      loop: 2,
      settle: { hold: 0.046, rate: 32 },
      calm: 0.35,
      bloom: 0.011,
      bloomMax: 0.032,
      bloomBack: 0.12,
      push: 3.45,
      far: 0.55,
      through: 0.6,
      shake: 0.006,
      punch: 0.027,
      tilt: 0.011,
      bite: { punch: 0.009, hold: 0.014, kill: 0.056 },
      heat: 0.21,
      jam: { odds: 200, clear: 0.36, back: 0.18 },
    },
  },
  // Meant for the gulls on the drying racks. The old rack key stays the same. Left barrel, then right.
  pump: {
    stats: {
      id: 'pump',
      name: 'Gullscare',
      kind: 'shotgun',
      damage: 20,
      head: 1.6,
      pellets: 10,
      rpm: 180,
      auto: false,
      mag: 2,
      reserve: 42,
      reload: 2.5,
      range: 7,
      pierce: 2,
      spread: 0.085,
      aimSpread: 0.055,
      recoil: { pitch: 0.118, yaw: 0.022 },
      cost: 700,
      ammoCost: 350,
      crateOdds: 2,
    },
    feel: {
      reload: { kind: 'single', open: 0.58, each: 0.72, close: 0.48 },
      aim: 0.2,
      wake: 0.08,
      raise: 0.38,
      lower: 0.18,
      zoom: 1.15,
      weight: 0.96,
      pattern: [
        [1, -0.5],
        [1, 0.5],
      ],
      loop: 0,
      settle: { hold: 0.13, rate: 4.4 },
      calm: 1.4,
      bloom: 0,
      bloomMax: 0,
      bloomBack: 0.2,
      push: 8.5,
      far: 0.16,
      through: 0.45,
      shake: 0.026,
      punch: 0.05,
      tilt: 0.03,
      bite: { punch: 0.012, hold: 0.026, kill: 0.075 },
      heat: 0.85,
    },
  },
  // Straight and calm. Rewards a finger that keeps time.
  carbine: {
    stats: {
      id: 'carbine',
      name: 'Breakwater',
      kind: 'rifle',
      damage: 68,
      head: 2.4,
      pellets: 1,
      rpm: 390,
      auto: false,
      mag: 15,
      reserve: 120,
      reload: 1.9,
      range: 42,
      pierce: 2,
      spread: 0.022,
      aimSpread: 0.0005,
      recoil: { pitch: 0.022, yaw: 0.005 },
      cost: 1200,
      ammoCost: 600,
      crateOdds: 2,
    },
    feel: {
      reload: { kind: 'mag', out: 0.48, in: 1.42, end: 1.9, rack: 0.42 },
      aim: 0.19,
      wake: 0.07,
      raise: 0.34,
      lower: 0.17,
      zoom: 1.4,
      weight: 0.97,
      pattern: [
        [1, 0.3],
        [0.9, 0.4],
        [1, -0.6],
        [0.9, -0.5],
        [1.05, 0.4],
        [0.9, 0.2],
      ],
      loop: 2,
      settle: { hold: 0.02, rate: 21 },
      calm: 0.4,
      bloom: 0.007,
      bloomMax: 0.024,
      bloomBack: 0.09,
      push: 3.6,
      far: 0.7,
      through: 0.65,
      shake: 0.006,
      punch: 0.019,
      tilt: 0.006,
      bite: { punch: 0.006, hold: 0, kill: 0.05 },
      heat: 0.2,
      jam: { odds: 200, clear: 0.42, back: 0.2 },
    },
  },
  // Small rounds, very many. Climbs for six shots, then walks to the right and back.
  smg: {
    stats: {
      id: 'smg',
      name: 'Netmender',
      kind: 'smg',
      damage: 24,
      head: 2,
      pellets: 1,
      rpm: 840,
      auto: true,
      mag: 34,
      reserve: 204,
      reload: 1.75,
      range: 13,
      pierce: 1,
      spread: 0.027,
      aimSpread: 0.007,
      recoil: { pitch: 0.013, yaw: 0.0085 },
      cost: 1000,
      ammoCost: 500,
      crateOdds: 3,
    },
    feel: {
      reload: { kind: 'mag', out: 0.47, in: 1, end: 1.75, rack: 0.36 },
      aim: 0.15,
      wake: 0.05,
      raise: 0.27,
      lower: 0.14,
      zoom: 1.2,
      weight: 1,
      pattern: [
        [1.5, 0],
        [1.3, 0.1],
        [1.15, -0.1],
        [1, 0.25],
        [0.95, 0.4],
        [0.8, 0.6],
        [0.5, 1],
        [0.4, 1.1],
        [0.35, 1],
        [0.4, 0.6],
        [0.45, -0.3],
        [0.4, -0.9],
        [0.35, -1.2],
        [0.4, -1.1],
        [0.45, -0.7],
        [0.4, 0.2],
      ],
      loop: 6,
      settle: { hold: 0.09, rate: 8 },
      calm: 0.35,
      bloom: 0.0035,
      bloomMax: 0.026,
      bloomBack: 0.1,
      push: 1.2,
      far: 0.45,
      through: 0.6,
      shake: 0.0045,
      punch: 0.0065,
      tilt: 0.0045,
      bite: { punch: 0.0025, hold: 0, kill: 0.034 },
      heat: 0.09,
      jam: { odds: 200, clear: 0.38, back: 0.19 },
    },
  },
  // One round, one body, or two in a row. Everything about it is slow except what it does.
  lever: {
    stats: {
      id: 'lever',
      name: 'Longshoreman',
      kind: 'rifle',
      damage: 150,
      head: 2.6,
      pellets: 1,
      rpm: 76,
      auto: false,
      mag: 7,
      reserve: 42,
      reload: 3.66,
      range: 50,
      pierce: 2,
      spread: 0.034,
      aimSpread: 0.0002,
      recoil: { pitch: 0.058, yaw: 0.013 },
      cost: 500,
      ammoCost: 250,
      crateOdds: 3,
    },
    feel: {
      reload: { kind: 'single', open: 0.3, each: 0.42, close: 0.42 },
      aim: 0.22,
      wake: 0.09,
      raise: 0.36,
      lower: 0.18,
      zoom: 1.55,
      weight: 0.95,
      pattern: [
        [1, 0.6],
        [1, 0.4],
      ],
      loop: 0,
      settle: { hold: 0.16, rate: 6 },
      calm: 1.5,
      bloom: 0,
      bloomMax: 0,
      bloomBack: 0.2,
      push: 7,
      far: 0.8,
      through: 0.8,
      shake: 0.013,
      punch: 0.03,
      tilt: 0.011,
      bite: { punch: 0.014, hold: 0.026, kill: 0.08 },
      heat: 0.5,
      cycle: 0.24,
    },
  },
  // Off the harbour defence boat. Heavy to lift and to turn. Throws up for four shots, then sits down and hums.
  lmg: {
    stats: {
      id: 'lmg',
      name: 'Foghorn',
      kind: 'heavy',
      damage: 54,
      head: 1.8,
      pellets: 1,
      rpm: 560,
      auto: true,
      mag: 90,
      reserve: 270,
      reload: 4.4,
      range: 34,
      pierce: 2,
      spread: 0.048,
      aimSpread: 0.0055,
      recoil: { pitch: 0.018, yaw: 0.009 },
      cost: 1800,
      ammoCost: 900,
      crateOdds: 2,
    },
    feel: {
      reload: { kind: 'mag', out: 1.55, in: 3.1, end: 4.4, rack: 0.55 },
      aim: 0.33,
      wake: 0.16,
      raise: 0.62,
      lower: 0.28,
      zoom: 1.3,
      weight: 0.82,
      pattern: [
        [1.9, 0.3],
        [1.6, -0.3],
        [1.3, 0.5],
        [1, -0.4],
        [0.55, -0.7],
        [0.45, -0.4],
        [0.5, 0.5],
        [0.45, 0.9],
        [0.5, 0.4],
        [0.45, -0.5],
      ],
      loop: 4,
      settle: { hold: 0.2, rate: 5 },
      calm: 0.35,
      bloom: 0.003,
      bloomMax: 0.018,
      bloomBack: 0.05,
      push: 3.4,
      far: 0.65,
      through: 0.7,
      shake: 0.009,
      punch: 0.011,
      tilt: 0.008,
      bite: { punch: 0.004, hold: 0, kill: 0.04 },
      heat: 0.12,
      jam: { odds: 200, clear: 0.48, back: 0.24 },
    },
  },
  // For seals, once. A bolt as long as an arm that goes through whoever stands in line and nails the last one down.
  harpoon: {
    stats: {
      id: 'harpoon',
      name: 'Gaffer',
      kind: 'special',
      damage: 900,
      head: 1.5,
      pellets: 1,
      rpm: 90,
      auto: false,
      mag: 1,
      reserve: 16,
      reload: 1.5,
      range: 40,
      pierce: 6,
      spread: 0.012,
      aimSpread: 0,
      recoil: { pitch: 0.036, yaw: 0.004 },
      cost: 1800,
      ammoCost: 900,
      crateOdds: 1.5,
    },
    feel: {
      reload: { kind: 'mag', out: 0.2, in: 1.2, end: 1.5, rack: 0.12 },
      aim: 0.24,
      wake: 0.11,
      raise: 0.42,
      lower: 0.2,
      zoom: 1.35,
      weight: 0.93,
      pattern: [[1, 1]],
      loop: 0,
      settle: { hold: 0.05, rate: 7 },
      calm: 1,
      bloom: 0,
      bloomMax: 0,
      bloomBack: 0.2,
      push: 10,
      far: 0.9,
      through: 0.85,
      shake: 0.009,
      punch: 0.028,
      tilt: 0.009,
      bite: { punch: 0.012, hold: 0.03, kill: 0.085 },
      heat: 0,
      flight: { speed: 62, drop: 5 },
    },
  },
  // Says that somebody is still alive in here. Also a very good way to clear a doorway.
  flare: {
    stats: {
      id: 'flare',
      name: 'Distress Call',
      kind: 'special',
      damage: 120,
      head: 1.5,
      pellets: 1,
      rpm: 90,
      auto: false,
      mag: 1,
      reserve: 18,
      reload: 1.45,
      range: 40,
      pierce: 1,
      spread: 0.02,
      aimSpread: 0.004,
      recoil: { pitch: 0.05, yaw: 0.01 },
      cost: 1800,
      ammoCost: 900,
      crateOdds: 1.5,
    },
    // The sights bring nothing closer: the reload takes them down while the room is still red, and every pit in the rust of the boiler would jump
    // across its neighbour, there and back.
    feel: {
      reload: { kind: 'mag', out: 0.55, in: 0.86, end: 1.45, rack: 0 },
      aim: 0.17,
      wake: 0.05,
      raise: 0.28,
      lower: 0.15,
      zoom: 1,
      weight: 1,
      pattern: [[1, -0.6]],
      loop: 0,
      settle: { hold: 0.12, rate: 6 },
      calm: 1.5,
      bloom: 0,
      bloomMax: 0,
      bloomBack: 0.2,
      push: 4,
      far: 1,
      through: 1,
      shake: 0.009,
      punch: 0.018,
      tilt: 0.01,
      bite: { punch: 0, hold: 0, kill: 0.07 },
      heat: 0.75,
      flight: { speed: 33, drop: 7, blast: { radius: 3.4, damage: 700, self: 30 } },
    },
  },
}

/**
 * The gutting knife. All lengths go along the floor, from the eye to the middle of a body, and all angles from the middle of the view.
 * The arm is out after `hit` seconds and cuts what stands within `reach`, as far as the blade is seen to go, and for `late` seconds more what walks into it.
 * A body further off is met by a lunge that ends at `keep`: from `find` away if it is within `cone`, from `beside` out to the edge of `wide`.
 * `high` is how far above or below the view a body may be.
 * A hit holds the blade in the body for `stick` seconds and the world for `stop`.
 */
export const KNIFE = {
  damage: 160,
  push: 3.2,
  find: 2.5,
  cone: 0.5,
  beside: 1.9,
  reach: 1.25,
  wide: 0.75,
  high: 0.75,
  keep: 0.95,
  lunge: 1.55,
  dash: 0.13,
  hit: 0.13,
  late: 0.07,
  stick: 0.09,
  stop: 0.05,
  ready: 0.42,
  all: 0.56,
}

/** The Tallyman needs the slide stroke even on a partial reload. Keep the actual starting ammo separate. */
export function needsRack(r: Reload, empty: boolean): boolean {
  return r.kind === 'mag' && (empty || !!r.alwaysRack)
}

/** Seconds for the whole reload, including the return to the firing grip. */
export function reloadTime(gun: Gun, empty: boolean, missing = 1): number {
  const r = gun.feel.reload
  return r.kind === 'mag' ? r.end + (needsRack(r, empty) ? r.rack : 0) : r.open + r.each * missing + r.close
}
