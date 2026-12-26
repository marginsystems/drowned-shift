// A body that falls: 18 points with lengths between them, limits for knees, elbows and back, and the world to land on.
// It begins with the speed the body had, takes the push where it was hit, and follows the death clip with a muscle that
// lets go. When it lies still it costs nothing. Plain arrays, no allocation while it runs.
import * as THREE from 'three'
import type { Surface, World } from '../contract.ts'
import { apart, carry as bear, grip, held, hold, settle } from './death.ts'
import { AXIS, Elbows, Knees, LEG_AXIS } from './elbow.ts'
import { LEGS, legs } from './leg.ts'
import { BEDS, settled, type Heap, type Lying } from './heap.ts'
import { arc, B, BODY, BONES, conj, follow, mul, nlerp, rotate, type Body, type Rig, long } from './motion.ts'
import { LOUD, P, THICK } from './points.ts'
import { APART, DEATH } from './tuning.ts'

export const POINTS = 18
/** The bone whose joint each point is. The crown is no joint: it rides on the head. */
export const BONE = [B.pelvis, B.spine3, B.neck, -1, B.armL, B.foreL, B.handL, B.armR, B.foreR, B.handR, B.thighL, B.calfL, B.footL, B.ballL, B.thighR, B.calfR, B.footR, B.ballR]
const HEAVY = [3, 3, 1.6, 1.3, 1.4, 0.8, 0.5, 1.4, 0.8, 0.5, 2, 1.1, 0.7, 0.5, 2, 1.1, 0.7, 0.5]
// from, to, shortest, longest (as a share of the length in the bind pose), and a point between: then the length runs over it.
const LINKS: [number, number, number, number, number?][] = [
  [P.chest, P.neck, 1, 1], [P.chest, P.armL, 1, 1], [P.chest, P.armR, 1, 1], [P.armL, P.armR, 1, 1], [P.neck, P.armL, 1, 1], [P.neck, P.armR, 1, 1],
  [P.pelvis, P.thighL, 1, 1], [P.pelvis, P.thighR, 1, 1], [P.thighL, P.thighR, 1, 1],
  [P.pelvis, P.chest, 0.9, 1.01], [P.pelvis, P.neck, 0.74, 1.01], [P.thighL, P.chest, 0.78, 1.06], [P.thighR, P.chest, 0.78, 1.06], [P.thighL, P.armR, 0.7, 1.07], [P.thighR, P.armL, 0.7, 1.07], [P.thighL, P.armL, 0.66, 1.1], [P.thighR, P.armR, 0.66, 1.1],
  [P.neck, P.top, 1, 1], [P.top, P.chest, 0.84, 1.01], [P.top, P.armL, 0.74, 1.2], [P.top, P.armR, 0.74, 1.2],
  [P.armL, P.foreL, 1, 1], [P.foreL, P.handL, 1, 1], [P.armL, P.handL, 0.34, 0.985, P.foreL], [P.armR, P.foreR, 1, 1], [P.foreR, P.handR, 1, 1], [P.armR, P.handR, 0.34, 0.985, P.foreR],
  [P.thighL, P.calfL, 1, 1], [P.calfL, P.footL, 1, 1], [P.footL, P.toeL, 1, 1], [P.thighL, P.footL, 0.4, 0.992, P.calfL], [P.calfL, P.toeL, 0.86, 1.13],
  [P.thighR, P.calfR, 1, 1], [P.calfR, P.footR, 1, 1], [P.footR, P.toeR, 1, 1], [P.thighR, P.footR, 0.4, 0.992, P.calfR], [P.calfR, P.toeR, 0.86, 1.13],
  // Parts that would pass through each other.
  [P.foreL, P.pelvis, 0.55, 9], [P.foreR, P.pelvis, 0.55, 9], [P.handL, P.chest, 0.42, 9], [P.handR, P.chest, 0.42, 9], [P.calfL, P.calfR, 0.9, 9], [P.footL, P.footR, 0.7, 9], [P.calfL, P.chest, 0.42, 9], [P.calfR, P.chest, 0.42, 9],
]
const THIGH = LINKS.findIndex(l => l[0] === P.thighL && l[1] === P.calfL)
const V = new THREE.Vector3(), D = new THREE.Vector3(), q0 = new Float32Array(4), q1 = new Float32Array(4), f0 = new Float32Array(9), v0 = new Float32Array(3), v1 = new Float32Array(3)

export class Fall {
  x = new Float32Array(POINTS * 3); o = new Float32Array(POINTS * 3); floor = new Float32Array(POINTS); offs = new Float32Array(BONES * 4)
  /** The turns of the step before, once there is one. */
  was = new Float32Array(BONES * 4); goes = false
  on = false; still = 0; time = 0; asleep = false; limp = 0.6; tick = 0; size = 1
  /** The last place of the chest that was not in a wall. */
  air = new Float32Array(3)
  /** Points that are still on their way out of a wall, one bit each. */
  hidden = 0
  /** For who listens: points that were in the air, those that came down in this step, how fast (m/s) and on what, and what the listener was told already. One bit each. */
  high = 0; fell = 0; told = 0; speed = new Float32Array(POINTS); under: Surface[] = Array<Surface>(POINTS).fill('concrete')
  /** How far the waist may be turned just now, in radians. */
  wrung = 0
  /** How the bones of its arms lay, also while it stands: so nothing springs as it falls, nor as it gets up. */
  elbows = new Elbows(); knees = new Knees()
  /** How far each shoulder may be turned beyond what it can do just now, in radians: as far as it was when the fall began, and then less and less. */
  strain = new Float32Array(2)
  /** The same for hip, knee and ankle: for each leg the thigh to the front or back, to the side, about itself, and the toes. */
  bent = new Float32Array(8)
  /** Where the toes of both feet point, from the ankle. */
  toes = new Float32Array(6)
  /** Held by the chest, by a harpoon. */
  pin: THREE.Vector3 | null = null
  // Of a dead one, see death.ts.
  /** The way it goes down, or -1 for one that lives. legs: 1 while they carry it, steps: how many it may still take, hold: until when they do at most, gave: when they gave way. */
  way = -1; legs = 0; steps = 0; hold = 0; gave = 0
  /** The floor it stood on, how high the hips were and are over it, the lengths of thigh, shin and sole, and how high the ankle of a foot is that stands. */
  tall = 0; hip = 0; ground = 0; thigh = 0; shin = 0; sole = 0; ankle = 0
  /** Which way it looks and which way it goes, and to which side it turns or tips. */
  faceX = 0; faceZ = 1; goX = 0; goZ = 1; side = 1; turn = 0
  /** The shoulder it goes down over: 1 with the right one below, -1 with the left one, 0: as it comes. */
  over = 0
  /** For how long the chest, or the hips, have been down, and for how long the trunk has been lying on something. loose: 1, and 0 once it has come to rest. */
  low = 0; rest = 0; loose = 1
  /** In this step the trunk lies on another one. beds: on how many it lies, which these are, their ids, for each of them may be somebody else later, and where they lay. */
  borne = false; beds = 0; bed = Array<Lying | null>(BEDS).fill(null); name = new Int32Array(BEDS); lay = new Float32Array(BEDS * 6)
  /** Where ankle and toes of both feet are, how far a foot is on its way (-1: it stands, -2: it is loose), from where and to where. */
  stand = new Float32Array(12); swing = new Float32Array(2); from = new Float32Array(12); to = new Float32Array(6)
}
/** Lengths of the links and the frames of hips and chest in the bind pose, for each body once. */
interface Build { rest: Float32Array; bones: ArrayLike<number>; len: Float32Array; low: Float32Array; high: Float32Array; hips: Float32Array; ribs: Float32Array; arms: Float32Array; legs: Float32Array }
const builds = new WeakMap<Body, Build>()
function buildOf(body: Body): Build {
  let b = builds.get(body); if (b) return b
  const rest = new Float32Array(POINTS * 3); BONE.forEach((bone, i) => { for (let k = 0; k < 3; k++) rest[i * 3 + k] = bone < 0 ? body.top[k] : body.rest[bone * 3 + k] })
  const far = (a: number, c: number) => long(rest[a * 3] - rest[c * 3], rest[a * 3 + 1] - rest[c * 3 + 1], rest[a * 3 + 2] - rest[c * 3 + 2])
  const len = Float32Array.from(LINKS, ([a, c, , , via]) => via === undefined ? far(a, c) : far(a, via) + far(via, c))
  b = { rest, bones: body.rest, len, low: Float32Array.from(LINKS, (l, i) => l[2] * len[i]), high: Float32Array.from(LINKS, (l, i) => l[3] * len[i]), hips: new Float32Array(4), ribs: new Float32Array(4), arms: new Float32Array(12), legs: new Float32Array(12) }
  frame(rest, P.thighL, P.thighR, -1, P.chest, b.hips); frame(rest, P.armL, P.armR, P.chest, P.neck, b.ribs); builds.set(body, b)
  // For each arm in the axes of the ribs, and for each leg in those of the hips: where it points, and the axis of its elbow or knee, square to that.
  for (const [of, at, limbs, axis] of [[b.ribs, b.arms, ARMS, AXIS[0]], [b.hips, b.legs, THIGHS, LEG_AXIS[0]]] as const) { conj(of, 0, q1, 0); for (let i = 0; i < 2; i++) {
    const a = limbs[i] * 3, m = i ? -1 : 1, d = [0, 1, 2].map(k => rest[a + 3 + k] - rest[a + k]), n = 1 / long(d[0], d[1], d[2]), [hx, hy, hz] = [axis[0], axis[1] * m, axis[2] * m], s = (hx * d[0] + hy * d[1] + hz * d[2]) * n * n
    rotate(q1, 0, d[0] * n, d[1] * n, d[2] * n, at, i * 6); rotate(q1, 0, hx - d[0] * s, hy - d[1] * s, hz - d[2] * s, at, i * 6 + 3)
  } }
  return b
}
/** Turn whose X runs from r to l and whose Y goes from `from` (or the middle of both, for -1) towards `to`. */
function frame(x: Float32Array, l: number, r: number, from: number, to: number, out: Float32Array) {
  l *= 3; r *= 3; to *= 3; let ax = x[l] - x[r], ay = x[l + 1] - x[r + 1], az = x[l + 2] - x[r + 2], n = 1 / (long(ax, ay, az) || 1); ax *= n; ay *= n; az *= n
  const m = from * 3; let ux = x[to] - (from < 0 ? (x[l] + x[r]) / 2 : x[m]), uy = x[to + 1] - (from < 0 ? (x[l + 1] + x[r + 1]) / 2 : x[m + 1]), uz = x[to + 2] - (from < 0 ? (x[l + 2] + x[r + 2]) / 2 : x[m + 2])
  const s = ux * ax + uy * ay + uz * az; ux -= ax * s; uy -= ay * s; uz -= az * s; n = 1 / (long(ux, uy, uz) || 1); ux *= n; uy *= n; uz *= n
  const fx = ay * uz - az * uy, fy = az * ux - ax * uz, fz = ax * uy - ay * ux; f0[0] = ax; f0[1] = ay; f0[2] = az; f0[3] = ux; f0[4] = uy; f0[5] = uz; f0[6] = fx; f0[7] = fy; f0[8] = fz
  const t = ax + uy + fz // columns are X, Y, Z
  if (t > 0) { const k = Math.sqrt(t + 1) * 2; out[3] = k / 4; out[0] = (uz - fy) / k; out[1] = (fx - az) / k; out[2] = (ay - ux) / k } else if (ax > uy && ax > fz) { const k = Math.sqrt(1 + ax - uy - fz) * 2; out[3] = (uz - fy) / k; out[0] = k / 4; out[1] = (ux + ay) / k; out[2] = (fx + az) / k } else if (uy > fz) { const k = Math.sqrt(1 + uy - ax - fz) * 2; out[3] = (fx - az) / k; out[0] = (ux + ay) / k; out[1] = k / 4; out[2] = (fy + uz) / k } else { const k = Math.sqrt(1 + fz - ax - uy) * 2; out[3] = (ay - ux) / k; out[0] = (fx + az) / k; out[1] = (fy + uz) / k; out[2] = k / 4 }
}
/** Turns q (a world turn) by the shortest way so that the bind direction a->b points along the points a->b. */
function swing(build: Build, x: Float32Array, a: number, b: number, from: Float32Array, i: number, out: Float32Array, o: number) {
  const r = build.rest; a *= 3; b *= 3; rotate(from, i, r[b] - r[a], r[b + 1] - r[a + 1], r[b + 2] - r[a + 2], v0, 0); let n = 1 / (long(v0[0], v0[1], v0[2]) || 1); const ax = v0[0] * n, ay = v0[1] * n, az = v0[2] * n
  let bx = x[b] - x[a], by = x[b + 1] - x[a + 1], bz = x[b + 2] - x[a + 2]; n = 1 / (long(bx, by, bz) || 1); bx *= n; by *= n; bz *= n
  // Folded all the way it takes half a turn, about something square to the limb: about any other axis it ends up on the wrong side.
  const w = 1 + ax * bx + ay * by + az * bz; if (w < 1e-10) { const flat = Math.abs(ax) < 0.7, k = 1 / (flat ? long(ay, az) : long(ax, ay)); q1[0] = flat ? 0 : ay * k; q1[1] = flat ? az * k : -ax * k; q1[2] = flat ? -ay * k : 0; q1[3] = 0 } else { const X = ay * bz - az * by, Y = az * bx - ax * bz, Z = ax * by - ay * bx, k = 1 / Math.sqrt(X * X + Y * Y + Z * Z + w * w); q1[0] = X * k; q1[1] = Y * k; q1[2] = Z * k; q1[3] = w * k }
  mul(q1, 0, from, i, out, o)
}

/** How far a limb may turn about itself in one step, in radians. */
const SPIN = 0.2
/** An arm or a leg goes with its points and keeps its own turn about itself: swing() finds that turn anew in each step, and for a limb folded back on its parent the
 *  answer springs round by up to half a circle. So it goes on from the step before, and comes round to that answer little by little. */
function carry(f: Fall, build: Build, wq: Float32Array, b: number) {
  const i = b * 4, c = b * 3, was = f.was
  if (f.goes) {
    const r = build.bones, x = r[c + 3] - r[c], y = r[c + 4] - r[c + 1], z = r[c + 5] - r[c + 2], n = 1 / (long(x, y, z) || 1); rotate(was, i, x * n, y * n, z * n, v0, 0); rotate(wq, i, x * n, y * n, z * n, v1, 0)
    arc(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], q1, 0); mul(q1, 0, was, i, q0, 0); const by = 2 * Math.acos(Math.min(1, Math.abs(q0[0] * wq[i] + q0[1] * wq[i + 1] + q0[2] * wq[i + 2] + q0[3] * wq[i + 3])))
    if (by > SPIN) toward(q0, wq, i, SPIN / by, by / 2)
  }
  was[i] = wq[i]; was[i + 1] = wq[i + 1]; was[i + 2] = wq[i + 2]; was[i + 3] = wq[i + 3]
}
/** From a towards q (at i), that share of the way, evenly by the angle. half: half of the angle between them. Into q. */
function toward(a: Float32Array, q: Float32Array, i: number, share: number, half: number) {
  const s = 1 / Math.sin(half), k = Math.sin(half * (1 - share)) * s, m = Math.sin(half * share) * s * (a[0] * q[i] + a[1] * q[i + 1] + a[2] * q[i + 2] + a[3] * q[i + 3] < 0 ? -1 : 1); for (let j = 0; j < 4; j++) q[i + j] = a[j] * k + q[i + j] * m
}

/** Points to bones. offs: what the points cannot tell, like the twist of an arm. Kept from the moment of the start. */
const raw = new Float32Array(BONES * 4)
function turns(f: Fall, build: Build, wq: Float32Array) {
  const x = f.x, off = f.offs
  frame(x, P.thighL, P.thighR, -1, P.chest, q0); conj(build.hips, 0, q1, 0); mul(q0, 0, q1, 0, wq, B.pelvis * 4); mul(wq, B.pelvis * 4, off, B.pelvis * 4, wq, B.pelvis * 4)
  frame(x, P.armL, P.armR, P.chest, P.neck, q0); conj(build.ribs, 0, q1, 0); mul(q0, 0, q1, 0, wq, B.spine3 * 4); mul(wq, B.spine3 * 4, off, B.spine3 * 4, wq, B.spine3 * 4)
  nlerp(wq, 0, wq, B.spine3 * 4, 0.35, wq, B.spine1 * 4); mul(wq, B.spine1 * 4, off, B.spine1 * 4, wq, B.spine1 * 4); nlerp(wq, 0, wq, B.spine3 * 4, 0.7, wq, B.spine2 * 4); mul(wq, B.spine2 * 4, off, B.spine2 * 4, wq, B.spine2 * 4)
  swing(build, x, P.neck, P.top, wq, B.spine3 * 4, wq, B.head * 4); nlerp(wq, B.spine3 * 4, wq, B.head * 4, 0.5, wq, B.neck * 4); mul(wq, B.neck * 4, off, B.neck * 4, wq, B.neck * 4); mul(wq, B.head * 4, off, B.head * 4, wq, B.head * 4); wq.copyWithin(B.jaw * 4, B.head * 4, B.head * 4 + 4); mul(wq, B.jaw * 4, off, B.jaw * 4, wq, B.jaw * 4)
  for (let s = 0; s < 2; s++) {
    const clav = s ? B.clavR : B.clavL, a = s ? P.armR : P.armL, t = s ? P.thighR : P.thighL, arm = clav + 1, thigh = s ? B.thighR : B.thighL
    wq.copyWithin(clav * 4, B.spine3 * 4, B.spine3 * 4 + 4); mul(wq, clav * 4, off, clav * 4, wq, clav * 4)
    swing(build, x, a, a + 1, wq, B.spine3 * 4, wq, arm * 4); mul(wq, arm * 4, off, arm * 4, wq, arm * 4); carry(f, build, wq, arm); swing(build, x, a + 1, a + 2, wq, arm * 4, wq, arm * 4 + 4); mul(wq, (arm + 1) * 4, off, (arm + 1) * 4, wq, (arm + 1) * 4); carry(f, build, wq, arm + 1); if (f.goes) f.elbows.limb(s, wq, x, a); wq.copyWithin(arm * 4 + 8, arm * 4 + 4, arm * 4 + 8); mul(wq, (arm + 2) * 4, off, (arm + 2) * 4, wq, (arm + 2) * 4)
    swing(build, x, t, t + 1, wq, B.pelvis * 4, wq, thigh * 4); mul(wq, thigh * 4, off, thigh * 4, wq, thigh * 4); carry(f, build, wq, thigh); swing(build, x, t + 1, t + 2, wq, thigh * 4, wq, thigh * 4 + 4); mul(wq, (thigh + 1) * 4, off, (thigh + 1) * 4, wq, (thigh + 1) * 4); carry(f, build, wq, thigh + 1); if (f.goes) f.knees.limb(s, wq, x, t); swing(build, x, t + 2, t + 3, wq, thigh * 4 + 4, wq, thigh * 4 + 8); mul(wq, (thigh + 2) * 4, off, (thigh + 2) * 4, wq, (thigh + 2) * 4); carry(f, build, wq, thigh + 2); wq.copyWithin(thigh * 4 + 12, thigh * 4 + 8, thigh * 4 + 12); mul(wq, (thigh + 3) * 4, off, (thigh + 3) * 4, wq, (thigh + 3) * 4)
  }
}

export interface Hurt { x: number; y: number; z: number; dx: number; dy: number; dz: number; push: number }
/** From the pose that is shown (wq, wp) and the one a step before (pp), with the push of the blow. limp: seconds until the muscle has let go. */
export function begin(f: Fall, body: Body, size: number, wq: Float32Array, wp: Float32Array, pp: Float32Array, h: Hurt, limp: number, crown: ArrayLike<number>, stand: THREE.Vector3, dt: number) {
  const build = buildOf(body); f.on = true; f.asleep = false; f.still = 0; f.time = 0; f.limp = limp; f.size = size; f.pin = null; f.tick = 0; f.hidden = 0; f.high = f.fell = f.told = 0; f.goes = false; f.way = -1; f.legs = 0; f.over = 0; f.low = 0; f.beds = 0; f.swing.fill(-2); f.thigh = build.len[THIGH]; f.shin = build.len[THIGH + 1]; f.sole = build.len[THIGH + 2]; f.ankle = build.rest[P.footL * 3 + 1]; f.ground = stand.y; f.air[0] = stand.x; f.air[1] = wp[B.spine3 * 3 + 1]; f.air[2] = stand.z
  for (let i = 0; i < POINTS; i++) {
    const b = BONE[i] * 3; let mx: number, my: number, mz: number
    if (b < 0) { for (let k = 0; k < 3; k++) f.x[i * 3 + k] = crown[k]; const c = B.head * 3; mx = wp[c] - pp[c]; my = wp[c + 1] - pp[c + 1]; mz = wp[c + 2] - pp[c + 2] } else { for (let k = 0; k < 3; k++) f.x[i * 3 + k] = wp[b + k]; mx = wp[b] - pp[b]; my = wp[b + 1] - pp[b + 1]; mz = wp[b + 2] - pp[b + 2] }
    // A blow moves what it strikes most, and the whole body a little.
    const o = i * 3, ox = f.x[o] - h.x, oy = f.x[o + 1] - h.y, oz = f.x[o + 2] - h.z, k = h.push * (0.42 + 1.5 * Math.exp(-(ox * ox + oy * oy + oz * oz) / 0.07) / Math.sqrt(HEAVY[i])) * dt, most = 9 * dt, s = Math.min(1, most / (long(mx, my, mz) || 1))
    f.o[o] = f.x[o] - mx * s - h.dx * k; f.o[o + 1] = f.x[o + 1] - my * s - h.dy * k; f.o[o + 2] = f.x[o + 2] - mz * s - h.dz * k; f.floor[i] = -1e9
  }
  f.wrung = Math.abs(wrung(f.x)); f.strain.fill(2 * Math.PI); f.bent.fill(2 * Math.PI); soles(f, 1) // from here on only as far as it really is
  for (let i = 3; i < f.offs.length; i += 4) { f.offs[i - 3] = f.offs[i - 2] = f.offs[i - 1] = 0; f.offs[i] = 1 }
  // What the points say about each bone, next to what it was: the difference is the twist, and stays. Parents first.
  raw.set(wq); for (const b of ORDER) { turns(f, build, raw); conj(raw, b * 4, q0, 0); mul(q0, 0, wq, b * 4, f.offs, b * 4) }
  const j = B.jaw * 4; f.offs[j] = f.offs[j + 1] = f.offs[j + 2] = 0; f.offs[j + 3] = 1 // the mouth belongs to face.ts, open or shut
  f.was.set(wq); f.knees.mark(wq, wp); f.goes = true
}
const ORDER = [B.pelvis, B.spine3, B.spine1, B.spine2, B.neck, B.head, B.jaw, B.clavL, B.armL, B.foreL, B.handL, B.clavR, B.armR, B.foreR, B.handR, B.thighL, B.calfL, B.footL, B.ballL, B.thighR, B.calfR, B.footR, B.ballR]

const before = new Float32Array(POINTS * 3)
/** One step. wq and wp come in as the pose of the clip, which the muscle follows, and go out as the body that falls. */
export function fall(f: Fall, rig: Rig, body: Body, world: Pick<World, 'ray'>, wq: Float32Array, wp: Float32Array, dt: number, player: THREE.Vector3 | null = null, heap: Heap | null = null) {
  const x = f.x, o = f.o, build = buildOf(body), size = f.size, dead = f.way >= 0; f.time += dt; f.tick++; if (f.pin) f.time = Math.min(f.time, 1); f.fell = 0; f.borne = false
  if (!f.asleep) {
    const u = f.time / Math.max(0.01, f.limp), muscle = u >= 1 ? 0 : 0.3 * (1 - u) * (1 - u), cx = x[0] - wp[0], cy = x[1] - wp[1], cz = x[2] - wp[2], up = f.legs > 0
    let moved = 0; before.set(x); f.wrung = Math.max(WAIST.most, f.wrung - WAIST.back * dt)
    const hx = (x[0] - o[0]) * 0.994, hy = (x[1] - o[1]) * 0.994, hz = (x[2] - o[2]) * 0.994, whip = WHIP * dt
    for (let i = 0; i < POINTS; i++) {
      const k = i * 3; let vx = (x[k] - o[k]) * 0.994, vy = (x[k + 1] - o[k + 1]) * 0.994, vz = (x[k + 2] - o[k + 2]) * 0.994; const fast = long(vx - hx, vy - hy, vz - hz) / whip; if (fast > 1) { vx = hx + (vx - hx) / fast; vy = hy + (vy - hy) / fast; vz = hz + (vz - hz) / fast }
      o[k] = x[k]; o[k + 1] = x[k + 1]; o[k + 2] = x[k + 2]; x[k] += vx; x[k + 1] += vy - 9.8 * dt * dt; x[k + 2] += vz
      // The clip gives the shape, the points say where: so a push carries the whole body along.
      const b = BONE[i] * 3; if (muscle > 0 && b >= 0 && !(up && (i === P.pelvis || i >= P.thighL))) { const w = muscle * (i < 3 ? 0.6 : 1), dx = (wp[b] + cx - x[k]) * w, high = (wp[b + 1] + (up ? cy : 0) - x[k + 1]) * w, dy = dead && !up && high > 0 ? 0 : high, dz = (wp[b + 2] + cz - x[k + 2]) * w; x[k] += dx; x[k + 1] += dy; x[k + 2] += dz; o[k] += dx * 0.55; o[k + 1] += dy * 0.55; o[k + 2] += dz * 0.55 }
    }
    if (dead) { bear(f, world, dt); if (player) apart(f, player, APART.player) }
    if (f.pin) { x[3] = o[3] = f.pin.x; x[4] = o[4] = f.pin.y; x[5] = o[5] = f.pin.z }
    if (f.pin) heap = null
    for (let n = 0; n < 7; n++) { if (heap && n % 3 === 0) heap.press(f, n === 0, dt); links(x, build, size, f.pin !== null); waist(x, f.wrung, f.pin !== null); bends(x, o); legs(x, o, f0, build.legs, f.knees.axis, f.bent, held(f), n === 0, f.way >= 0 || f.time < YIELD.from ? LEGS.close * dt : -YIELD.by * dt, f.rest > 0 ? LEGS.lies : LEGS.calm); shoulders(f, build, n === 0, dt); hold(f) }
    land(f, world, dt); links(x, build, size, f.pin !== null); links(x, build, size, f.pin !== null); soles(f, 0); for (let i = 0; i < POINTS; i++) { const up = f.floor[i] + THICK[i] * size - x[i * 3 + 1]; if (up > 0 && (up < PULL || Math.abs(f.floor[i] - f.ground) < 0.05)) x[i * 3 + 1] += up } // onto a table little by little, but never into the floor it stood on
    { // What the limits push goes no faster either. A sole that is held stays where it is.
      const gx = x[0] - before[0], gy = x[1] - before[1], gz = x[2] - before[2], hang = whip * 1.1, root = whip * 0.6
      for (let i = P.armL as number; i < POINTS; i++) { if (f.legs > 0 && i >= P.thighL) break; const k = i * 3, ux = x[k] - before[k] - gx, uy = x[k + 1] - before[k + 1] - gy, uz = x[k + 2] - before[k + 2] - gz, l = long(ux, uy, uz), most = i === P.armL || i === P.armR || i === P.thighL || i === P.thighR ? root : hang; if (l > most) { const n = most / l - 1; x[k] += ux * n; x[k + 1] += uy * n; x[k + 2] += uz * n } }
    }
    if (dead) { grip(f); settle(f, dt) }
    soles(f, 1)
    for (let i = 0; i < POINTS; i++) { const k = i * 3; moved = Math.max(moved, Math.abs(x[k] - before[k]) + Math.abs(x[k + 1] - before[k + 1]) + Math.abs(x[k + 2] - before[k + 2])) } // by its way, not by o: that is shifted along with what gives way
    f.still = moved < 0.12 * dt ? f.still + dt : 0; if (!f.pin && f.time > 0.7 && (f.still > 0.25 || f.time > 5 || dead && f.rest > DEATH.rest[1] + 0.4)) { f.asleep = true; settled(f) }
  }
  write(f, rig, body, build, wq, wp)
}
function links(x: Float32Array, build: Build, size: number, pinned: boolean) {
  for (let i = 0; i < LINKS.length; i++) {
    const l = LINKS[i], a = l[0] * 3, b = l[1] * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, lo = build.low[i] * size, hi = build.high[i] * size
    if (d >= lo && d <= hi) continue
    let wa = 1 / HEAVY[l[0]], wb = 1 / HEAVY[l[1]]; if (pinned) { if (l[0] === P.chest) wa = 0; if (l[1] === P.chest) wb = 0 } const g = (d - (d < lo ? lo : hi)) / d / (wa + wb)
    x[a] += dx * g * wa; x[a + 1] += dy * g * wa; x[a + 2] += dz * g * wa; x[b] -= dx * g * wb; x[b + 1] -= dy * g * wb; x[b + 2] -= dz * g * wb
  }
}
/** Knees bend forward, and a thigh does not go far behind the hips. most: how far that moves a knee each time at most (metres), keep: how much of it is no speed: where forward is turns with the hips, and a stiff one would fling the leg after it. */
export const KNEE = { most: 0.022, keep: 0.7 }
function bends(x: Float32Array, o: Float32Array) {
  frame(x, P.thighL, P.thighR, -1, P.chest, q1); const fx = f0[6], fy = f0[7], fz = f0[8], n = KNEE.keep
  for (let i = 0; i < 2; i++) {
    const a = THIGHS[i] * 3, k = a + 3, e = a + 6; let d = (x[k] - (x[a] + x[e]) / 2) * fx + (x[k + 1] - (x[a + 1] + x[e + 1]) / 2) * fy + (x[k + 2] - (x[a + 2] + x[e + 2]) / 2) * fz
    if (d < 0.015) { d = Math.min(KNEE.most, (0.015 - d) * 0.3); const px = fx * d, py = fy * d, pz = fz * d; x[k] += px; x[k + 1] += py; x[k + 2] += pz; x[a] -= px * 0.4; x[a + 1] -= py * 0.4; x[a + 2] -= pz * 0.4; x[e] -= px; x[e + 1] -= py; x[e + 2] -= pz
      o[k] += px * n; o[k + 1] += py * n; o[k + 2] += pz * n; o[a] -= px * 0.4 * n; o[a + 1] -= py * 0.4 * n; o[a + 2] -= pz * 0.4 * n; o[e] -= px * n; o[e + 1] -= py * n; o[e + 2] -= pz * n }
    d = (x[k] - x[a]) * fx + (x[k + 1] - x[a + 1]) * fy + (x[k + 2] - x[a + 2]) * fz; if (d < -0.2) { d = Math.min(KNEE.most, (-0.2 - d) * 0.25); const px = fx * d, py = fy * d, pz = fz * d; x[k] += px; x[k + 1] += py; x[k + 2] += pz; x[0] -= px * 0.3; x[1] -= py * 0.3; x[2] -= pz * 0.3; o[k] += px * n; o[k + 1] += py * n; o[k + 2] += pz * n; o[0] -= px * 0.3 * n; o[1] -= py * 0.3 * n; o[2] -= pz * 0.3 * n }
  }
}
/** So fast an arm or a leg goes round the hips at most, in m/s: flung about as it is, there is flesh between them. */
export const WHIP = 10
/** One that lives and lies is not turned for ever against a floor that is in the way, or it would never lie still (the dead have their own way to come to rest, see death.ts): from then on (seconds after the fall began) a limit takes on what is left, so fast (radians a second). */
export const YIELD = { from: 1.5, by: 0.8 }
/** How far a foot turns in one step, in radians. */
export const SOLE = { most: 0.35 }
/** Ankle and toes are close together and weigh little, and what draws the leg tight would fling them round: a sole only turns so far, and the rest is taken from the speed of the toes. now: 1 to keep where they point, for the next step. */
function soles(f: Fall, now: number) {
  const x = f.x, o = f.o, was = f.toes
  for (let i = 0; i < 2; i++) {
    const a = (i ? P.footR : P.footL) * 3, b = a + 3, k = i * 3; if (now) { // One that is pressed together is as long again as it is, along the floor.
      const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], flat = long(ux, uz, 0), whole = f.sole * f.size * 0.95, m = flat > 0.01 && ux * ux + uy * uy + uz * uz < whole * whole * 0.9 ? Math.min(0.15, Math.sqrt(Math.max(0, whole * whole - uy * uy)) / flat - 1) : 0; if (m > 0) { x[b] += ux * m; x[b + 2] += uz * m; o[b] += ux * m; o[b + 2] += uz * m }
    }
    const l = long(x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]) || 1e-6, dx = (x[b] - x[a]) / l, dy = (x[b + 1] - x[a + 1]) / l, dz = (x[b + 2] - x[a + 2]) / l; if (now) { was[k] = dx; was[k + 1] = dy; was[k + 2] = dz; continue }
    const cos = dx * was[k] + dy * was[k + 1] + dz * was[k + 2]; if (cos > SURE) continue
    let ex = dx - was[k] * cos, ey = dy - was[k + 1] * cos, ez = dz - was[k + 2] * cos; const n = long(ex, ey, ez); if (n < 1e-6) { ex = 0; ey = 1; ez = 0 } else { ex /= n; ey /= n; ez /= n } // square to where they pointed
    const s = Math.sin(SOLE.most) * l, c = SURE * l, tx = x[a] + was[k] * c + ex * s - x[b], ty = x[a + 1] + was[k + 1] * c + ey * s - x[b + 1], tz = x[a + 2] + was[k + 2] * c + ez * s - x[b + 2]; x[b] += tx; x[b + 1] += ty; x[b + 2] += tz; o[b] += tx * 0.3; o[b + 1] += ty * 0.3; o[b + 2] += tz * 0.3
  }
}
const SURE = Math.cos(SOLE.most)
/** What a shoulder lets an arm do, as in the clips. cone: how far the upper arm swings from where it hangs at rest, so that it does not go past the neck to the other side (there 99 %
 *  are below 2.13). least, most: how far it turns about itself, for an elbow that bends elsewhere would wring it (nine poses in ten are between -1.3 and 0.7, hardly one is below -1.8).
 *  back: a fall may begin with more, for an arm that reaches does. How fast that goes, in radians a second. share, step: how much of what is over is taken back each time, and at most,
 *  in radians. elbow: how much of that the elbow does, and not the hand. calm: how much of it is no speed. */
export const SHOULDER = { cone: 2.1, least: -1.8, most: 0.75, back: 8, share: 0.3, step: 0.06, elbow: 0.35, calm: 0.5 }
const CONE = Math.cos(SHOULDER.cone), MIDDLE = (SHOULDER.least + SHOULDER.most) / 2
/** What is over the limit is taken back: the whole arm swings, then the hand goes round the upper arm, and the elbow a little the other way. first: once a step the limit closes. */
function shoulders(f: Fall, build: Build, first: boolean, dt: number) {
  const x = f.x, o = f.o, r = build.arms, strain = f.strain; frame(x, P.armL, P.armR, P.chest, P.neck, q1)
  for (let i = 0; i < 2; i++) {
    const a = ARMS[i] * 3, e = a + 3, h = a + 6, side = i ? -1 : 1; let ux = x[e] - x[a], uy = x[e + 1] - x[a + 1], uz = x[e + 2] - x[a + 2], n = 1 / (long(ux, uy, uz) || 1); ux *= n; uy *= n; uz *= n
    rotate(q1, 0, r[i * 6], r[i * 6 + 1], r[i * 6 + 2], v0, 0); const along = v0[0] * ux + v0[1] * uy + v0[2] * uz
    if (along < CONE) { const d = Math.min(0.02, (CONE - along) * SHOULDER.share / n); for (let k = 0; k < 3; k++) { const w = v0[k] * d; x[e + k] += w; x[h + k] += w; o[e + k] += w * 0.7; o[h + k] += w * 0.7 } }
    const lx = x[h] - x[e], ly = x[h + 1] - x[e + 1], lz = x[h + 2] - x[e + 2], nx = uy * lz - uz * ly, ny = uz * lx - ux * lz, nz = ux * ly - uy * lx, bent = long(nx, ny, nz) / (long(lx, ly, lz) || 1); if (bent < 0.12) continue
    // Where the axis of the elbow would be, had the arm only swung from where it hangs at rest.
    rotate(q1, 0, r[i * 6 + 3], r[i * 6 + 4], r[i * 6 + 5], v1, 0)
    const s = (v1[0] * ux + v1[1] * uy + v1[2] * uz) / Math.max(1e-3, 1 + along), ax = v1[0] - (v0[0] + ux) * s, ay = v1[1] - (v0[1] + uy) * s, az = v1[2] - (v0[2] + uz) * s
    let by = Math.atan2((ay * nz - az * ny) * ux + (az * nx - ax * nz) * uy + (ax * ny - ay * nx) * uz, ax * nx + ay * ny + az * nz) * side; if (by > MIDDLE + Math.PI) by -= 2 * Math.PI; else if (by < MIDDLE - Math.PI) by += 2 * Math.PI
    let over = Math.max(0, by - SHOULDER.most, SHOULDER.least - by); if (first) strain[i] = Math.min(over, Math.max(0, strain[i] - (f.way >= 0 || f.time < YIELD.from ? SHOULDER.back : -YIELD.by) * dt)); over -= strain[i]; if (over <= 0) continue
    const t = side * Math.min(SHOULDER.step, over * SHOULDER.share) * Math.min(1, (bent - 0.12) / 0.28) * (by > MIDDLE ? -1 : 1), si = Math.sin(t), co = 1 - Math.cos(t), p = ux * lx + uy * ly + uz * lz
    lift(x, o, h, nx * si + (ux * p - lx) * co, ny * si + (uy * p - ly) * co, nz * si + (uz * p - lz) * co)
  }
}
/** The hand at h goes that way, the elbow before it a little against it. */
function lift(x: Float32Array, o: Float32Array, h: number, dx: number, dy: number, dz: number) {
  const a = 1 - SHOULDER.elbow, b = SHOULDER.elbow, c = SHOULDER.calm, e = h - 3; x[h] += dx * a; x[h + 1] += dy * a; x[h + 2] += dz * a; x[e] -= dx * b; x[e + 1] -= dy * b; x[e + 2] -= dz * b
  o[h] += dx * a * c; o[h + 1] += dy * a * c; o[h + 2] += dz * a * c; o[e] -= dx * b * c; o[e + 1] -= dy * b * c; o[e + 2] -= dz * b * c
}
/** How far the ribs turn against the hips. A fall may begin with more, for a blow swings wider than a dead one lies: `back` is how fast that goes, in radians a
 *  second. share: how much of what is over the limit is taken back each time. arch: how far the ribs bend over backwards. */
export const WAIST = { most: 0.85, back: 2.5, share: 0.3, arch: 0.5 }
/** Along the back below the ribs and along the ribs, and the line of the hips taken along the bend between the two. */
const back = new Float32Array(9)
/** The turn of the ribs against the hips about the back, with its bend taken out: -PI to PI. Lengths alone do not know it, for a trunk and its mirror image have the same. */
export function wrung(x: Float32Array): number {
  const l = P.thighL * 3, r = P.thighR * 3, a = P.armL * 3, b = P.armR * 3; let n = 0
  for (let k = 0; k < 3; k++) { back[k] = x[3 + k] - (x[l + k] + x[r + k]) / 2; back[3 + k] = x[6 + k] - x[3 + k] }
  n = 1 / (long(back[0], back[1], back[2]) || 1); for (let k = 0; k < 3; k++) back[k] *= n
  n = 1 / (long(back[3], back[4], back[5]) || 1); for (let k = 0; k < 3; k++) back[3 + k] *= n
  arc(back[0], back[1], back[2], back[3], back[4], back[5], q1, 0); rotate(q1, 0, x[l] - x[r], x[l + 1] - x[r + 1], x[l + 2] - x[r + 2], back, 6)
  const ux = back[3], uy = back[4], uz = back[5], rx = x[a] - x[b], ry = x[a + 1] - x[b + 1], rz = x[a + 2] - x[b + 2], hx = back[6], hy = back[7], hz = back[8], hu = hx * ux + hy * uy + hz * uz, ru = rx * ux + ry * uy + rz * uz
  return Math.atan2((hy * rz - hz * ry) * ux + (hz * rx - hx * rz) * uy + (hx * ry - hy * rx) * uz, hx * rx + hy * ry + hz * rz - hu * ru)
}
/** What is over the limit is turned back: the shoulders one way about the ribs, the hips the other way about the small of the back. */
function waist(x: Float32Array, most: number, pinned: boolean) {
  const by = wrung(x), l = P.thighL * 3, r = P.thighR * 3; arch(x, pinned); const over = Math.abs(by) - most; if (!(over > 0)) return
  const t = Math.sign(by) * Math.min(0.25, over * WAIST.share)
  spin(x, P.armL * 3, 3, 3, -t * 0.55); spin(x, P.armR * 3, 3, 3, -t * 0.55)
  const half = t * 0.45, cx = (x[l] + x[r]) / 2, cy = (x[l + 1] + x[r + 1]) / 2, cz = (x[l + 2] + x[r + 2]) / 2; mid[0] = cx; mid[1] = cy; mid[2] = cz
  spin(x, l, 0, -1, half); spin(x, r, 0, -1, half); spin(x, 0, 0, -1, half)
}
const mid = new Float32Array(3), TOP = [P.neck, P.armL, P.armR], THIGHS = [P.thighL, P.thighR], ARMS = [P.armL, P.armR]
/** The back bends forward, and not far back: what is over that brings neck and shoulders forward and takes the chest back. The lengths between them bring the hips along. pinned: the chest hangs on a harpoon and stays there. */
function arch(x: Float32Array, pinned: boolean) {
  const l = P.thighL * 3, r = P.thighR * 3, sx = x[l] - x[r], sy = x[l + 1] - x[r + 1], sz = x[l + 2] - x[r + 2]; let fx = sy * back[2] - sz * back[1], fy = sz * back[0] - sx * back[2], fz = sx * back[1] - sy * back[0]; const n = 1 / (long(fx, fy, fz) || 1); fx *= n; fy *= n; fz *= n // to the front of the hips
  const over = -Math.atan2(back[3] * fx + back[4] * fy + back[5] * fz, back[3] * back[0] + back[4] * back[1] + back[5] * back[2]) - WAIST.arch; if (!(over > 0)) return
  const d = Math.min(0.25, over * WAIST.share) * 0.12
  for (let k = 0; k < 3; k++) { const i = TOP[k] * 3; x[i] += fx * d; x[i + 1] += fy * d; x[i + 2] += fz * d }
  if (!pinned) { x[3] -= fx * d; x[4] -= fy * d; x[5] -= fz * d }
}
/** The point at i goes round the line through c (or the middle of the hips, for -1) along back[u]. */
function spin(x: Float32Array, i: number, u: number, c: number, t: number) {
  const ux = back[u], uy = back[u + 1], uz = back[u + 2], dx = x[i] - (c < 0 ? mid[0] : x[c]), dy = x[i + 1] - (c < 0 ? mid[1] : x[c + 1]), dz = x[i + 2] - (c < 0 ? mid[2] : x[c + 2])
  x[i] += (uy * dz - uz * dy) * t; x[i + 1] += (uz * dx - ux * dz) * t; x[i + 2] += (ux * dy - uy * dx) * t
}
/** How far a limb is drawn out of a wall, or lifted onto what it slid under, in one step. */
const PULL = 0.09
/** A point that comes down counts from this height over the floor, in metres. */
const HIGH = 0.06
/** The world: the chest never goes through a wall, and a third of the points look in each step for the floor, and for a wall between them and the chest. */
function land(f: Fall, world: Pick<World, 'ray'>, dt: number) {
  const x = f.x, o = f.o, a = f.air
  V.set(a[0], a[1], a[2]); D.set(x[3] - V.x, x[4] - V.y, x[5] - V.z); const go = D.length(); if (go > 1e-4) { D.multiplyScalar(1 / go); const r = THICK[P.chest] * f.size, h = world.ray(V, D, go + r); if (h && h.normal.y < 0.6) { const c = Math.max(0, h.distance - r); x[3] = V.x + D.x * c; x[4] = V.y + D.y * c; x[5] = V.z + D.z * c; o[3] = x[3]; o[5] = x[5] } } a[0] = x[3]; a[1] = x[4]; a[2] = x[5]
  for (let i = 0; i < POINTS; i++) {
    const k = i * 3, r = THICK[i] * f.size
    if ((i + f.tick) % 3 === 0 || f.tick === 1 || f.hidden & 1 << i) {
      if (i !== P.chest) { // Between the chest and this point there is air.
        V.set(x[3], x[4], x[5]); D.set(x[k] - V.x, x[k + 1] - V.y, x[k + 2] - V.z); const d = D.length(); if (d > 1e-3) { D.multiplyScalar(1 / d); const h = world.ray(V, D, d + r * 0.5); if (h && h.normal.y < 0.6) { const c = Math.max(0, h.distance - r * 0.6), dx = V.x + D.x * c + h.normal.x * r * 0.4 - x[k], dy = V.y + D.y * c - x[k + 1], dz = V.z + D.z * c + h.normal.z * r * 0.4 - x[k + 2], l = long(dx, dy, dz), s = Math.min(1, PULL / (l || 1))
          // A corner that comes between them lies far from a hand: it is drawn round it, it does not jump.
          x[k] += dx * s; x[k + 1] += dy * s; x[k + 2] += dz * s; o[k] = x[k] - dx * s * 0.2; o[k + 2] = x[k + 2] - dz * s * 0.2; if (s < 1) f.hidden |= 1 << i; else f.hidden &= ~(1 << i) } else f.hidden &= ~(1 << i) }
      }
      const h = world.ray(V.set(x[k], Math.max(x[k + 1], o[k + 1]) + 0.35, x[k + 2]), D.set(0, -1, 0), 4); f.floor[i] = h ? h.point.y : -1e9; if (h) f.under[i] = h.surface
    }
    const y = f.floor[i] + r, bit = 1 << i; if (x[k + 1] > y + HIGH) f.high |= bit; else if (x[k + 1] < y) { if (f.high & bit && !f.pin && (f.speed[i] = (o[k + 1] - x[k + 1]) / dt) >= LOUD) f.fell |= bit; f.high &= ~bit }
    if (x[k + 1] < y) { const deep = y - x[k + 1]; x[k + 1] += Math.min(deep, PULL); const g = Math.min(0.9, 0.45 + deep * 30); o[k] += (x[k] - o[k]) * g; o[k + 2] += (x[k + 2] - o[k + 2]) * g; if (o[k + 1] < x[k + 1]) o[k + 1] = x[k + 1] }
  }
}
function write(f: Fall, rig: Rig, body: Body, build: Build, wq: Float32Array, wp: Float32Array) {
  const x = f.x, off = body.off, s = f.size, par = rig.parent
  for (let i = BODY; i < BONES; i++) { conj(wq, par[i] * 4, q0, 0); mul(q0, 0, wq, i * 4, raw, i * 4) } // fingers keep their curl
  turns(f, build, wq)
  // Arms and legs keep their lengths to the hair: only shoulders, hips and the back take the places of their points.
  for (let i = 0; i < POINTS; i++) if (BONE[i] >= 0 && !(i > P.armL && i < P.armR) && !(i > P.armR && i < P.thighL) && !(i > P.thighL && i < P.thighR) && i < P.calfR) { const b = BONE[i] * 3, k = i * 3; wp[b] = x[k]; wp[b + 1] = x[k + 1]; wp[b + 2] = x[k + 2] }
  // The back runs from the hips to the chest: what is left over is shared between its two joints.
  follow(rig, body, s, wq, wp, B.spine1, B.spine2); rotate(wq, B.spine2 * 4, off[B.spine3 * 3] * s, off[B.spine3 * 3 + 1] * s, off[B.spine3 * 3 + 2] * s, v1, 0)
  for (let k = 0; k < 3; k++) { const e = x[P.chest * 3 + k] - wp[B.spine2 * 3 + k] - v1[k]; wp[B.spine1 * 3 + k] += e / 3; wp[B.spine2 * 3 + k] += e * 2 / 3 }
  follow(rig, body, s, wq, wp, B.head, B.clavL); follow(rig, body, s, wq, wp, B.foreL, B.clavR); follow(rig, body, s, wq, wp, B.foreR, B.handR); follow(rig, body, s, wq, wp, B.calfL, B.ballL); follow(rig, body, s, wq, wp, B.calfR, B.ballR)
  for (let i = BODY; i < BONES; i++) { mul(wq, par[i] * 4, raw, i * 4, wq, i * 4); follow(rig, body, s, wq, wp, i, i) }
}
/** Is the chest up? Above 0: it lies on its back. */
export function faceUp(f: Fall) { frame(f.x, P.armL, P.armR, P.chest, P.neck, q1); return f0[7] }
