// What makes them watch you: where the head looks, where the eyes look before the head gets there, and who may do what is rare.
import type * as THREE from 'three'
import { B, conj, long, rotate } from './motion.ts'
import { WATCH } from './tuning.ts'

export interface Watcher { seed: number; size: number; wq: Float32Array; wp: Float32Array; gaze: Float32Array; see: Float32Array }
/** A number from 0 to 1 that belongs to this one and to this question. It takes nothing from the dice of the run. */
export const luck = (z: { seed: number }, k: number) => z.seed * k % 1
const Q = new Float32Array(4), E = new Float32Array(3)

/** Moves the point its head looks at towards your eyes (e, which goes out as that point). Far away it lags, now and then it forgets you for a
 *  moment, and then it finds you again with a jerk. Close by it never loses you. Returns how hard the neck works at it, from 0 to 1. */
export function attend(z: Watcher, e: THREE.Vector3, d: number, now: number, fixed: boolean, dt: number) {
  const close = fixed ? 1 : Math.min(1, Math.max(0, (WATCH.lost - d) / (WATCH.lost - WATCH.close))), turn = (now / WATCH.every + z.seed * 37) % 1
  const lost = turn < WATCH.forgets, jerk = !lost && turn < WATCH.forgets + 0.09, rate = close >= 1 ? 1 : Math.min(1, dt * ((lost ? 0 : jerk ? WATCH.jerk : WATCH.lag) * (1 - close) + 40 * close)), s = z.see
  if (long(s[0] - e.x, s[1] - e.y, s[2] - e.z) > 6 && !lost) { s[0] = e.x; s[1] = e.y; s[2] = e.z }
  s[0] += (e.x - s[0]) * rate; s[1] += (e.y - s[1]) * rate; s[2] += (e.z - s[2]) * rate; e.set(s[0], s[1], s[2])
  return (jerk ? WATCH.hard : WATCH.much) * Math.min(1, Math.max(0, (WATCH.from - d) / 4))
}
/** The eyes have no weight: they are on you before the head is, and stay on you when it is not. Radians in the space of the head. */
export function eyes(z: Watcher, x: number, y: number, w: number, dt: number) {
  const h = B.head * 3; conj(z.wq, B.head * 4, Q, 0); rotate(Q, 0, x - z.wp[h], y - z.wp[h + 1], w - z.wp[h + 2], E, 0)
  const ahead = E[2] - WATCH.eye[1] * z.size, up = E[1] - WATCH.eye[0] * z.size, yaw = Math.atan2(E[0], ahead), behind = Math.abs(yaw) > WATCH.behind, k = Math.min(1, dt * WATCH.dart), g = z.gaze
  g[0] += ((behind ? 0 : Math.max(-WATCH.side, Math.min(WATCH.side, yaw))) - g[0]) * k; g[1] += ((behind ? 0 : Math.max(-WATCH.updown, Math.min(WATCH.updown, Math.atan2(up, long(E[0], ahead))))) - g[1]) * k
}
