import { P } from '../points.ts'
import { long } from '../turns.ts'
import type { Fall } from './body.ts'

export const SOLE = { most: 0.35 }

const ANKLES = [P.footL, P.footR],
  SURE = Math.cos(SOLE.most)

export function markSoles(f: Fall): void {
  const whole = f.sole * f.size * 0.95
  for (let i = 0; i < 2; i++) markSole(f.x, f.o, ANKLES[i] * 3, f.toes, i * 3, whole)
}

export function holdSoles(f: Fall): void {
  for (let i = 0; i < 2; i++) holdSole(f.x, f.o, ANKLES[i] * 3, f.toes, i * 3)
}

function markSole(x: Float32Array, o: Float32Array, a: number, was: Float32Array, k: number, whole: number) {
  const b = a + 3
  const ux = x[b] - x[a],
    uy = x[b + 1] - x[a + 1],
    uz = x[b + 2] - x[a + 2],
    flat = long(ux, uz, 0),
    m =
      flat > 0.01 && ux * ux + uy * uy + uz * uz < whole * whole * 0.9
        ? Math.min(0.15, Math.sqrt(Math.max(0, whole * whole - uy * uy)) / flat - 1)
        : 0
  if (m > 0) {
    x[b] += ux * m
    x[b + 2] += uz * m
    o[b] += ux * m
    o[b + 2] += uz * m
  }
  const l = long(x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]) || 1e-6
  was[k] = (x[b] - x[a]) / l
  was[k + 1] = (x[b + 1] - x[a + 1]) / l
  was[k + 2] = (x[b + 2] - x[a + 2]) / l
}

function holdSole(x: Float32Array, o: Float32Array, a: number, was: Float32Array, k: number) {
  const b = a + 3,
    l = long(x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]) || 1e-6,
    dx = (x[b] - x[a]) / l,
    dy = (x[b + 1] - x[a + 1]) / l,
    dz = (x[b + 2] - x[a + 2]) / l,
    cos = dx * was[k] + dy * was[k + 1] + dz * was[k + 2]
  if (cos > SURE) return
  let ex = dx - was[k] * cos,
    ey = dy - was[k + 1] * cos,
    ez = dz - was[k + 2] * cos
  const n = long(ex, ey, ez)
  if (n < 1e-6) {
    ex = 0
    ey = 1
    ez = 0
  } else {
    ex /= n
    ey /= n
    ez /= n
  }
  const s = Math.sin(SOLE.most) * l,
    c = SURE * l,
    tx = x[a] + was[k] * c + ex * s - x[b],
    ty = x[a + 1] + was[k + 1] * c + ey * s - x[b + 1],
    tz = x[a + 2] + was[k + 2] * c + ez * s - x[b + 2]
  x[b] += tx
  x[b + 1] += ty
  x[b + 2] += tz
  o[b] += tx * 0.3
  o[b + 1] += ty * 0.3
  o[b + 2] += tz * 0.3
}
