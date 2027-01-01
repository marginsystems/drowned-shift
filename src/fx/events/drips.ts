import type { Ctx } from '../../contract.ts'
import { DROPS, type Look } from '../frame.ts'
import type { Chance } from './chance.ts'

export const CLEAR = 0.26

export const wetAt = (die: number, aspect: number): number => {
  const free = Math.min(CLEAR, aspect / 4)
  return (die < 0 ? -1 : 1) * (free + (Math.min(0.8, aspect / 2) - free) * Math.abs(die))
}

export interface Drips {
  wet(much: number): void
  frame(dt: number): void
  reset(): void
}

export function createDrips(ctx: Ctx, look: Look, { random, between, spread }: Chance): Drips {
  const drops = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, r: 0, run: 0, hold: 0 }))
  let wet = 0

  function land(n: number) {
    for (const d of drops) {
      if (n <= 0) return
      if (d.r <= 0) {
        n--
        d.x = wetAt(spread(1), ctx.camera.aspect)
        d.y = between(-0.1, 0.5)
        d.r = 0.012 + 0.04 * random() ** 2
        d.run = 0
        d.hold = between(0.1, 1.2)
      }
    }
  }

  return {
    wet(much) {
      wet = Math.min(1, wet + much)
    },
    frame(dt) {
      let n = 0
      if (ctx.quality === 'high' && dt > 0 && wet > 0 && random() < wet * dt * 5) {
        land(2)
        wet -= 0.12
      }
      if (wet < 0.02) wet = 0
      for (const d of drops) {
        if (d.r <= 0) continue
        if ((d.hold -= dt) < 0) {
          d.run = Math.min(d.run + dt * 0.9, 0.5) * (d.hold < -0.5 ? 0.2 : 1)
          d.y -= d.run * dt * (0.4 + d.r * 14)
          d.r -= dt * 0.006
          if (d.hold < -0.5) d.hold = between(0.05, 0.6)
        } else d.r -= dt * 0.0016
        if (d.r < 0.006 || d.y < -0.6) {
          d.r = 0
          continue
        }
        look.drops[n++].set(d.x, d.y, d.r, 1.15 + d.run * 1.6)
      }
      look.dropCount = n
    },
    reset() {
      wet = 0
      for (const d of drops) d.r = 0
    },
  }
}
