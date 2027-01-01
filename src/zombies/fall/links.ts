import { P } from '../points.ts'
import { HEAVY } from './body.ts'
import { LINKS, type Build } from './build.ts'

export function links(x: Float32Array, build: Build, size: number, pinned: boolean, detached: number): void {
  for (let i = 0; i < LINKS.length; i++) {
    const l = LINKS[i],
      a = l[0] * 3,
      b = l[1] * 3,
      dx = x[b] - x[a],
      dy = x[b + 1] - x[a + 1],
      dz = x[b + 2] - x[a + 2],
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
      lo = build.low[i] * size,
      hi = build.high[i] * size
    if (d >= lo && d <= hi) continue
    let wa = 1 / HEAVY[l[0]],
      wb = 1 / HEAVY[l[1]]
    if (pinned) {
      if (l[0] === P.chest) wa = 0
      if (l[1] === P.chest) wb = 0
    }

    if (detached) {
      const offA = detached & (1 << l[0]),
        offB = detached & (1 << l[1])
      if (offA && !offB) wb = 0
      if (offB && !offA) wa = 0
    }
    const g = (d - (d < lo ? lo : hi)) / d / (wa + wb)
    x[a] += dx * g * wa
    x[a + 1] += dy * g * wa
    x[a + 2] += dz * g * wa
    x[b] -= dx * g * wb
    x[b + 1] -= dy * g * wb
    x[b + 2] -= dz * g * wb
  }
}
