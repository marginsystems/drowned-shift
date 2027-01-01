import { B, BODY, BONES } from '../bones.ts'
import { follow, type Body, type Rig } from '../motion.ts'
import { P } from '../points.ts'
import { arc, conj, long, mul, nlerp, rotate } from '../turns.ts'
import { BONE, POINTS, type Fall } from './body.ts'
import type { Build } from './build.ts'
import { frame } from './frame.ts'

const SPIN = 0.2

const ORDER = [
  B.pelvis,
  B.spine3,
  B.spine1,
  B.spine2,
  B.neck,
  B.head,
  B.jaw,
  B.clavL,
  B.armL,
  B.foreL,
  B.handL,
  B.clavR,
  B.armR,
  B.foreR,
  B.handR,
  B.thighL,
  B.calfL,
  B.footL,
  B.ballL,
  B.thighR,
  B.calfR,
  B.footR,
  B.ballR,
]

const q0 = new Float32Array(4),
  q1 = new Float32Array(4),
  v0 = new Float32Array(3),
  v1 = new Float32Array(3),
  raw = new Float32Array(BONES * 4)

export function keepOffsets(f: Fall, build: Build, wq: Float32Array, wp: Float32Array): void {
  for (let i = 3; i < f.offs.length; i += 4) {
    f.offs[i - 3] = f.offs[i - 2] = f.offs[i - 1] = 0
    f.offs[i] = 1
  }
  f.goes = false
  raw.set(wq)
  for (const b of ORDER) {
    turns(f, build, raw)
    conj(raw, b * 4, q0, 0)
    mul(q0, 0, wq, b * 4, f.offs, b * 4)
  }
  const j = B.jaw * 4
  f.offs[j] = f.offs[j + 1] = f.offs[j + 2] = 0
  f.offs[j + 3] = 1
  f.was.set(wq)
  f.knees.mark(wq, wp)
  f.goes = true
}

export function write(f: Fall, rig: Rig, body: Body, build: Build, wq: Float32Array, wp: Float32Array): void {
  const x = f.x,
    off = body.off,
    s = f.size,
    par = rig.parent
  for (let i = BODY; i < BONES; i++) {
    conj(wq, par[i] * 4, q0, 0)
    mul(q0, 0, wq, i * 4, raw, i * 4)
  }
  turns(f, build, wq)

  for (let i = 0; i < POINTS; i++)
    if (
      BONE[i] >= 0 &&
      !(i > P.armL && i < P.armR) &&
      !(i > P.armR && i < P.thighL) &&
      !(i > P.thighL && i < P.thighR) &&
      i < P.calfR
    ) {
      const b = BONE[i] * 3,
        k = i * 3
      wp[b] = x[k]
      wp[b + 1] = x[k + 1]
      wp[b + 2] = x[k + 2]
    }

  follow(rig, body, s, wq, wp, B.spine1, B.spine2)
  rotate(wq, B.spine2 * 4, off[B.spine3 * 3] * s, off[B.spine3 * 3 + 1] * s, off[B.spine3 * 3 + 2] * s, v1, 0)
  for (let k = 0; k < 3; k++) {
    const e = x[P.chest * 3 + k] - wp[B.spine2 * 3 + k] - v1[k]
    wp[B.spine1 * 3 + k] += e / 3
    wp[B.spine2 * 3 + k] += (e * 2) / 3
  }
  follow(rig, body, s, wq, wp, B.head, B.clavL)
  follow(rig, body, s, wq, wp, B.foreL, B.clavR)
  follow(rig, body, s, wq, wp, B.foreR, B.handR)
  follow(rig, body, s, wq, wp, B.calfL, B.ballL)
  follow(rig, body, s, wq, wp, B.calfR, B.ballR)
  for (let i = BODY; i < BONES; i++) {
    mul(wq, par[i] * 4, raw, i * 4, wq, i * 4)
    follow(rig, body, s, wq, wp, i, i)
  }
}

function turns(f: Fall, build: Build, wq: Float32Array) {
  const x = f.x,
    off = f.offs
  frame(x, P.thighL, P.thighR, -1, P.chest, q0)
  conj(build.hips, 0, q1, 0)
  mul(q0, 0, q1, 0, wq, B.pelvis * 4)
  mul(wq, B.pelvis * 4, off, B.pelvis * 4, wq, B.pelvis * 4)
  frame(x, P.armL, P.armR, P.chest, P.neck, q0)
  conj(build.ribs, 0, q1, 0)
  mul(q0, 0, q1, 0, wq, B.spine3 * 4)
  mul(wq, B.spine3 * 4, off, B.spine3 * 4, wq, B.spine3 * 4)
  nlerp(wq, 0, wq, B.spine3 * 4, 0.35, wq, B.spine1 * 4)
  mul(wq, B.spine1 * 4, off, B.spine1 * 4, wq, B.spine1 * 4)
  nlerp(wq, 0, wq, B.spine3 * 4, 0.7, wq, B.spine2 * 4)
  mul(wq, B.spine2 * 4, off, B.spine2 * 4, wq, B.spine2 * 4)
  swing(build, x, P.neck, P.top, wq, B.spine3 * 4, wq, B.head * 4)
  nlerp(wq, B.spine3 * 4, wq, B.head * 4, 0.5, wq, B.neck * 4)
  mul(wq, B.neck * 4, off, B.neck * 4, wq, B.neck * 4)
  mul(wq, B.head * 4, off, B.head * 4, wq, B.head * 4)
  wq.copyWithin(B.jaw * 4, B.head * 4, B.head * 4 + 4)
  mul(wq, B.jaw * 4, off, B.jaw * 4, wq, B.jaw * 4)
  for (let s = 0; s < 2; s++) {
    const clav = s ? B.clavR : B.clavL,
      a = s ? P.armR : P.armL,
      t = s ? P.thighR : P.thighL,
      arm = clav + 1,
      thigh = s ? B.thighR : B.thighL
    wq.copyWithin(clav * 4, B.spine3 * 4, B.spine3 * 4 + 4)
    mul(wq, clav * 4, off, clav * 4, wq, clav * 4)
    swing(build, x, a, a + 1, wq, B.spine3 * 4, wq, arm * 4)
    mul(wq, arm * 4, off, arm * 4, wq, arm * 4)
    carry(f, build, wq, arm)
    swing(build, x, a + 1, a + 2, wq, arm * 4, wq, arm * 4 + 4)
    mul(wq, (arm + 1) * 4, off, (arm + 1) * 4, wq, (arm + 1) * 4)
    carry(f, build, wq, arm + 1)
    if (f.goes) f.elbows.limb(s, wq, x, a)
    wq.copyWithin(arm * 4 + 8, arm * 4 + 4, arm * 4 + 8)
    mul(wq, (arm + 2) * 4, off, (arm + 2) * 4, wq, (arm + 2) * 4)
    swing(build, x, t, t + 1, wq, B.pelvis * 4, wq, thigh * 4)
    mul(wq, thigh * 4, off, thigh * 4, wq, thigh * 4)
    carry(f, build, wq, thigh)
    swing(build, x, t + 1, t + 2, wq, thigh * 4, wq, thigh * 4 + 4)
    mul(wq, (thigh + 1) * 4, off, (thigh + 1) * 4, wq, (thigh + 1) * 4)
    carry(f, build, wq, thigh + 1)
    if (f.goes) f.knees.limb(s, wq, x, t)
    swing(build, x, t + 2, t + 3, wq, thigh * 4 + 4, wq, thigh * 4 + 8)
    mul(wq, (thigh + 2) * 4, off, (thigh + 2) * 4, wq, (thigh + 2) * 4)
    carry(f, build, wq, thigh + 2)
    wq.copyWithin(thigh * 4 + 12, thigh * 4 + 8, thigh * 4 + 12)
    mul(wq, (thigh + 3) * 4, off, (thigh + 3) * 4, wq, (thigh + 3) * 4)
  }
}

function swing(
  build: Build,
  x: Float32Array,
  a: number,
  b: number,
  from: Float32Array,
  i: number,
  out: Float32Array,
  o: number,
) {
  const r = build.rest
  a *= 3
  b *= 3
  rotate(from, i, r[b] - r[a], r[b + 1] - r[a + 1], r[b + 2] - r[a + 2], v0, 0)
  let n = 1 / (long(v0[0], v0[1], v0[2]) || 1)
  const ax = v0[0] * n,
    ay = v0[1] * n,
    az = v0[2] * n
  let bx = x[b] - x[a],
    by = x[b + 1] - x[a + 1],
    bz = x[b + 2] - x[a + 2]
  n = 1 / (long(bx, by, bz) || 1)
  bx *= n
  by *= n
  bz *= n

  const w = 1 + ax * bx + ay * by + az * bz
  if (w < 1e-10) {
    const flat = Math.abs(ax) < 0.7,
      k = 1 / (flat ? long(ay, az) : long(ax, ay))
    q1[0] = flat ? 0 : ay * k
    q1[1] = flat ? az * k : -ax * k
    q1[2] = flat ? -ay * k : 0
    q1[3] = 0
  } else {
    const X = ay * bz - az * by,
      Y = az * bx - ax * bz,
      Z = ax * by - ay * bx,
      k = 1 / Math.sqrt(X * X + Y * Y + Z * Z + w * w)
    q1[0] = X * k
    q1[1] = Y * k
    q1[2] = Z * k
    q1[3] = w * k
  }
  mul(q1, 0, from, i, out, o)
}

function carry(f: Fall, build: Build, wq: Float32Array, b: number) {
  const i = b * 4,
    c = b * 3,
    was = f.was
  if (f.goes) {
    const r = build.bones,
      x = r[c + 3] - r[c],
      y = r[c + 4] - r[c + 1],
      z = r[c + 5] - r[c + 2],
      n = 1 / (long(x, y, z) || 1)
    rotate(was, i, x * n, y * n, z * n, v0, 0)
    rotate(wq, i, x * n, y * n, z * n, v1, 0)
    arc(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], q1, 0)
    mul(q1, 0, was, i, q0, 0)
    const by =
      2 * Math.acos(Math.min(1, Math.abs(q0[0] * wq[i] + q0[1] * wq[i + 1] + q0[2] * wq[i + 2] + q0[3] * wq[i + 3])))
    if (by > SPIN) toward(q0, wq, i, SPIN / by, by / 2)
  }
  was[i] = wq[i]
  was[i + 1] = wq[i + 1]
  was[i + 2] = wq[i + 2]
  was[i + 3] = wq[i + 3]
}

function toward(a: Float32Array, q: Float32Array, i: number, share: number, half: number) {
  const s = 1 / Math.sin(half),
    k = Math.sin(half * (1 - share)) * s,
    m = Math.sin(half * share) * s * (a[0] * q[i] + a[1] * q[i + 1] + a[2] * q[i + 2] + a[3] * q[i + 3] < 0 ? -1 : 1)
  for (let j = 0; j < 4; j++) q[i + j] = a[j] * k + q[i + j] * m
}
