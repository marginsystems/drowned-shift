import type { Ctx, Spot } from '../contract.ts'
import { clamp, mix } from './build.ts'

export const BALK = { first: 0.115, last: 0.2, again: 0.25, low: 0.35 } as const

const PULL = 81,
  DRAG = 5,
  PUSH = 9

export interface Balk {
  reset(): void
  step(dt: number): void

  give(t: number): number

  sway(part: number): number
}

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
