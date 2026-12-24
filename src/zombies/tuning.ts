// Every number of the drowned in one place. Metres, seconds, radians.
import type { Gait } from '../contract.ts'

export const MAX = 24, SLOTS = 40 // up at once, and with the dead that still lie there
export const RADIUS = 0.27, HEIGHT = 1.6

/** Speeds that a gait aims at, how fast it turns, how long a board takes and a climb, the wind-up of a blow, and the clips it may use. */
export const GAITS: Record<Gait, { speed: [number, number]; turn: number; board: number; climb: number; windup: number; clips: string[] }> = {
  walk: { speed: [0.72, 1.02], turn: 2.6, board: 2.1, climb: 1.9, windup: 0.62, clips: ['walk_reach', 'walk_drag', 'walk_drag2', 'walk_limp'] },
  run: { speed: [2.3, 3.1], turn: 4.6, board: 1.45, climb: 1.35, windup: 0.5, clips: ['run_reach', 'run_limp', 'run_plain'] },
  sprint: { speed: [4.3, 5.0], turn: 6, board: 1.05, climb: 1.05, windup: 0.42, clips: ['sprint', 'run_low'] },
  crawl: { speed: [0.75, 1.0], turn: 2.2, board: 2.4, climb: 2.2, windup: 0.6, clips: ['crawl'] },
}
/** Each tide they are a little quicker, up to this much. */
export const QUICKER = { perTide: 0.015, most: 1.22 }
export const RATE: [number, number] = [0.7, 1.95] // how far a clip may be slowed or hurried

export const ATTACK = {
  start: 1.32, reach: 1.62, high: 1.3, angle: 1.0, pause: [0.5, 1.3] as [number, number],
  // No more than this many swing at once, and two blows never begin closer together than `apart`.
  atOnce: 3, apart: 0.3,
  lunge: { walk: 0.55, run: 1.5, sprint: 2.2, crawl: 0.5 } as Record<Gait, number>,
  // clip, moment of the blow in the clip, where the clip may be left
  blows: [{ clip: 'swipe', hit: 0.3, end: 1.15 }, { clip: 'slam', hit: 0.82, end: 1.45 }, { clip: 'hook', hit: 0.2, end: 0.46 }],
}
export const WINDOW = { front: 0.66, gap: 0.58, queue: 0.75, through: 1.55 }
export const RISE = { under: 1.95, seconds: [2.4, 3.6] as [number, number], stare: [0.3, 1.6] as [number, number] }
export const STUCK = { seconds: 6, moved: 0.6, seen: 9 }
export const APART = { body: 0.62, player: 0.62, push: 1.6 }
export const DEAD = { lie: 7, fade: 1.6 }
export const STAGGER = { share: 0.34, push: 3.2, again: 1.1 }
