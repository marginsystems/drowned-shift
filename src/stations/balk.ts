// Somebody wants a thing and cannot pay for it. It gives a little and falls back twice, on the two knocks of the sound, and what hangs on it swings on.
// Only the picture moves: what is shut stays shut.
import type { Ctx, Spot } from '../contract.ts'
import { clamp, mix } from './build.ts'

/** Seconds: when it falls back for the first time and for the last. again: no second try before that, as with the sound. low: how high the second hop is. */
export const BALK = { first: 0.115, last: 0.2, again: 0.25, low: 0.35 } as const
/** The pendulum of what hangs there: how fast it swings and how soon it comes to rest. */
const PULL = 81,
  DRAG = 5,
  PUSH = 9

export interface Balk {
  reset(): void
  step(dt: number): void
  /** How far it has given way at the time t, from 0 to 1. */
  give(t: number): number
  /** How far what hangs has swung, from about -1 to 1, between the last two steps. */
  sway(part: number): number
}
/** hit: what else happens in the step in which somebody tries. */
export function balk(ctx: Ctx, spot: Spot, hit?: () => void): Balk {
  let at = -Infinity,
    a = 0,
    was = 0,
    v = 0
  ctx.bus.on('buy:refused', e => {
    if (e.reason === 'busy' || ctx.now - at < BALK.again || e.at.distanceToSquared(spot.position) > 1e-4) return
    at = ctx.now
    v = clamp(v + PUSH, -PUSH, PUSH)
    hit?.()
  })
  return {
    reset() {
      at = -Infinity
      a = was = v = 0
    },
    step(dt) {
      was = a
      if (!a && !v) return
      v -= (PULL * a + DRAG * v) * dt
      a += v * dt
      if (Math.abs(a) < 0.002 && Math.abs(v) < 0.02) a = v = 0
    },
    give(t) {
      const s = t - at
      if (!(s > 0 && s < BALK.last)) return 0
      return s < BALK.first
        ? Math.sin((Math.PI * s) / BALK.first)
        : BALK.low * Math.sin((Math.PI * (s - BALK.first)) / (BALK.last - BALK.first))
    },
    sway: part => mix(was, a, part),
  }
}
