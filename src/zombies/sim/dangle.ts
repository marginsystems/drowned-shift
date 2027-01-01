import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import { ARMS } from '../tuning.ts'
import { long, wrap } from '../turns.ts'
import { Mode, type Drowned } from './drowned.ts'

const jerk = (v: number) => Math.min(ARMS.most, Math.max(-ARMS.most, v))

export function dangle(z: Drowned, dt: number): void {
  const w = z.went,
    fresh = z.snap,
    vx = (z.position.x - w[0]) / dt,
    vz = (z.position.z - w[1]) / dt,
    vy = wrap(z.yaw - w[2]) / dt,
    ax = jerk(vx - w[3]),
    az = jerk(vz - w[4]),
    turned = jerk((vy - w[5]) * 0.2) / 0.2
  w[0] = z.position.x
  w[1] = z.position.z
  w[2] = z.yaw
  w[3] = fresh ? 0 : vx
  w[4] = fresh ? 0 : vz
  w[5] = fresh ? 0 : vy
  if (fresh || !z.alive || z.fall.on || z.perched) return
  const upright = smooth((z.wp[B.head * 3 + 1] - z.wp[1] - 0.25) / 0.2),
    much = ARMS.lag * (1 - z.hands) * (z.mode === Mode.Attack ? 0.35 : 1) * upright
  if (much <= 0) return
  throwArm(z, B.armL * 3, much, ax, az, turned)
  throwArm(z, B.armR * 3, much, ax, az, turned)
}

function throwArm(z: Drowned, b: number, much: number, ax: number, az: number, turned: number) {
  const a = z.yaw + Math.PI,
    s = Math.sin(a),
    co = Math.cos(a),
    h = b + 6,
    wp = z.wp,
    x = wp[h] - wp[b],
    y = wp[h + 1] - wp[b + 1],
    q = wp[h + 2] - wp[b + 2],
    l = long(x, y, q) || 1,
    sp = z.spring,
    out = long(sp[b], sp[b + 1], sp[b + 2]) / ARMS.far,
    free = (much * smooth((wp[h + 1] - z.position.y - 0.3) / 0.3)) / (1 + out * out),
    px = ax + turned * (wp[b + 2] - z.position.z),
    pz = az - turned * (wp[b] - z.position.x),
    tx = (-y * pz) / l,
    ty = (x * pz - q * px) / l,
    tz = (y * px) / l,
    fx = (tx * co - tz * s) * free,
    fz = (tx * s + tz * co) * free
  z.fling[b] += fx
  z.fling[b + 1] += ty * free
  z.fling[b + 2] += fz
  z.fling[b + 3] += Math.min(0, fx) * ARMS.whip
}
