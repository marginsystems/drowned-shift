// What makes them watch you: where the head looks, where the eyes look before the head gets there, and who may do what is rare.
import type * as THREE from 'three'
import type { Fall } from './fall.ts'
import { arc, B, conj, long, mul, rotate, turn } from './motion.ts'
import { CORPSE, WATCH } from './tuning.ts'

export interface Watcher {
  seed: number
  size: number
  wq: Float32Array
  wp: Float32Array
  gaze: Float32Array
  see: Float32Array
}
/** A number from 0 to 1 that belongs to this one and to this question. It takes nothing from the dice of the run. */
export const luck = (z: { seed: number }, k: number) => (z.seed * k) % 1
const Q = new Float32Array(8),
  E = new Float32Array(3)

/** Moves the point its head looks at towards your eyes (e, which goes out as that point). Far away it lags, now and then it forgets you for a
 *  moment, and then it finds you again with a jerk. Close by it never loses you. Returns how hard the neck works at it, from 0 to 1. */
export function attend(z: Watcher, e: THREE.Vector3, d: number, now: number, fixed: boolean, dt: number) {
  const close = fixed ? 1 : Math.min(1, Math.max(0, (WATCH.lost - d) / (WATCH.lost - WATCH.close))),
    turn = (now / WATCH.every + z.seed * 37) % 1
  const lost = turn < WATCH.forgets,
    jerk = !lost && turn < WATCH.forgets + 0.09,
    rate = close >= 1 ? 1 : Math.min(1, dt * ((lost ? 0 : jerk ? WATCH.jerk : WATCH.lag) * (1 - close) + 40 * close)),
    s = z.see
  if (long(s[0] - e.x, s[1] - e.y, s[2] - e.z) > 6 && !lost) {
    s[0] = e.x
    s[1] = e.y
    s[2] = e.z
  }
  s[0] += (e.x - s[0]) * rate
  s[1] += (e.y - s[1]) * rate
  s[2] += (e.z - s[2]) * rate
  e.set(s[0], s[1], s[2])
  return (jerk ? WATCH.hard : WATCH.much) * Math.min(1, Math.max(0, (WATCH.from - d) / 4))
}
/** The eyes have no weight: they are on you before the head is, and stay on you when it is not. Radians in the space of the head. */
export function eyes(z: Watcher, x: number, y: number, w: number, dt: number) {
  const h = B.head * 3
  conj(z.wq, B.head * 4, Q, 0)
  rotate(Q, 0, x - z.wp[h], y - z.wp[h + 1], w - z.wp[h + 2], E, 0)
  const ahead = E[2] - WATCH.eye[1] * z.size,
    up = E[1] - WATCH.eye[0] * z.size,
    yaw = Math.atan2(E[0], ahead),
    behind = Math.abs(yaw) > WATCH.behind,
    k = Math.min(1, dt * WATCH.dart),
    g = z.gaze
  g[0] += ((behind ? 0 : Math.max(-WATCH.side, Math.min(WATCH.side, yaw))) - g[0]) * k
  g[1] += ((behind ? 0 : Math.max(-WATCH.updown, Math.min(WATCH.updown, Math.atan2(up, long(E[0], ahead))))) - g[1]) * k
}
/** One on the floor props itself up: chest, neck and crown (points 1, 2 and 3 of the fall) rise over it, slowly, and it holds them there. */
export function prop(f: Fall, dt: number) {
  for (let i = 1; i < 4; i++) {
    const k = i * 3 + 1,
      by = f.floor[i] + CORPSE.prop[i - 1] * f.size - f.x[k]
    if (by > 0) {
      f.x[k] += Math.min(1.1 * dt, by * 7 * dt)
      f.o[k] = f.x[k]
    }
  }
}
/** Its face turns to a point in the world, as far as a neck goes and a bit further, and its mouth opens. For one that the fall has posed: head and jaw only. */
export function rouse(wq: Float32Array, wp: Float32Array, x: number, y: number, w: number, much: number) {
  const h = B.head * 4,
    p = B.head * 3,
    j = B.jaw * 4,
    v = B.jaw * 3,
    l = long(x - wp[p], y - wp[p + 1], w - wp[p + 2]) || 1
  rotate(wq, h, 0, 0, 1, E, 0)
  arc(E[0], E[1], E[2], (x - wp[p]) / l, (y - wp[p + 1]) / l, (w - wp[p + 2]) / l, Q, 0)
  const s = long(Q[0], Q[1], Q[2])
  if (s < 1e-4) return
  const a = (Math.min(CORPSE.face, 2 * Math.atan2(s, Q[3])) * much) / s
  turn(Q[0] * a, Q[1] * a, Q[2] * a, Q, 0)
  mul(Q, 0, wq, h, wq, h)
  mul(Q, 0, wq, j, wq, j)
  rotate(Q, 0, wp[v] - wp[p], wp[v + 1] - wp[p + 1], wp[v + 2] - wp[p + 2], E, 0)
  wp[v] = wp[p] + E[0]
  wp[v + 1] = wp[p + 1] + E[1]
  wp[v + 2] = wp[p + 2] + E[2]
  turn(CORPSE.mouth * much, 0, 0, Q, 4)
  mul(wq, j, Q, 4, wq, j)
}
