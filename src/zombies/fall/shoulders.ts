import { P } from '../points.ts'
import { long, rotate } from '../turns.ts'
import { ARMS, type Fall } from './body.ts'
import type { Build } from './build.ts'
import { frame } from './frame.ts'

export const SHOULDER = { cone: 2.1, least: -1.8, most: 0.75, back: 8, share: 0.3, step: 0.06, elbow: 0.35, calm: 0.5 }

const CONE = Math.cos(SHOULDER.cone),
  MIDDLE = (SHOULDER.least + SHOULDER.most) / 2

const ribs = new Float32Array(4),
  rest = new Float32Array(3),
  hinge = new Float32Array(3)

export function shoulders(f: Fall, build: Build, first: boolean, eases: number): void {
  frame(f.x, P.armL, P.armR, P.chest, P.neck, ribs)
  for (let i = 0; i < 2; i++) shoulder(f, build.arms, i, first, eases)
}

function shoulder(f: Fall, r: Float32Array, i: number, first: boolean, eases: number) {
  const x = f.x,
    o = f.o,
    strain = f.strain,
    a = ARMS[i] * 3,
    e = a + 3,
    h = a + 6,
    side = i ? -1 : 1
  let ux = x[e] - x[a],
    uy = x[e + 1] - x[a + 1],
    uz = x[e + 2] - x[a + 2]
  const n = 1 / (long(ux, uy, uz) || 1)
  ux *= n
  uy *= n
  uz *= n
  rotate(ribs, 0, r[i * 6], r[i * 6 + 1], r[i * 6 + 2], rest, 0)
  const along = rest[0] * ux + rest[1] * uy + rest[2] * uz
  if (along < CONE) {
    const d = Math.min(0.02, ((CONE - along) * SHOULDER.share) / n)
    for (let k = 0; k < 3; k++) {
      const w = rest[k] * d
      x[e + k] += w
      x[h + k] += w
      o[e + k] += w * 0.7
      o[h + k] += w * 0.7
    }
  }
  const lx = x[h] - x[e],
    ly = x[h + 1] - x[e + 1],
    lz = x[h + 2] - x[e + 2],
    nx = uy * lz - uz * ly,
    ny = uz * lx - ux * lz,
    nz = ux * ly - uy * lx,
    bent = long(nx, ny, nz) / (long(lx, ly, lz) || 1)
  if (bent < 0.12) return

  rotate(ribs, 0, r[i * 6 + 3], r[i * 6 + 4], r[i * 6 + 5], hinge, 0)
  const s = (hinge[0] * ux + hinge[1] * uy + hinge[2] * uz) / Math.max(1e-3, 1 + along),
    ax = hinge[0] - (rest[0] + ux) * s,
    ay = hinge[1] - (rest[1] + uy) * s,
    az = hinge[2] - (rest[2] + uz) * s
  let by =
    Math.atan2(
      (ay * nz - az * ny) * ux + (az * nx - ax * nz) * uy + (ax * ny - ay * nx) * uz,
      ax * nx + ay * ny + az * nz,
    ) * side
  if (by > MIDDLE + Math.PI) by -= 2 * Math.PI
  else if (by < MIDDLE - Math.PI) by += 2 * Math.PI
  let over = Math.max(0, by - SHOULDER.most, SHOULDER.least - by)
  if (first) strain[i] = Math.min(over, Math.max(0, strain[i] - eases))
  over -= strain[i]
  if (over <= 0) return
  const t =
      side *
      Math.min(SHOULDER.step, over * SHOULDER.share) *
      Math.min(1, (bent - 0.12) / 0.28) *
      (by > MIDDLE ? -1 : 1),
    si = Math.sin(t),
    co = 1 - Math.cos(t),
    p = ux * lx + uy * ly + uz * lz
  lift(x, o, h, nx * si + (ux * p - lx) * co, ny * si + (uy * p - ly) * co, nz * si + (uz * p - lz) * co)
}

function lift(x: Float32Array, o: Float32Array, h: number, dx: number, dy: number, dz: number) {
  const a = 1 - SHOULDER.elbow,
    b = SHOULDER.elbow,
    c = SHOULDER.calm,
    e = h - 3
  x[h] += dx * a
  x[h + 1] += dy * a
  x[h + 2] += dz * a
  x[e] -= dx * b
  x[e + 1] -= dy * b
  x[e + 2] -= dz * b
  o[h] += dx * a * c
  o[h + 1] += dy * a * c
  o[h + 2] += dz * a * c
  o[e] -= dx * b * c
  o[e + 1] -= dy * b * c
  o[e + 2] -= dz * b * c
}
