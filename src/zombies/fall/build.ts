import { AXIS, LEG_AXIS } from '../elbow.ts'
import type { Body } from '../motion.ts'
import { P } from '../points.ts'
import { conj, long, rotate } from '../turns.ts'
import { ARMS, BONE, POINTS, THIGHS } from './body.ts'
import { frame } from './frame.ts'

export const LINKS: [number, number, number, number, number?][] = [
  [P.chest, P.neck, 1, 1],
  [P.chest, P.armL, 1, 1],
  [P.chest, P.armR, 1, 1],
  [P.armL, P.armR, 1, 1],
  [P.neck, P.armL, 1, 1],
  [P.neck, P.armR, 1, 1],
  [P.pelvis, P.thighL, 1, 1],
  [P.pelvis, P.thighR, 1, 1],
  [P.thighL, P.thighR, 1, 1],
  [P.pelvis, P.chest, 0.9, 1.01],
  [P.pelvis, P.neck, 0.74, 1.01],
  [P.thighL, P.chest, 0.78, 1.06],
  [P.thighR, P.chest, 0.78, 1.06],
  [P.thighL, P.armR, 0.7, 1.07],
  [P.thighR, P.armL, 0.7, 1.07],
  [P.thighL, P.armL, 0.66, 1.1],
  [P.thighR, P.armR, 0.66, 1.1],
  [P.neck, P.top, 1, 1],
  [P.top, P.chest, 0.84, 1.01],
  [P.top, P.armL, 0.74, 1.2],
  [P.top, P.armR, 0.74, 1.2],
  [P.armL, P.foreL, 1, 1],
  [P.foreL, P.handL, 1, 1],
  [P.armL, P.handL, 0.34, 0.985, P.foreL],
  [P.armR, P.foreR, 1, 1],
  [P.foreR, P.handR, 1, 1],
  [P.armR, P.handR, 0.34, 0.985, P.foreR],
  [P.thighL, P.calfL, 1, 1],
  [P.calfL, P.footL, 1, 1],
  [P.footL, P.toeL, 1, 1],
  [P.thighL, P.footL, 0.4, 0.992, P.calfL],
  [P.calfL, P.toeL, 0.86, 1.13],
  [P.thighR, P.calfR, 1, 1],
  [P.calfR, P.footR, 1, 1],
  [P.footR, P.toeR, 1, 1],
  [P.thighR, P.footR, 0.4, 0.992, P.calfR],
  [P.calfR, P.toeR, 0.86, 1.13],
  [P.foreL, P.pelvis, 0.55, 9],
  [P.foreR, P.pelvis, 0.55, 9],
  [P.handL, P.chest, 0.42, 9],
  [P.handR, P.chest, 0.42, 9],
  [P.calfL, P.calfR, 0.9, 9],
  [P.footL, P.footR, 0.7, 9],
  [P.calfL, P.chest, 0.42, 9],
  [P.calfR, P.chest, 0.42, 9],
]

export const THIGH = LINKS.findIndex(l => l[0] === P.thighL && l[1] === P.calfL)

export interface Build {
  rest: Float32Array
  bones: ArrayLike<number>
  len: Float32Array
  low: Float32Array
  high: Float32Array
  hips: Float32Array
  ribs: Float32Array
  arms: Float32Array
  legs: Float32Array
}

const Q = new Float32Array(4),
  builds = new WeakMap<Body, Build>()

export function buildOf(body: Body): Build {
  let b = builds.get(body)
  if (!b) {
    b = measure(body)
    builds.set(body, b)
  }
  return b
}

function measure(body: Body): Build {
  const rest = new Float32Array(POINTS * 3)
  BONE.forEach((bone, i) => {
    for (let k = 0; k < 3; k++) rest[i * 3 + k] = bone < 0 ? body.top[k] : body.rest[bone * 3 + k]
  })
  const far = (a: number, c: number) =>
    long(rest[a * 3] - rest[c * 3], rest[a * 3 + 1] - rest[c * 3 + 1], rest[a * 3 + 2] - rest[c * 3 + 2])
  const len = Float32Array.from(LINKS, ([a, c, , , via]) =>
      via === undefined ? far(a, c) : far(a, via) + far(via, c),
    ),
    b = {
      rest,
      bones: body.rest,
      len,
      low: Float32Array.from(LINKS, (l, i) => l[2] * len[i]),
      high: Float32Array.from(LINKS, (l, i) => l[3] * len[i]),
      hips: new Float32Array(4),
      ribs: new Float32Array(4),
      arms: new Float32Array(12),
      legs: new Float32Array(12),
    }
  frame(rest, P.thighL, P.thighR, -1, P.chest, b.hips)
  frame(rest, P.armL, P.armR, P.chest, P.neck, b.ribs)
  hinges(rest, b.ribs, ARMS, AXIS[0], b.arms)
  hinges(rest, b.hips, THIGHS, LEG_AXIS[0], b.legs)
  return b
}

function hinges(
  rest: Float32Array,
  of: Float32Array,
  limbs: readonly number[],
  axis: ArrayLike<number>,
  at: Float32Array,
) {
  conj(of, 0, Q, 0)
  for (let i = 0; i < 2; i++) {
    const a = limbs[i] * 3,
      m = i ? -1 : 1,
      d = [0, 1, 2].map(k => rest[a + 3 + k] - rest[a + k]),
      n = 1 / long(d[0], d[1], d[2]),
      [hx, hy, hz] = [axis[0], axis[1] * m, axis[2] * m],
      s = (hx * d[0] + hy * d[1] + hz * d[2]) * n * n
    rotate(Q, 0, d[0] * n, d[1] * n, d[2] * n, at, i * 6)
    rotate(Q, 0, hx - d[0] * s, hy - d[1] * s, hz - d[2] * s, at, i * 6 + 3)
  }
}
