import * as THREE from 'three'
import { clamp, lerp, smooth } from '../player/spring.ts'

export type Mark = readonly [
  t: number,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  ex: number,
  ey: number,
  ez: number,
]
const N = 9

export const READY: Mark = [0, 0.22, -0.19, -0.42, -0.34, 0.63, -0.7, 0.75, -0.4, 0.45]

export const RAISED: Mark = [0, 0.235, -0.01, -0.38, 0.1, 0.93, 0.25, 0.75, -0.6, 0.35]

export const ACROSS: readonly Mark[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.07, 0.3, -0.01, -0.37, 0.4, 0.86, 0.2, 0.7, -0.6, 0.25],
  [0.115, 0.27, -0.06, -0.47, 0.42, 0.66, -0.62, 0.9, -0.2, 0.4],
  [0.155, 0.12, -0.13, -0.53, -0.05, 0.6, -0.8, 0.95, 0, 0.3],

  [0.2, -0.07, -0.21, -0.48, -0.65, 0.35, -0.68, 0.95, -0.22, 0.4],
  [0.28, -0.2, -0.35, -0.4, -0.8, -0.2, -0.5, 0.95, -0.05, 0.35],
  [0.38, -0.1, -0.42, -0.38, -0.55, 0.2, -0.8, 0.85, -0.3, 0.5],
  [0.62, ...tail(READY)],
]

export const BACK: readonly Mark[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.07, -0.17, -0.24, -0.38, -0.88, 0.1, -0.4, 0.2, -0.75, 0.65],
  [0.115, -0.1, -0.2, -0.47, -0.66, 0.38, -0.65, -0.35, -0.85, 0.4],
  [0.155, 0.05, -0.16, -0.53, -0.22, 0.68, -0.7, -0.62, -0.76, 0.2],
  [0.2, 0.27, -0.15, -0.5, 0, 0.75, -0.66, -0.65, -0.75, 0.15],
  [0.25, 0.44, -0.21, -0.4, 0.15, 0.8, -0.55, -0.5, -0.8, 0.3],
  [0.33, 0.5, -0.38, -0.34, 0.2, 0.8, -0.5, 0.2, -0.8, 0.5],
  [0.44, 0.36, -0.33, -0.38, -0.05, 0.78, -0.6, 0.65, -0.6, 0.45],
  [0.62, ...tail(READY)],
]

export const DOWN: readonly Mark[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.22, 0.23, 0.04, -0.36, 0.2, 0.85, 0.5, 0.7, -0.65, 0.4],
  [0.315, 0.24, 0.07, -0.34, 0.25, 0.8, 0.55, 0.7, -0.6, 0.45],
  [0.365, 0.2, 0.01, -0.46, 0.14, 0.92, -0.36, 0.8, -0.35, 0.45],
  [0.41, 0.13, -0.16, -0.54, -0.15, 0.62, -0.77, 0.85, -0.05, 0.5],
  [0.46, 0.03, -0.34, -0.49, -0.35, 0.25, -0.9, 0.8, 0.15, 0.55],
  [0.54, -0.04, -0.52, -0.42, -0.42, 0, -0.9, 0.75, 0.25, 0.6],
  [0.82, 0.13, -0.42, -0.4, -0.35, 0.4, -0.84, 0.75, -0.1, 0.6],
  [1.02, ...tail(READY)],
]
function tail([, ...way]: Mark) {
  return way
}

function along(marks: readonly Mark[], first: ArrayLike<number>, i: number, c: number, u: number, h: number): number {
  const last = marks.length - 1,
    at = (k: number) => (k <= 0 ? first[c] : marks[k][c + 1])
  const step = (k: number) => (k < 0 || k >= last ? 0 : (at(k + 1) - at(k)) / (marks[k + 1][0] - marks[k][0])),
    lean = (k: number) => {
      const p = step(k - 1),
        q = step(k)
      return p * q <= 0 ? 0 : (2 * p * q) / (p + q)
    }
  const u2 = u * u,
    u3 = u2 * u
  return (
    at(i) * (2 * u3 - 3 * u2 + 1) +
    at(i + 1) * (3 * u2 - 2 * u3) +
    h * (lean(i) * (u3 - 2 * u2 + u) + lean(i + 1) * (u3 - u2))
  )
}

export function follow(marks: readonly Mark[], first: ArrayLike<number>, t: number, out: Float64Array): Float64Array {
  const last = marks.length - 1
  let i = 0
  while (i < last - 1 && t > marks[i + 1][0]) i++
  const h = marks[i + 1][0] - marks[i][0],
    u = Math.min(1, Math.max(0, (t - marks[i][0]) / h))
  for (let c = 0; c < N; c++) out[c] = along(marks, first, i, c, u, h)
  return out
}
export function hold(m: Mark, out: Float64Array): Float64Array {
  for (let c = 0; c < N; c++) out[c] = m[c + 1]!
  return out
}

interface Timing {
  from: number
  to: number
  next: number
  all: number
}

export function simple(k: Timing, t: number, side: 1 | -1, from: number): number {
  return (
    lerp(from, side === 1 ? 1 : 0, smooth(clamp((t - k.from + 0.05) / (k.to - k.from + 0.08), 0, 1))) *
    (1 - smooth(clamp((t - k.next) / (k.all - k.next), 0, 1)))
  )
}
const back = new THREE.Vector3(),
  up = new THREE.Vector3(),
  side = new THREE.Vector3(),
  m4 = new THREE.Matrix4()

export function facing(w: ArrayLike<number>, out: THREE.Quaternion): THREE.Quaternion {
  back.set(-w[3], -w[4], -w[5]).normalize()
  up.set(w[6], w[7], w[8])
  up.addScaledVector(back, -up.dot(back)).normalize()
  return out.setFromRotationMatrix(m4.makeBasis(side.crossVectors(up, back), up, back))
}

export function bearing(w: ArrayLike<number>, far: number, wide: number): number {
  const l = Math.hypot(w[3], w[4], w[5]) || 1
  return Math.atan2((w[0] + (w[3] / l) * far) * wide, Math.max(0.02, -(w[2] + (w[5] / l) * far)))
}
