import { B, BONES } from '../bones.ts'
import type { Body, Rig } from '../motion.ts'
import { worn } from '../outfits.ts'
import { RIMS } from '../skin.ts'
import { long, nlerp, rotate } from '../turns.ts'
import { RIM } from './layout.ts'
import type { Shown } from './shown.ts'

const limbBones = [B.armL, B.foreL, B.armR, B.foreR, B.thighL, B.calfL, B.footL, B.thighR, B.calfR, B.footR]

const SUNK = 0.07,
  ROOT = new Float32Array(6),
  join = new Uint8Array(BONES)

function rim(
  d: Float32Array,
  at: number,
  z: Shown,
  alpha: number,
  rest: Float32Array,
  bone: number,
  mix: number,
  sign: number,
) {
  const b = bone * 3,
    scale = sign / (long(rest[b + 3] - rest[b], rest[b + 4] - rest[b + 1], rest[b + 5] - rest[b + 2]) || 1)
  d[at + 3] = 0
  d[at + 7] = bone
  for (let k = 0; k < 3; k++) {
    const j = b + k,
      step = rest[j + 3] - rest[j]
    d[at + k] = step * scale
    d[at + 3] -= d[at + k] * (rest[j] + step * mix)
    const old = z.pp[j] + (z.pp[j + 3] - z.pp[j]) * mix,
      now = z.wp[j] + (z.wp[j + 3] - z.wp[j]) * mix
    d[at + 4 + k] = old + (now - old) * alpha
  }
}

function rims(d: Float32Array, row: number, z: Shown, alpha: number, gore: boolean, rest: Float32Array) {
  let end = row + RIM * 4
  for (let i = 0; i < RIMS; i++) d[end + 8 * i + 7] = 0
  if (!gore || !z.stump) return
  if (z.cutFrom && z.cutBone) {
    rim(d, end, z, alpha, rest, z.cutBone, z.cutFrom, -1)
    end += 8
  }
  for (const b of limbBones)
    if (z.stump[b]) {
      rim(d, end, z, alpha, rest, b, z.stump[b], 1)
      end += 8
    }
}

function bones(
  d: Float32Array,
  row: number,
  z: Shown,
  alpha: number,
  gore: boolean,
  rest: Float32Array,
  par: Int8Array,
) {
  const sz = z.size,
    { build } = worn(z.body, z.outfit)
  const x0 = z.wp[0],
    y0 = z.wp[1],
    z0 = z.wp[2]
  let reach = 0
  for (let b = 0; b < BONES; b++) {
    const o = row + b * 8,
      q = b * 4,
      v = b * 3
    nlerp(z.pq, q, z.wq, q, alpha, d, o)
    const g = (gore ? sz * (1 - z.gone[b]) : sz) * build[b],
      qx = d[o],
      qy = d[o + 1],
      qz = d[o + 2],
      qw = d[o + 3],
      x = rest[v] * g,
      y = rest[v + 1] * g,
      w = rest[v + 2] * g,
      tx = 2 * (qy * w - qz * y),
      ty = 2 * (qz * x - qx * w),
      tz = 2 * (qx * y - qy * x)

    const up = par[b],
      j = (join[b] = g === 0 && up >= 0 && z.gone[up] ? join[up] : b) * 3
    let X = z.pp[j] + (z.wp[j] - z.pp[j]) * alpha,
      Y = z.pp[j + 1] + (z.wp[j + 1] - z.pp[j + 1]) * alpha,
      Z = z.pp[j + 2] + (z.wp[j + 2] - z.pp[j + 2]) * alpha
    if (g === 0 && par[j / 3] >= 0) {
      const parent = par[j / 3],
        k = parent * 3,
        dx = z.pp[k] + (z.wp[k] - z.pp[k]) * alpha - X,
        dy = z.pp[k + 1] + (z.wp[k + 1] - z.pp[k + 1]) * alpha - Y,
        dz = z.pp[k + 2] + (z.wp[k + 2] - z.pp[k + 2]) * alpha - Z
      const f = z.stump?.[parent] ? 1 - z.stump[parent] : Math.min(0.9, (SUNK * sz) / (long(dx, dy, dz) || 1))
      X += dx * f
      Y += dy * f
      Z += dz * f
    }
    d[o + 4] = X - (x + qw * tx + qy * tz - qz * ty)
    d[o + 5] = Y - (y + qw * ty + qz * tx - qx * tz)
    d[o + 6] = Z - (w + qw * tz + qx * ty - qy * tx)
    d[o + 7] = g
    reach = Math.max(reach, (X - x0) * (X - x0) + (Y - y0) * (Y - y0) + (Z - z0) * (Z - z0))
  }
  return reach
}

function hang(d: Float32Array, row: number, z: Shown, alpha: number, { swings }: Body) {
  if (!z.swings) {
    if (z.gone[B.pelvis]) for (let k = 0; k < swings.length; k++) d.copyWithin(row + (BONES + k) * 8, row, row + 8)
    return
  }
  for (let k = 0; k < swings.length; k++) {
    const h = swings[k],
      a = row + h.on * 8,
      o = row + (BONES + k) * 8,
      g = d[a + 7]
    d[o + 7] = g
    if (g === 0) {
      d[o + 3] = 1
      d[o] = d[o + 1] = d[o + 2] = 0
      for (let i = 4; i < 7; i++) d[o + i] = d[a + i]
      continue
    }
    nlerp(z.swings.pq, k * 4, z.swings.wq, k * 4, alpha, d, o)
    const x = h.at[0] * g,
      y = h.at[1] * g,
      w = h.at[2] * g
    rotate(d, a, x, y, w, ROOT, 0)
    rotate(d, o, x, y, w, ROOT, 3)
    for (let i = 0; i < 3; i++) d[o + 4 + i] = d[a + 4 + i] + ROOT[i] - ROOT[3 + i]
  }
}

export function palette(rig: Rig, z: Shown, alpha: number, gore: boolean, d: Float32Array, row: number): number {
  const body = rig.bodies[z.body]
  rims(d, row, z, alpha, gore, body.rest)
  const reach = bones(d, row, z, alpha, gore, body.rest, rig.parent)
  hang(d, row, z, alpha, body)
  return reach
}
