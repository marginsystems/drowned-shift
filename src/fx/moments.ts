// When the game slows down for something the player did, how far and for how long. It counts real seconds, or slow motion would
// slow itself down, and only while the game is played. Nothing here reaches the simulation: it only gets its steps later.
import type { Events } from '../contract.ts'

export type Kind = Events['moment']['kind']
/** to: how slow. hold: real seconds at that. */
export const MOMENTS: Record<Kind, { to: number; hold: number }> = {
  combo: { to: 0.3, hold: 1 },
  multi: { to: 0.28, hold: 1.1 },
  close: { to: 0.25, hold: 0.7 },
  last: { to: 0.25, hold: 0.6 },
}
/** Real seconds. gap: from the start of one to the start of the next, so that it stays special. */
export const TIMES = { in: 0.1, out: 0.35, gap: 12 }
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

export interface Moments {
  /** Asks for a moment. False when there was one a short while ago. */
  start(kind: Kind): boolean
  /** Once per drawn frame while the game is played. dt in real seconds. */
  frame(dt: number): void
  /** Ends it at once. The next one still has to wait. */
  stop(): void
  reset(): void
  /** 1 is full speed. */
  readonly scale: number
  /** 0 nothing, 1 all the way in it. */
  readonly depth: number
}
export function createMoments(): Moments {
  let now: { to: number; hold: number } | null = null, at = 0, since = TIMES.gap, depth = 0
  return {
    start(kind) {
      if (since < TIMES.gap) return false
      now = MOMENTS[kind]; at = since = 0
      return true
    },
    frame(dt) {
      since += dt
      if (!now) return
      at += dt
      const end = TIMES.in + now.hold
      depth = at < end ? smooth(at / TIMES.in) : 1 - smooth((at - end) / TIMES.out)
      if (at >= end + TIMES.out) { now = null; depth = 0 }
    },
    stop() { now = null; depth = 0 },
    reset() { now = null; depth = 0; since = TIMES.gap },
    get scale() { return now ? 1 + (now.to - 1) * depth : 1 },
    get depth() { return depth },
  }
}
