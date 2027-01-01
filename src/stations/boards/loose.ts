import { clamp, jitter, noise } from '../build.ts'
import { At, type Plank } from './plank.ts'
import type { Window } from './window.ts'

const LOOSE = { much: [1, 1, 1, 0.42, 0.16, 0, 0], off: 0.075, low: [0.14, 0.27], out: [1, 0.8] }

export const slack = (k: Plank): number => LOOSE.much[k.loosenedAt]

const sag = (k: Plank) => slack(k) * (k.loosenedAt <= 2 ? 1 : 0.05)

const single = (k: Plank) => k.loosenedAt <= 2 && k.i === k.loosenedAt - 1

export const gapeOf = (k: Plank): number =>
  sag(k) * LOOSE.off * (single(k) ? LOOSE.out[k.i] : 0.9 + 0.1 * noise(k.i + k.long * 9))

export const hangOf = (k: Plank): number => sag(k) * (single(k) ? LOOSE.low[k.i] : 0.018)

export function shake(w: Window, but: Plank, much: number, left: number, now: number): void {
  for (const o of w.planks)
    if (o.state === At.On) {
      o.loosenedAt = Math.min(o.loosenedAt, left)
      if (o === but) continue
      const a = slack(o) * much
      o.gapeV += a * (0.7 + 0.6 * noise(o.i))
      o.hangV += a * jitter(o.i * 3 + o.beat + now) * 0.9
    }
}

export function swings(k: Plank, dt: number): void {
  const gape = gapeOf(k),
    hang = hangOf(k)
  if (Math.abs(gape - k.gape) + Math.abs(hang - k.hang) < 2e-4 && Math.abs(k.gapeV) + Math.abs(k.hangV) < 2e-3) {
    k.gape = gape
    k.hang = hang
    k.gapeV = k.hangV = 0
    return
  }
  k.gapeV += ((gape - k.gape) * 130 - k.gapeV * 7) * dt
  k.gape = clamp(k.gape + k.gapeV * dt, 0, LOOSE.off * 1.1)
  if (k.gape === 0) k.gapeV = 0
  k.hangV += ((hang - k.hang) * 38 - k.hangV * 2.6) * dt
  k.hang += k.hangV * dt
}
