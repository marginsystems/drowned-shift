// The way of the machete through a blow. Each mark says where the hand is before the eye, which way the blade points and where the elbow is from there: that is
// what one sees and can write down, where three angles would say nothing. The edge looks away from the elbow, as it does in every hand that holds one, and so
// it leads. All of it goes through the marks without a stop.
import * as THREE from 'three'
import { clamp, lerp, smooth } from '../player/spring.ts'

/** Seconds; the middle of the palm; the way of the blade; the way to the elbow. Metres from the eye, x to the right, y up, -z ahead. */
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

/** Up in the right hand, its edge to the front. */
export const READY: Mark = [0, 0.22, -0.19, -0.42, -0.34, 0.63, -0.7, 0.75, -0.4, 0.45]
/** Held up for the one from above. */
export const RAISED: Mark = [0, 0.235, -0.01, -0.38, 0.1, 0.93, 0.25, 0.75, -0.6, 0.35]

/** From the right shoulder down across to the left hip, and out of the picture. The first mark is wherever the hand is when it begins. */
export const ACROSS: readonly Mark[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.07, 0.3, -0.01, -0.37, 0.4, 0.86, 0.2, 0.7, -0.6, 0.25],
  [0.115, 0.27, -0.06, -0.47, 0.42, 0.66, -0.62, 0.9, -0.2, 0.4],
  [0.155, 0.12, -0.13, -0.53, -0.05, 0.6, -0.8, 0.95, 0, 0.3],
  // Drop the elbow as the fist crosses the centre. A level elbow exposes the open sleeve
  // on ultrawide screens between ticks, just after the edge goes through the target.
  [0.2, -0.07, -0.21, -0.48, -0.65, 0.35, -0.68, 0.95, -0.22, 0.4],
  [0.28, -0.2, -0.35, -0.4, -0.8, -0.2, -0.5, 0.95, -0.05, 0.35],
  [0.38, -0.1, -0.42, -0.38, -0.55, 0.2, -0.8, 0.85, -0.3, 0.5],
  [0.62, ...tail(READY)],
]
/** And back up again, from the left hip out to the right: the elbow stays low before the body, the back of the hand leads and the tip comes after it. Were the tip ahead, the forearm would lie across the picture. */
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
/** Straight down, with both shoulders behind it, and out of the picture below. */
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
function tail(m: Mark) {
  return m.slice(1) as unknown as readonly [number, number, number, number, number, number, number, number, number]
}

/** One number of the way, by a curve after Fritsch and Carlson: never past a mark. `first` stands for the first mark. */
function along(marks: readonly Mark[], first: ArrayLike<number>, i: number, c: number, u: number, h: number): number {
  const last = marks.length - 1,
    at = (k: number) => (k <= 0 ? first[c]! : marks[k]![c + 1]!)
  const step = (k: number) => (k < 0 || k >= last ? 0 : (at(k + 1) - at(k)) / (marks[k + 1]![0] - marks[k]![0])),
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

/** Nine numbers of a mark without its time, at t seconds. `first`: the same nine, where it began. */
export function follow(marks: readonly Mark[], first: ArrayLike<number>, t: number, out: Float64Array): Float64Array {
  const last = marks.length - 1
  let i = 0
  while (i < last - 1 && t > marks[i + 1]![0]) i++
  const h = marks[i + 1]![0] - marks[i]![0],
    u = Math.min(1, Math.max(0, (t - marks[i]![0]) / h))
  for (let c = 0; c < N; c++) out[c] = along(marks, first, i, c, u, h)
  return out
}
export function hold(m: Mark, out: Float64Array): Float64Array {
  for (let c = 0; c < N; c++) out[c] = m[c + 1]!
  return out
}

/** The blow of somebody who wants fewer flashes: how far down across it is, 0 to 1, t seconds into it. With side 1 it goes over, with -1 back, from wherever the last one left it, and home when no other follows.
 *  It never turns round in a blow. Two and a half times a second whatever passes a spot is a flash there, and the real blow passes one three times: as it is drawn back, as it cuts and as it comes home. */
export function simple(
  k: { from: number; to: number; next: number; all: number },
  t: number,
  side: 1 | -1,
  from: number,
): number {
  return (
    lerp(from, side === 1 ? 1 : 0, smooth(clamp((t - k.from + 0.05) / (k.to - k.from + 0.08), 0, 1))) *
    (1 - smooth(clamp((t - k.next) / (k.all - k.next), 0, 1)))
  )
}
const back = new THREE.Vector3(),
  up = new THREE.Vector3(),
  side = new THREE.Vector3(),
  m4 = new THREE.Matrix4()
/** The turn of a blade that lies along -z with its edge down and its back to the elbow. */
export function facing(w: ArrayLike<number>, out: THREE.Quaternion): THREE.Quaternion {
  back.set(-w[3]!, -w[4]!, -w[5]!).normalize()
  up.set(w[6]!, w[7]!, w[8]!)
  up.addScaledVector(back, -up.dot(back)).normalize()
  return out.setFromRotationMatrix(m4.makeBasis(side.crossVectors(up, back), up, back))
}
/** How far to the right of the middle of the picture a point of the blade is seen, `far` metres before the hand, in radians. `wide`: how much wider the world is drawn than what is in the hands. */
export function bearing(w: ArrayLike<number>, far: number, wide: number): number {
  const l = Math.hypot(w[3]!, w[4]!, w[5]!) || 1
  return Math.atan2((w[0]! + (w[3]! / l) * far) * wide, Math.max(0.02, -(w[2]! + (w[5]! / l) * far)))
}
