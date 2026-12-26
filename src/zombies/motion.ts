// Clips, poses and the skeleton, in plain arrays: runs in Node, allocates nothing while playing.
//
// Bind pose rule: every bone's rotation is the identity in the bind pose. A clip holds each bone's turn relative to its
// parent. Body axes: +X left, +Y up, +Z forward. `solve` works in body axes; `place` puts the result into the world.
import { type Hang, readSwings, type SwingFile } from './swing.ts'
export const BODY = 23, BONES = 43
export const B = {
  pelvis: 0, spine1: 1, spine2: 2, spine3: 3, neck: 4, head: 5, jaw: 6,
  clavL: 7, armL: 8, foreL: 9, handL: 10, clavR: 11, armR: 12, foreR: 13, handR: 14,
  thighL: 15, calfL: 16, footL: 17, ballL: 18, thighR: 19, calfR: 20, footR: 21, ballR: 22,
  indexL: 23, middleL: 25, ringL: 27, pinkyL: 29, thumbL: 31, indexR: 33, middleR: 35, ringR: 37, pinkyR: 39, thumbR: 41,
} as const

export interface RigFile { bones: string[]; parent: number[]; lods: number; bodies: { name: string; joints: number[][]; top: number[]; toe: number[][]; girth: number; hem?: number[]; swings?: SwingFile[] }[] }
/** A blow: the clip, the moment it lands, and where the clip may be left. */
export interface Blow { clip: string; hit: number; end: number }
/** Which clip plays which part. A set of clips brings its own; what it leaves out comes from the set below it. */
export interface Cast {
  idle: string[]; walk: string[]; run: string[]; sprint: string[]; crawl: string[]
  stare: string[]; blow: { walk: Blow[]; run: Blow[]; crawl: Blow[] }
  flinch: { head: string[]; body: string[]; knock: string[] }
  death: { forward: string[]; backward: string[]; left: string[]; right: string[]; head: string[] }
  /** Getting up from the floor. */
  up: string[]
  /** up: onto the sill, from and to: the seconds of it that are used. over: from it into the room, made for a sill of this height, with this share of its own way. */
  climb: { up: string; from?: number; to?: number; over?: string; sill?: number; way?: number }
}
export interface ClipFile { fps: number; bones: number; per: number; cast?: Partial<Cast>; clips: { name: string; at: number; frames: number; loop: boolean; travel: number; marks?: Record<string, number> }[] }

export interface Body {
  name: string
  /** Joints in the bind pose, and the step from the parent's joint. */
  rest: Float32Array; off: Float32Array
  /** Height of the pelvis next to the pelvis the clips were fitted to. */
  hip: number
  top: Float32Array; girth: number
  /** How much wider than the leg the cloth is, at the thigh and at the calf. */
  hem: number[]
  /** Axis a finger bends about, for the left and the right hand, and the palm it bends to. */
  curl: Float32Array
  /** The turn that lays a hand of the rest pose, left and right, with the axis its fingers bend about on x, the fingers on y and the palm to z. */
  palm: Float32Array
  /** What hangs on it: hair, hems, ropes, weed. */
  swings: Hang[]
}
export interface Rig { parent: Int8Array; bodies: Body[] }
export interface Clip { name: string; frames: number; loop: boolean; seconds: number; travel: number; speed: number; data: Int16Array; at: number; per: number; marks: Record<string, number> }

export function readRig(f: RigFile): Rig {
  const hip0 = f.bodies[0].joints[0][1]
  return {
    parent: Int8Array.from(f.parent),
    bodies: f.bodies.map(b => {
      const rest = new Float32Array(BONES * 3), off = new Float32Array(BONES * 3)
      b.joints.forEach((j, i) => { rest.set(j, i * 3); const p = f.parent[i]; for (let k = 0; k < 3; k++) off[i * 3 + k] = j[k] - (p < 0 ? 0 : b.joints[p][k]) })
      const curl = new Float32Array(6), palm = new Float32Array(8)
      for (const [s, a, z, m] of [[0, B.indexL, B.pinkyL, B.middleL], [1, B.indexR, B.pinkyR, B.middleR]]) {
        let x = rest[a * 3] - rest[z * 3], y = rest[a * 3 + 1] - rest[z * 3 + 1], w = rest[a * 3 + 2] - rest[z * 3 + 2]; const l = long(x, y, w) || 1; x /= l; y /= l; w /= l
        // Bending must take the fingertip towards the palm, which looks down and inwards.
        const dx = off[(m + 1) * 3], dy = off[(m + 1) * 3 + 1], dz = off[(m + 1) * 3 + 2], cx = y * dz - w * dy, cy = w * dx - x * dz, side = s ? 1 : -1
        const sign = cx * side - cy > 0 ? 1 : -1; curl[s * 3] = x * sign; curl[s * 3 + 1] = y * sign; curl[s * 3 + 2] = w * sign
        frame(curl[s * 3], curl[s * 3 + 1], curl[s * 3 + 2], rest[m * 3] - rest[(s ? B.handR : B.handL) * 3], rest[m * 3 + 1] - rest[(s ? B.handR : B.handL) * 3 + 1], rest[m * 3 + 2] - rest[(s ? B.handR : B.handL) * 3 + 2], palm, s * 4)
      }
      return { name: b.name, rest, off, hip: b.joints[0][1] / hip0, top: Float32Array.from(b.top), girth: b.girth, hem: b.hem ?? [1, 1], curl, palm, swings: readSwings(b.swings, rest) }
    }),
  }
}
export function readClips(f: ClipFile, bin: ArrayBuffer): Map<string, Clip> {
  const data = new Int16Array(bin), out = new Map<string, Clip>()
  for (const c of f.clips) { const seconds = (c.frames - 1) / f.fps; out.set(c.name, { name: c.name, frames: c.frames, loop: c.loop, seconds, travel: c.travel, speed: c.travel / seconds, data, at: c.at, per: f.per, marks: c.marks ?? {} }) }
  return out
}

/** A set that lies over the free one, or null when it is not whole: a bad file costs only itself. */
export function readSet(f: ClipFile, bin: ArrayBuffer, per: number): Map<string, Clip> | null {
  try { const set = readClips(f, bin); for (const c of set.values()) if (c.per !== per || !(c.frames > 1) || !(c.at >= 0) || !(c.at + c.frames * c.per <= c.data.length)) return null; return set.size ? set : null } catch { return null }
}

/** The parts of `top`, and what is missing there, or names a clip that is not there, from `base`. */
export function castOf(base: Cast, top: Partial<Cast> | undefined, clips: Map<string, Clip>): Cast {
  const pick = (a: unknown, b: unknown): unknown => {
    if (Array.isArray(b)) { const n = (Array.isArray(a) ? a : []).filter(x => clips.has(typeof x === 'string' ? x : (x as Blow).clip)); return n.length ? n : b }
    if (b && typeof b === 'object') { if ('up' in b && typeof (b as Cast['climb']).up === 'string') { const c = a as Cast['climb'] | undefined; return c && clips.has(c.up) && (!c.over || clips.has(c.over)) ? c : b } return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, pick((a as Record<string, unknown> | undefined)?.[k], v)])) }
    return a ?? b
  }
  return pick(top, base) as Cast
}

/** Turns relative to the parent, and where the pelvis is. */
export class Pose { q = new Float32Array(BODY * 4); p = new Float32Array(3); constructor() { for (let i = 3; i < this.q.length; i += 4) this.q[i] = 1 } }

/** Writes the pose at t seconds. Returns which soles stand: 1 left, 2 right. */
export function sample(c: Clip, t: number, out: Pose): number {
  const x = clipTime(c, t) / c.seconds * (c.frames - 1), i = Math.min(c.frames - 2, x | 0), u = x - i, a = c.at + i * c.per, b = a + c.per, d = c.data, q = out.q, v = 1 - u
  for (let k = 0; k < 3; k++) out.p[k] = (d[a + k] * v + d[b + k] * u) / 8192
  for (let k = 0; k < BODY * 4; k += 4) {
    const o = a + 3 + k, r = b + 3 + k, s0 = d[o] * d[r] + d[o + 1] * d[r + 1] + d[o + 2] * d[r + 2] + d[o + 3] * d[r + 3] < 0 ? -u : u
    const X = d[o] * v + d[r] * s0, Y = d[o + 1] * v + d[r + 1] * s0, Z = d[o + 2] * v + d[r + 2] * s0, W = d[o + 3] * v + d[r + 3] * s0, n = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W)
    q[k] = X * n; q[k + 1] = Y * n; q[k + 2] = Z * n; q[k + 3] = W * n
  }
  return d[(u < 0.5 ? a : b) + c.per - 1]
}
export const clipTime = (c: Clip, t: number) => c.loop ? t - Math.floor(t / c.seconds) * c.seconds : Math.min(Math.max(t, 0), c.seconds)
/** How far the clip has walked at time t, in metres. Goes on over the seam of a loop. */
export function travel(c: Clip, t: number): number {
  const turns = c.loop ? Math.floor(t / c.seconds) : 0, x = clipTime(c, t) / c.seconds * (c.frames - 1), i = Math.min(c.frames - 2, x | 0), u = x - i, a = c.at + i * c.per + c.per - 2
  return turns * c.travel + (c.data[a] * (1 - u) + c.data[a + c.per] * u) / 4096
}
/** a moves to b by w, bone by bone when a mask is given. */
export function mix(a: Pose, b: Pose, w: number, mask?: Float32Array) {
  const p = mask ? w * mask[0] : w; for (let k = 0; k < 3; k++) a.p[k] += (b.p[k] - a.p[k]) * p
  for (let i = 0; i < BODY; i++) { const v = mask ? w * mask[i] : w; if (v > 0) nlerp(a.q, i * 4, b.q, i * 4, v, a.q, i * 4) }
}
export function nlerp(a: Float32Array, i: number, b: Float32Array, j: number, t: number, o: Float32Array, k: number) {
  const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -t : t, r = 1 - t
  const x = a[i] * r + b[j] * s, y = a[i + 1] * r + b[j + 1] * s, z = a[i + 2] * r + b[j + 2] * s, w = a[i + 3] * r + b[j + 3] * s, n = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
  o[k] = x * n; o[k + 1] = y * n; o[k + 2] = z * n; o[k + 3] = w * n
}

/** A change of clip keeps the picture still, and it keeps it moving: what differs at that moment, and how fast that changes, is kept and fades away. So an arm that swings swings on into
 *  the next clip and is caught there; it does not stop dead or start at once. Interrupting a fade is safe. */
export class Fade {
  q = new Float32Array(BODY * 4); p = new Float32Array(3); left = 0; span = 1
  /** How fast each turn and the place of the hips drift from the next clip, times the length of the fade. */
  r = new Float32Array(BODY * 3); v = new Float32Array(BODY * 3); pv = new Float32Array(3); moves = false
  /** `was`: what was shown `dt` before, `then`: the next clip as much later. Without them nothing moves on. */
  begin(shown: Pose, next: Pose, seconds: number, was: Pose | null = null, then: Pose | null = null, dt = 0) {
    this.left = this.span = Math.max(seconds, 1e-3); const go = this.moves = was !== null && then !== null && dt > 0 && seconds > 0.05, k = go ? this.span / dt : 0
    for (let i = 0, n = 0; i < BODY * 4; i += 4, n += 3) {
      conj(next.q, i, T, 0); mul(shown.q, i, T, 0, this.q, i); if (!go) continue
      // How far it went in the last step, less how far the next clip goes in the coming one.
      bow(this.q, i, this.r, n); conj(then!.q, i, T, 0); mul(next.q, i, T, 0, T, 4); const a = T[4], b = T[5], c = T[6], d = T[7]; conj(was!.q, i, T, 0); mul(shown.q, i, T, 0, T, 4)
      const s = T[7] < 0 ? -2 : 2, e = d < 0 ? -2 : 2; let x = (T[4] * s + a * e) * k, y = (T[5] * s + b * e) * k, z = (T[6] * s + c * e) * k; const l = Math.sqrt(x * x + y * y + z * z); if (l > SWEEP) { const m = SWEEP / l; x *= m; y *= m; z *= m }
      this.v[n] = x; this.v[n + 1] = y; this.v[n + 2] = z
    }
    for (let i = 0; i < 3; i++) { this.p[i] = shown.p[i] - next.p[i]; this.pv[i] = go ? Math.max(-0.6, Math.min(0.6, (shown.p[i] - was!.p[i] - then!.p[i] + next.p[i]) * k)) : 0 }
  }
  apply(pose: Pose, dt: number) {
    if (this.left <= 0) return
    this.left -= dt; const u = Math.max(0, this.left / this.span), w = u * u * (3 - 2 * u); if (w <= 0) return
    const on = this.moves ? (1 - u) * u * u : 0 // begins as fast as it was, and has come to nothing at the end
    if (on > 0) { const r = this.r, v = this.v; for (let i = 0, n = 0; n < BODY * 3; i += 4, n += 3) {
      const x = r[n] * w + v[n] * on, y = r[n + 1] * w + v[n + 1] * on, z = r[n + 2] * w + v[n + 2] * on, h = (x * x + y * y + z * z) / 4; if (h < 1e-9) continue
      if (h > 0.25) turn(x, y, z, T, 0); else { const s = 0.5 * (1 - h / 6 * (1 - h / 20)); T[0] = x * s; T[1] = y * s; T[2] = z * s; T[3] = 1 - h / 2 * (1 - h / 12 * (1 - h / 30)) } // up to 57 degrees the series is as good, and most are far below that
      mul(T, 0, pose.q, i, pose.q, i)
    } }
    else for (let i = 0; i < BODY * 4; i += 4) { share(this.q, i, w); mul(T, 0, pose.q, i, pose.q, i) }
    for (let k = 0; k < 3; k++) pose.p[k] += this.p[k] * w + this.pv[k] * on
  }
}
/** No joint is carried on further than this by the speed it had, times 4/27 (radians). */
const SWEEP = 4
/** Quaternion to rotation vector, the short way round. */
function bow(q: Float32Array, i: number, o: Float32Array, n: number) {
  const s = q[i + 3] < 0 ? -1 : 1, l = Math.sqrt(q[i] * q[i] + q[i + 1] * q[i + 1] + q[i + 2] * q[i + 2]), k = l > 1e-5 ? 2 * Math.atan2(l, q[i + 3] * s) / l * s : 2 * s; o[n] = q[i] * k; o[n + 1] = q[i + 1] * k; o[n + 2] = q[i + 2] * k
}
const ID = new Float32Array([0, 0, 0, 1]), T = new Float32Array(8)
/** That share of a turn, into T. A small turn goes the cheap way. A large one goes evenly by its angle: near half a circle the cheap way does most of it in one step, and an arm of one that gets up jerks. */
function share(q: Float32Array, i: number, w: number) {
  const c = Math.abs(q[i + 3]); if (c > 0.8) { ID[3] = 1; nlerp(ID, 0, q, i, w, T, 0); return }
  const half = Math.acos(c), k = Math.sin(half * w) / Math.sin(half) * (q[i + 3] < 0 ? -1 : 1); T[0] = q[i] * k; T[1] = q[i + 1] * k; T[2] = q[i + 2] * k; T[3] = Math.cos(half * w)
}
export function mul(a: Float32Array, i: number, b: Float32Array, j: number, o: Float32Array, k: number) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz
}
export function conj(a: Float32Array, i: number, o: Float32Array, k: number) { o[k] = -a[i]; o[k + 1] = -a[i + 1]; o[k + 2] = -a[i + 2]; o[k + 3] = a[i + 3] }
/** Rotation vector (axis times angle) to quaternion. */
export function turn(x: number, y: number, z: number, o: Float32Array, k: number) { const a = Math.sqrt(x * x + y * y + z * z), s = a > 1e-6 ? Math.sin(a / 2) / a : 0.5; o[k] = x * s; o[k + 1] = y * s; o[k + 2] = z * s; o[k + 3] = Math.cos(a / 2) }
export function rotate(q: Float32Array, i: number, x: number, y: number, z: number, o: Float32Array, k: number) {
  const qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  o[k] = x + qw * tx + qy * tz - qz * ty; o[k + 1] = y + qw * ty + qz * tx - qx * tz; o[k + 2] = z + qw * tz + qx * ty - qy * tx
}

/** What the game adds on top of a clip: a rotation vector for each bone in body axes. Children follow. */
export type Layer = Float32Array // BODY * 3

/** Turns and places of all bones in body axes. `size` scales the whole body. */
export function solve(rig: Rig, body: Body, pose: Pose, layer: Layer | null, curlL: number, curlR: number, size: number, wq: Float32Array, wp: Float32Array) {
  const off = body.off, par = rig.parent
  for (let i = 0; i < BODY; i++) {
    const p = par[i], q = i * 4, v = i * 3
    if (p < 0) { wq[0] = pose.q[0]; wq[1] = pose.q[1]; wq[2] = pose.q[2]; wq[3] = pose.q[3]; wp[0] = pose.p[0] * size; wp[1] = pose.p[1] * body.hip * size; wp[2] = pose.p[2] * size } else mul(wq, p * 4, pose.q, q, wq, q)
    if (layer && (layer[v] || layer[v + 1] || layer[v + 2])) { turn(layer[v], layer[v + 1], layer[v + 2], T, 4); mul(T, 4, wq, q, wq, q) }
    if (p >= 0) { rotate(wq, p * 4, off[v] * size, off[v + 1] * size, off[v + 2] * size, T, 0); const o = p * 3; wp[v] = wp[o] + T[0]; wp[v + 1] = wp[o + 1] + T[1]; wp[v + 2] = wp[o + 2] + T[2] }
  }
  fingers(rig, body, curlL, curlR, size, wq, wp)
}
export function fingers(rig: Rig, body: Body, curlL: number, curlR: number, size: number, wq: Float32Array, wp: Float32Array) {
  hand(rig, body, false, curlL, size, wq, wp); hand(rig, body, true, curlR, size, wq, wp)
}
/** The fingers of one hand, wherever that is. */
export function hand(rig: Rig, body: Body, right: boolean, curl: number, size: number, wq: Float32Array, wp: Float32Array) {
  const from = right ? B.indexR : B.indexL, s = right ? 3 : 0
  for (let i = from; i < from + 10; i++) {
    const k = i - from, thumb = k >= 8, c = curl * (1 + ((k >> 1) - 1.5) * 0.13) * (thumb ? 0.45 : k & 1 ? 1.35 : 0.95), p = rig.parent[i], o = p * 3, v = i * 3
    turn(body.curl[s] * c, body.curl[s + 1] * c, body.curl[s + 2] * c, T, 4); mul(wq, p * 4, T, 4, wq, i * 4)
    rotate(wq, p * 4, body.off[v] * size, body.off[v + 1] * size, body.off[v + 2] * size, T, 0); wp[v] = wp[o] + T[0]; wp[v + 1] = wp[o + 1] + T[1]; wp[v + 2] = wp[o + 2] + T[2]
  }
}
/** Every place again from the turns, from bone `from` on: after a limb was moved by `limb`. */
export function follow(rig: Rig, body: Body, size: number, wq: Float32Array, wp: Float32Array, from: number, to: number) {
  for (let i = from; i <= to; i++) { const p = rig.parent[i], o = p * 3, v = i * 3; rotate(wq, p * 4, body.off[v] * size, body.off[v + 1] * size, body.off[v + 2] * size, T, 0); wp[v] = wp[o] + T[0]; wp[v + 1] = wp[o + 1] + T[1]; wp[v + 2] = wp[o + 2] + T[2] }
}
/** Length. Math.hypot makes garbage at every call, and this runs thousands of times a step. */
export const long = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)
/** Shortest turn from direction a to b, unit vectors. */
export function arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, o: Float32Array, k: number) {
  const w = 1 + ax * bx + ay * by + az * bz
  if (w < 1e-5) { // Straight back: half a turn about any axis that is square to a.
    const flat = Math.abs(ax) < 0.9, m = 1 / (flat ? long(ay, az) : long(ax, az)); o[k] = flat ? 0 : -az * m; o[k + 1] = flat ? az * m : 0; o[k + 2] = flat ? -ay * m : ax * m; o[k + 3] = 0; return
  }
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, n = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[k] = x * n; o[k + 1] = y * n; o[k + 2] = z * n; o[k + 3] = w * n
}
/** The turn that takes x to a (a unit vector) and y as near to b as it can be. */
export function frame(ax: number, ay: number, az: number, bx: number, by: number, bz: number, o: Float32Array, k: number) {
  const d = ax * bx + ay * by + az * bz; bx -= ax * d; by -= ay * d; bz -= az * d; const l = long(bx, by, bz) || 1; bx /= l; by /= l; bz /= l
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, t = ax + by + cz // a, b, c are the columns
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; o[k + 3] = s / 4; o[k] = (bz - cy) / s; o[k + 1] = (cx - az) / s; o[k + 2] = (ay - bx) / s }
  else if (ax > by && ax > cz) { const s = Math.sqrt(1 + ax - by - cz) * 2; o[k + 3] = (bz - cy) / s; o[k] = s / 4; o[k + 1] = (bx + ay) / s; o[k + 2] = (cx + az) / s }
  else if (by > cz) { const s = Math.sqrt(1 + by - ax - cz) * 2; o[k + 3] = (cx - az) / s; o[k] = (bx + ay) / s; o[k + 1] = s / 4; o[k + 2] = (cy + bz) / s }
  else { const s = Math.sqrt(1 + cz - ax - by) * 2; o[k + 3] = (ay - bx) / s; o[k] = (cx + az) / s; o[k + 1] = (cy + bz) / s; o[k + 2] = s / 4 }
}
/** Two-bone reach. a, a+1, a+2 are the joints of the limb; the last one goes to x, y, z as far as weight says. The end keeps its own turn. */
export function limb(wq: Float32Array, wp: Float32Array, a: number, x: number, y: number, z: number, weight: number, poleX: number, poleY: number, poleZ: number, end = a + 2, side: Float32Array | null = null, at = 0) {
  const A = a * 3, M = A + 3, E = A + 6; x = wp[E] + (x - wp[E]) * weight; y = wp[E + 1] + (y - wp[E + 1]) * weight; z = wp[E + 2] + (z - wp[E + 2]) * weight
  const l1 = long(wp[M] - wp[A], wp[M + 1] - wp[A + 1], wp[M + 2] - wp[A + 2]), l2 = long(wp[E] - wp[M], wp[E + 1] - wp[M + 1], wp[E + 2] - wp[M + 2])
  let dx = x - wp[A], dy = y - wp[A + 1], dz = z - wp[A + 2]; const len = long(dx, dy, dz) || 1e-6, d = Math.min(len, (l1 + l2) * 0.999); dx /= len; dy /= len; dz /= len
  // The knee or elbow stays on the side it is on, pulled towards the pole.
  let kx = wp[M] - wp[A] + poleX, ky = wp[M + 1] - wp[A + 1] + poleY, kz = wp[M + 2] - wp[A + 2] + poleZ; let s = kx * dx + ky * dy + kz * dz; kx -= dx * s; ky -= dy * s; kz -= dz * s; s = long(kx, ky, kz)
  if (s < 1e-5) { kx = 0; ky = 0; kz = 1; s = 1 } kx /= s; ky /= s; kz /= s
  if (side) { // Which way the elbow pointed in the step before, and the arm: it swings round to the other side, it does not jump there.
    arc(side[at + 3], side[at + 4], side[at + 5], dx, dy, dz, T, 0); rotate(T, 0, side[at], side[at + 1], side[at + 2], T, 4)
    const old = 0.85 * Math.min(1, Math.sqrt(Math.max(0, weight)) * 4), nx = T[4] * old + kx * (1 - old), ny = T[5] * old + ky * (1 - old), nz = T[6] * old + kz * (1 - old), l = long(nx, ny, nz)
    if (l > 1e-3) { kx = nx / l; ky = ny / l; kz = nz / l } side[at] = kx; side[at + 1] = ky; side[at + 2] = kz; side[at + 3] = dx; side[at + 4] = dy; side[at + 5] = dz
  }
  const c = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), n = Math.sqrt(1 - c * c), mx = dx * c + kx * n, my = dy * c + ky * n, mz = dz * c + kz * n
  arc((wp[M] - wp[A]) / l1, (wp[M + 1] - wp[A + 1]) / l1, (wp[M + 2] - wp[A + 2]) / l1, mx, my, mz, T, 0); mul(T, 0, wq, a * 4, wq, a * 4); mul(T, 0, wq, a * 4 + 4, wq, a * 4 + 4)
  const ex = wp[A] + dx * d, ey = wp[A + 1] + dy * d, ez = wp[A + 2] + dz * d, ox = (wp[E] - wp[M]) / l2, oy = (wp[E + 1] - wp[M + 1]) / l2, oz = (wp[E + 2] - wp[M + 2]) / l2
  rotate(T, 0, ox, oy, oz, T, 4) // the lower half first goes along with the upper one, then bends: so the joint stays a hinge
  wp[M] = wp[A] + mx * l1; wp[M + 1] = wp[A + 1] + my * l1; wp[M + 2] = wp[A + 2] + mz * l1
  arc(T[4], T[5], T[6], (ex - wp[M]) / l2, (ey - wp[M + 1]) / l2, (ez - wp[M + 2]) / l2, T, 0); mul(T, 0, wq, a * 4 + 4, wq, a * 4 + 4)
  const mvx = ex - wp[E], mvy = ey - wp[E + 1], mvz = ez - wp[E + 2]
  for (let i = E; i <= end * 3; i += 3) { wp[i] += mvx; wp[i + 1] += mvy; wp[i + 2] += mvz }
}
/** Body axes to the world: turn about Y, then move. */
export function place(wq: Float32Array, wp: Float32Array, x: number, y: number, z: number, angle: number) {
  const s = Math.sin(angle), c = Math.cos(angle); T[4] = 0; T[5] = Math.sin(angle / 2); T[6] = 0; T[7] = Math.cos(angle / 2)
  for (let i = 0; i < BONES; i++) { const v = i * 3, px = wp[v], pz = wp[v + 2]; wp[v] = px * c + pz * s + x; wp[v + 1] += y; wp[v + 2] = pz * c - px * s + z; mul(T, 4, wq, i * 4, wq, i * 4) }
}
/** The frame of a gait whose legs look most like the pose that is shown, so that a change of gait lands on the same foot. */
const LEGS = [B.thighL, B.calfL, B.thighR, B.calfR]
export function match(c: Clip, shown: Pose): number {
  let best = Infinity, at = 0
  for (let f = 0; f < c.frames - 1; f += 2) { const o = c.at + f * c.per + 3; let s = 0; for (const b of LEGS) { const k = b * 4; let d = 0; for (let j = 0; j < 4; j++) d += c.data[o + k + j] * shown.q[k + j]; d /= 32767; s += 1 - d * d } if (s < best) { best = s; at = f } }
  return at / (c.frames - 1) * c.seconds
}
