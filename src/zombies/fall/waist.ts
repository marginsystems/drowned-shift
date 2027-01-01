import { P } from '../points.ts'
import { arc, long, rotate } from '../turns.ts'

export const WAIST = { most: 0.85, back: 2.5, share: 0.3, arch: 0.5 }

const back = new Float32Array(9),
  mid = new Float32Array(3),
  Q = new Float32Array(4),
  TOP = [P.neck, P.armL, P.armR]

export function wrung(x: Float32Array): number {
  const l = P.thighL * 3,
    r = P.thighR * 3,
    a = P.armL * 3,
    b = P.armR * 3
  for (let k = 0; k < 3; k++) {
    back[k] = x[3 + k] - (x[l + k] + x[r + k]) / 2
    back[3 + k] = x[6 + k] - x[3 + k]
  }
  const low = 1 / (long(back[0], back[1], back[2]) || 1)
  for (let k = 0; k < 3; k++) back[k] *= low
  const high = 1 / (long(back[3], back[4], back[5]) || 1)
  for (let k = 0; k < 3; k++) back[3 + k] *= high
  arc(back[0], back[1], back[2], back[3], back[4], back[5], Q, 0)
  rotate(Q, 0, x[l] - x[r], x[l + 1] - x[r + 1], x[l + 2] - x[r + 2], back, 6)
  const ux = back[3],
    uy = back[4],
    uz = back[5],
    rx = x[a] - x[b],
    ry = x[a + 1] - x[b + 1],
    rz = x[a + 2] - x[b + 2],
    hx = back[6],
    hy = back[7],
    hz = back[8],
    hu = hx * ux + hy * uy + hz * uz,
    ru = rx * ux + ry * uy + rz * uz
  return Math.atan2(
    (hy * rz - hz * ry) * ux + (hz * rx - hx * rz) * uy + (hx * ry - hy * rx) * uz,
    hx * rx + hy * ry + hz * rz - hu * ru,
  )
}

export function waist(x: Float32Array, most: number, pinned: boolean): void {
  const by = wrung(x),
    l = P.thighL * 3,
    r = P.thighR * 3
  arch(x, pinned)
  const over = Math.abs(by) - most
  if (!(over > 0)) return
  const t = Math.sign(by) * Math.min(0.25, over * WAIST.share)
  spin(x, P.armL * 3, 3, 3, -t * 0.55)
  spin(x, P.armR * 3, 3, 3, -t * 0.55)
  const half = t * 0.45,
    cx = (x[l] + x[r]) / 2,
    cy = (x[l + 1] + x[r + 1]) / 2,
    cz = (x[l + 2] + x[r + 2]) / 2
  mid[0] = cx
  mid[1] = cy
  mid[2] = cz
  spin(x, l, 0, -1, half)
  spin(x, r, 0, -1, half)
  spin(x, 0, 0, -1, half)
}

function arch(x: Float32Array, pinned: boolean) {
  const l = P.thighL * 3,
    r = P.thighR * 3,
    sx = x[l] - x[r],
    sy = x[l + 1] - x[r + 1],
    sz = x[l + 2] - x[r + 2]
  let fx = sy * back[2] - sz * back[1],
    fy = sz * back[0] - sx * back[2],
    fz = sx * back[1] - sy * back[0]
  const n = 1 / (long(fx, fy, fz) || 1)
  fx *= n
  fy *= n
  fz *= n
  const over =
    -Math.atan2(back[3] * fx + back[4] * fy + back[5] * fz, back[3] * back[0] + back[4] * back[1] + back[5] * back[2]) -
    WAIST.arch
  if (!(over > 0)) return
  const d = Math.min(0.25, over * WAIST.share) * 0.12
  for (let k = 0; k < 3; k++) {
    const i = TOP[k] * 3
    x[i] += fx * d
    x[i + 1] += fy * d
    x[i + 2] += fz * d
  }
  if (!pinned) {
    x[3] -= fx * d
    x[4] -= fy * d
    x[5] -= fz * d
  }
}

function spin(x: Float32Array, i: number, u: number, c: number, t: number) {
  const ux = back[u],
    uy = back[u + 1],
    uz = back[u + 2],
    dx = x[i] - (c < 0 ? mid[0] : x[c]),
    dy = x[i + 1] - (c < 0 ? mid[1] : x[c + 1]),
    dz = x[i + 2] - (c < 0 ? mid[2] : x[c + 2])
  x[i] += (uy * dz - uz * dy) * t
  x[i + 1] += (uz * dx - ux * dz) * t
  x[i + 2] += (ux * dy - uy * dx) * t
}
