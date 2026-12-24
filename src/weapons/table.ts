// The numbers of every weapon. stats is what the rest of the game sees, feel is how it behaves in the hand.
import type { WeaponStats } from '../contract.ts'

export type Reload =
  /** A magazine: out, in (the rounds move here and nowhere else), and rack when the gun was empty. */
  | { kind: 'mag'; out: number; in: number; end: number; rack: number }
  /** One at a time. each repeats and moves one round; a shot stops it after any of them. */
  | { kind: 'single'; open: number; each: number; close: number }

export interface Feel {
  reload: Reload
  /** Seconds to bring the sights up, to raise the gun and to put it away. */
  aim: number; raise: number; lower: number
  /** Magnification when aimed. */
  zoom: number
  /** Walking speed with it in hand. */
  weight: number
  /** The kick, shot by shot, as shares of stats.recoil. After the last one it goes round from `loop`. Learnable on purpose. */
  pattern: [pitch: number, yaw: number][]; loop: number
  /** Seconds without a shot after which the pattern starts again. */
  calm: number
  /** Cone added by one shot, the most it can add, and how fast it goes away. */
  bloom: number; bloomMax: number; bloomBack: number
  /** Metres per second given to what is hit. */
  push: number
  /** Share of the damage left at and after twice the range, and after each body it goes through. */
  far: number; through: number
  /** Camera shake of a shot. */
  shake: number
}
export interface Gun { stats: WeaponStats; feel: Feel }

export const GUNS: Record<string, Gun> = {
  // What the night watchman hands over with the keys.
  sidearm: {
    stats: {
      id: 'sidearm', name: 'Tallyman', kind: 'pistol', damage: 34, head: 2.8, pellets: 1, rpm: 400, auto: false,
      mag: 9, reserve: 72, reload: 1.35, range: 22, pierce: 1, spread: 0.014, aimSpread: 0.0012,
      recoil: { pitch: 0.021, yaw: 0.006 }, cost: 500, ammoCost: 250, crateOdds: 0,
    },
    feel: {
      reload: { kind: 'mag', out: 0.3, in: 0.85, end: 1.35, rack: 0.3 }, aim: 0.13, raise: 0.24, lower: 0.13, zoom: 1.18, weight: 1,
      pattern: [[1, 0.2], [0.95, -0.5], [1.05, 0.6], [1, -0.2]], loop: 0, calm: 0.35, bloom: 0.011, bloomMax: 0.032, bloomBack: 0.12,
      push: 2.2, far: 0.55, through: 0.6, shake: 0.004,
    },
  },
}

/** Seconds from the start of a reload until the gun can fire, for a gun that is empty. */
export function reloadTime(gun: Gun, empty: boolean, missing = 1): number {
  const r = gun.feel.reload
  return r.kind === 'mag' ? r.end + (empty ? r.rack : 0) : r.open + r.each * missing + r.close
}
