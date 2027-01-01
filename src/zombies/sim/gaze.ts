import * as THREE from 'three'
import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import { attend } from '../scare.ts'
import { FACE } from '../tuning.ts'
import { long, wrap } from '../turns.ts'
import type { SimCtx } from './context.ts'
import { Mode, type Drowned } from './drowned.ts'

const V = new THREE.Vector3()

function holdBack(z: Drowned, x: number, high: number, w: number, near: number, dt: number) {
  const wp = z.wp,
    head = B.head * 3,
    low = Math.max(FACE.low, Math.min(FACE.most, high - FACE.sight * long(x - wp[head], w - wp[head + 2]))),
    hold =
      smooth((low - wp[head + 1]) / 0.2) * smooth((wp[head + 2] - wp[B.pelvis * 3 + 2]) / 0.3) * near * FACE.back * dt
  z.fling[B.spine1 * 3] -= hold
  z.fling[B.spine2 * 3] -= hold
}

export function relax(z: Drowned, dt: number): void {
  const k = Math.max(0, 1 - 4 * dt)
  z.raise *= k
  z.across *= k
}

export function createGaze(ctx: SimCtx): (z: Drowned, s: number, co: number, dt: number) => void {
  return function gaze(z, s, co, dt) {
    const e = ctx.player.eye(V),
      watch = attend(
        z,
        e,
        long(e.x - z.position.x, e.z - z.position.z),
        ctx.now,
        z.mode === Mode.Attack || (z.hark === 2 && z.since >= z.until),
        dt,
      ),
      wx = e.x - z.position.x,
      wz = e.z - z.position.z,
      x = wx * co - wz * s,
      w = wx * s + wz * co,
      y = e.y - z.position.y - z.wp[B.head * 3 + 1],
      h = B.head * 4,
      q = z.wq
    const fx = 2 * (q[h] * q[h + 2] + q[h + 3] * q[h + 1]),
      fy = 2 * (q[h + 1] * q[h + 2] - q[h + 3] * q[h]),
      fz = 1 - 2 * (q[h] * q[h] + q[h + 1] * q[h + 1])
    let yaw = wrap(Math.atan2(x, w) - Math.atan2(fx, fz)),
      pitch = Math.asin(Math.max(-1, Math.min(1, fy))) - Math.atan2(y, long(x, w))
    if (Math.abs(Math.atan2(x, w)) > 1.9) yaw = 0

    const near =
        z.look *
        Math.max(z.hark === 2 ? 1 : watch, smooth((FACE.from - long(x, w)) / (FACE.from - FACE.full))) *
        (z.mode === Mode.Stagger ? 0.2 : 1),
      go = FACE.quick * near * dt,
      back = FACE.quick * 0.4 * (1 - near) * dt
    z.raise = Math.max(-FACE.up, Math.min(FACE.down, z.raise + pitch * go - z.raise * back))
    z.across = Math.max(-FACE.side, Math.min(FACE.side, z.across + yaw * go - z.across * back))
    if (z.mode === Mode.Attack && z.blows) holdBack(z, x, e.y - z.position.y, w, near, dt)

    const k = z.look * (z.mode === Mode.Attack ? 0.5 : 0.75),
      g = 26
    yaw = Math.max(-1.05, Math.min(1.05, yaw)) * k
    pitch = Math.max(-0.7, Math.min(0.7, pitch)) * k
    z.fling[B.head * 3 + 1] += yaw * g * 0.1
    z.fling[B.neck * 3 + 1] += yaw * g * 0.07
    z.fling[B.head * 3] += pitch * g * 0.09
    z.fling[B.neck * 3] += pitch * g * 0.06
  }
}
