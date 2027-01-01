import { B, BODY, BONES } from './bones.ts'
import { readSwings, type Hang, type SwingFile } from './swing.ts'
import { arc, conj, frame, long, mul, nlerp, rotate, turn } from './turns.ts'

export { B, BONES }

interface BodyFile {
  name: string
  joints: number[][]
  top: number[]
  toe: number[][]
  girth: number
  hem?: number[]
  swings?: SwingFile[]
}

export interface RigFile {
  bones: string[]
  parent: number[]
  lods: number
  bodies: BodyFile[]
}

export interface Blow {
  clip: string
  hit: number
  end: number
}

export interface Deaths {
  forward: string[]
  backward: string[]
  left: string[]
  right: string[]
  head: string[]
}

export interface ClimbClips {
  up: string
  from?: number
  to?: number
  over?: string
  sill?: number
  way?: number
}

export interface Cast {
  idle: string[]
  walk: string[]
  run: string[]
  sprint: string[]
  crawl: string[]
  stare: string[]
  blow: { walk: Blow[]; run: Blow[]; crawl: Blow[] }
  flinch: { head: string[]; body: string[]; knock: string[] }
  death: Deaths
  up: string[]
  climb: ClimbClips
}

interface ClipEntry {
  name: string
  at: number
  frames: number
  loop: boolean
  travel: number
  marks?: Record<string, number>
}

export interface ClipFile {
  fps: number
  bones: number
  per: number
  cast?: Partial<Cast>
  clips: ClipEntry[]
}

export interface Body {
  name: string
  rest: Float32Array
  off: Float32Array
  hip: number
  top: Float32Array
  girth: number
  hem: number[]
  curl: Float32Array
  palm: Float32Array
  swings: Hang[]
}

export interface Rig {
  parent: Int8Array
  bodies: Body[]
}

export interface Clip {
  name: string
  frames: number
  loop: boolean
  seconds: number
  travel: number
  speed: number
  data: Int16Array
  at: number
  per: number
  marks: Record<string, number>
}

export function readRig(f: RigFile): Rig {
  const hip0 = f.bodies[0].joints[0][1]
  return {
    parent: Int8Array.from(f.parent),
    bodies: f.bodies.map(b => {
      const rest = new Float32Array(BONES * 3),
        off = new Float32Array(BONES * 3)
      b.joints.forEach((j, i) => {
        rest.set(j, i * 3)
        const p = f.parent[i]
        for (let k = 0; k < 3; k++) off[i * 3 + k] = j[k] - (p < 0 ? 0 : b.joints[p][k])
      })
      const curl = new Float32Array(6),
        palm = new Float32Array(8)
      for (const [s, a, z, m] of [
        [0, B.indexL, B.pinkyL, B.middleL],
        [1, B.indexR, B.pinkyR, B.middleR],
      ]) {
        let x = rest[a * 3] - rest[z * 3],
          y = rest[a * 3 + 1] - rest[z * 3 + 1],
          w = rest[a * 3 + 2] - rest[z * 3 + 2]
        const l = long(x, y, w) || 1
        x /= l
        y /= l
        w /= l

        const dx = off[(m + 1) * 3],
          dy = off[(m + 1) * 3 + 1],
          dz = off[(m + 1) * 3 + 2],
          cx = y * dz - w * dy,
          cy = w * dx - x * dz,
          side = s ? 1 : -1
        const sign = cx * side - cy > 0 ? 1 : -1
        curl[s * 3] = x * sign
        curl[s * 3 + 1] = y * sign
        curl[s * 3 + 2] = w * sign
        frame(
          curl[s * 3],
          curl[s * 3 + 1],
          curl[s * 3 + 2],
          rest[m * 3] - rest[(s ? B.handR : B.handL) * 3],
          rest[m * 3 + 1] - rest[(s ? B.handR : B.handL) * 3 + 1],
          rest[m * 3 + 2] - rest[(s ? B.handR : B.handL) * 3 + 2],
          palm,
          s * 4,
        )
      }
      return {
        name: b.name,
        rest,
        off,
        hip: b.joints[0][1] / hip0,
        top: Float32Array.from(b.top),
        girth: b.girth,
        hem: b.hem ?? [1, 1],
        curl,
        palm,
        swings: readSwings(b.swings, rest),
      }
    }),
  }
}

export function readClips(f: ClipFile, bin: ArrayBuffer): Map<string, Clip> {
  const data = new Int16Array(bin),
    out = new Map<string, Clip>()
  for (const c of f.clips) {
    const seconds = (c.frames - 1) / f.fps
    out.set(c.name, {
      name: c.name,
      frames: c.frames,
      loop: c.loop,
      seconds,
      travel: c.travel,
      speed: c.travel / seconds,
      data,
      at: c.at,
      per: f.per,
      marks: c.marks ?? {},
    })
  }
  return out
}

export function readSet(f: ClipFile, bin: ArrayBuffer, per: number): Map<string, Clip> | null {
  try {
    const set = readClips(f, bin)
    for (const c of set.values())
      if (c.per !== per || !(c.frames > 1) || !(c.at >= 0) || !(c.at + c.frames * c.per <= c.data.length)) return null
    return set.size ? set : null
  } catch {
    return null
  }
}

export function castOf(base: Cast, top: Partial<Cast> | undefined, clips: Map<string, Clip>): Cast {
  const pick = (a: unknown, b: unknown): unknown => {
    if (Array.isArray(b)) {
      const n = (Array.isArray(a) ? a : []).filter(x => clips.has(typeof x === 'string' ? x : (x as Blow).clip))
      return n.length ? n : b
    }
    if (b && typeof b === 'object') {
      if ('up' in b && typeof (b as ClimbClips).up === 'string') {
        const c = a as ClimbClips | undefined
        return c && clips.has(c.up) && (!c.over || clips.has(c.over)) ? c : b
      }
      return Object.fromEntries(
        Object.entries(b).map(([k, v]) => [k, pick((a as Record<string, unknown> | undefined)?.[k], v)]),
      )
    }
    return a ?? b
  }
  return pick(top, base) as Cast
}

export class Pose {
  q = new Float32Array(BODY * 4)
  p = new Float32Array(3)

  constructor() {
    for (let i = 3; i < this.q.length; i += 4) this.q[i] = 1
  }
}

export function sample(c: Clip, t: number, out: Pose): number {
  const x = (clipTime(c, t) / c.seconds) * (c.frames - 1),
    i = Math.min(c.frames - 2, x | 0),
    u = x - i,
    a = c.at + i * c.per,
    b = a + c.per,
    d = c.data,
    q = out.q,
    v = 1 - u
  for (let k = 0; k < 3; k++) out.p[k] = (d[a + k] * v + d[b + k] * u) / 8192
  for (let k = 0; k < BODY * 4; k += 4) {
    const o = a + 3 + k,
      r = b + 3 + k,
      s0 = d[o] * d[r] + d[o + 1] * d[r + 1] + d[o + 2] * d[r + 2] + d[o + 3] * d[r + 3] < 0 ? -u : u
    const X = d[o] * v + d[r] * s0,
      Y = d[o + 1] * v + d[r + 1] * s0,
      Z = d[o + 2] * v + d[r + 2] * s0,
      W = d[o + 3] * v + d[r + 3] * s0,
      n = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W)
    q[k] = X * n
    q[k + 1] = Y * n
    q[k + 2] = Z * n
    q[k + 3] = W * n
  }
  return d[(u < 0.5 ? a : b) + c.per - 1]
}

const clipTime = (c: Clip, t: number): number =>
  c.loop ? t - Math.floor(t / c.seconds) * c.seconds : Math.min(Math.max(t, 0), c.seconds)

export function travel(c: Clip, t: number): number {
  const turns = c.loop ? Math.floor(t / c.seconds) : 0,
    x = (clipTime(c, t) / c.seconds) * (c.frames - 1),
    i = Math.min(c.frames - 2, x | 0),
    u = x - i,
    a = c.at + i * c.per + c.per - 2
  return turns * c.travel + (c.data[a] * (1 - u) + c.data[a + c.per] * u) / 4096
}

export class Fade {
  q = new Float32Array(BODY * 4)
  p = new Float32Array(3)
  left = 0
  span = 1

  begin(shown: Pose, next: Pose, seconds: number): void {
    for (let i = 0; i < BODY * 4; i += 4) {
      conj(next.q, i, T, 0)
      mul(shown.q, i, T, 0, this.q, i)
    }
    for (let k = 0; k < 3; k++) this.p[k] = shown.p[k] - next.p[k]
    this.left = this.span = Math.max(seconds, 1e-3)
  }

  apply(pose: Pose, dt: number): void {
    if (this.left <= 0) return
    this.left -= dt
    const u = Math.max(0, this.left / this.span),
      w = u * u * (3 - 2 * u)
    if (w <= 0) return
    for (let i = 0; i < BODY * 4; i += 4) {
      share(this.q, i, w)
      mul(T, 0, pose.q, i, pose.q, i)
    }
    for (let k = 0; k < 3; k++) pose.p[k] += this.p[k] * w
  }
}

const ID = new Float32Array([0, 0, 0, 1]),
  T = new Float32Array(8)

function share(q: Float32Array, i: number, w: number) {
  const c = Math.abs(q[i + 3])
  if (c > 0.8) {
    ID[3] = 1
    nlerp(ID, 0, q, i, w, T, 0)
    return
  }
  const half = Math.acos(c),
    k = (Math.sin(half * w) / Math.sin(half)) * (q[i + 3] < 0 ? -1 : 1)
  T[0] = q[i] * k
  T[1] = q[i + 1] * k
  T[2] = q[i + 2] * k
  T[3] = Math.cos(half * w)
}

type Layer = Float32Array

export function solve(
  rig: Rig,
  body: Body,
  pose: Pose,
  layer: Layer | null,
  curlL: number,
  curlR: number,
  size: number,
  wq: Float32Array,
  wp: Float32Array,
): void {
  const off = body.off,
    par = rig.parent
  for (let i = 0; i < BODY; i++) {
    const p = par[i],
      q = i * 4,
      v = i * 3
    if (p < 0) {
      wq[0] = pose.q[0]
      wq[1] = pose.q[1]
      wq[2] = pose.q[2]
      wq[3] = pose.q[3]
      wp[0] = pose.p[0] * size
      wp[1] = pose.p[1] * body.hip * size
      wp[2] = pose.p[2] * size
    } else mul(wq, p * 4, pose.q, q, wq, q)
    if (layer && (layer[v] || layer[v + 1] || layer[v + 2])) {
      turn(layer[v], layer[v + 1], layer[v + 2], T, 4)
      mul(T, 4, wq, q, wq, q)
    }
    if (p >= 0) {
      rotate(wq, p * 4, off[v] * size, off[v + 1] * size, off[v + 2] * size, T, 0)
      const o = p * 3
      wp[v] = wp[o] + T[0]
      wp[v + 1] = wp[o + 1] + T[1]
      wp[v + 2] = wp[o + 2] + T[2]
    }
  }
  fingers(rig, body, curlL, curlR, size, wq, wp)
}

function fingers(
  rig: Rig,
  body: Body,
  curlL: number,
  curlR: number,
  size: number,
  wq: Float32Array,
  wp: Float32Array,
): void {
  hand(rig, body, false, curlL, size, wq, wp)
  hand(rig, body, true, curlR, size, wq, wp)
}

export function hand(
  rig: Rig,
  body: Body,
  right: boolean,
  curl: number,
  size: number,
  wq: Float32Array,
  wp: Float32Array,
): void {
  const from = right ? B.indexR : B.indexL,
    s = right ? 3 : 0
  for (let i = from; i < from + 10; i++) {
    const k = i - from,
      thumb = k >= 8,
      c = curl * (1 + ((k >> 1) - 1.5) * 0.13) * (thumb ? 0.45 : k & 1 ? 1.35 : 0.95)
    turn(body.curl[s] * c, body.curl[s + 1] * c, body.curl[s + 2] * c, T, 4)
    mul(wq, rig.parent[i] * 4, T, 4, wq, i * 4)
    follow(rig, body, size, wq, wp, i, i)
  }
}

export function follow(
  rig: Rig,
  body: Body,
  size: number,
  wq: Float32Array,
  wp: Float32Array,
  from: number,
  to: number,
): void {
  for (let i = from; i <= to; i++) {
    const p = rig.parent[i],
      o = p * 3,
      v = i * 3
    rotate(wq, p * 4, body.off[v] * size, body.off[v + 1] * size, body.off[v + 2] * size, T, 0)
    wp[v] = wp[o] + T[0]
    wp[v + 1] = wp[o + 1] + T[1]
    wp[v + 2] = wp[o + 2] + T[2]
  }
}

export function limb(
  wq: Float32Array,
  wp: Float32Array,
  a: number,
  x: number,
  y: number,
  z: number,
  weight: number,
  poleX: number,
  poleY: number,
  poleZ: number,
  end = a + 2,
  side: Float32Array | null = null,
  at = 0,
): void {
  const A = a * 3,
    M = A + 3,
    E = A + 6
  x = wp[E] + (x - wp[E]) * weight
  y = wp[E + 1] + (y - wp[E + 1]) * weight
  z = wp[E + 2] + (z - wp[E + 2]) * weight
  const l1 = long(wp[M] - wp[A], wp[M + 1] - wp[A + 1], wp[M + 2] - wp[A + 2]),
    l2 = long(wp[E] - wp[M], wp[E + 1] - wp[M + 1], wp[E + 2] - wp[M + 2])
  let dx = x - wp[A],
    dy = y - wp[A + 1],
    dz = z - wp[A + 2]
  const len = long(dx, dy, dz) || 1e-6,
    d = Math.min(len, (l1 + l2) * 0.999)
  dx /= len
  dy /= len
  dz /= len

  let kx = wp[M] - wp[A] + poleX,
    ky = wp[M + 1] - wp[A + 1] + poleY,
    kz = wp[M + 2] - wp[A + 2] + poleZ
  let s = kx * dx + ky * dy + kz * dz
  kx -= dx * s
  ky -= dy * s
  kz -= dz * s
  s = long(kx, ky, kz)
  if (s < 1e-5) {
    kx = 0
    ky = 0
    kz = 1
    s = 1
  }
  kx /= s
  ky /= s
  kz /= s
  if (side) {
    arc(side[at + 3], side[at + 4], side[at + 5], dx, dy, dz, T, 0)
    rotate(T, 0, side[at], side[at + 1], side[at + 2], T, 4)
    const old = 0.85 * Math.min(1, Math.sqrt(Math.max(0, weight)) * 4),
      nx = T[4] * old + kx * (1 - old),
      ny = T[5] * old + ky * (1 - old),
      nz = T[6] * old + kz * (1 - old),
      l = long(nx, ny, nz)
    if (l > 1e-3) {
      kx = nx / l
      ky = ny / l
      kz = nz / l
    }
    side[at] = kx
    side[at + 1] = ky
    side[at + 2] = kz
    side[at + 3] = dx
    side[at + 4] = dy
    side[at + 5] = dz
  }
  const c = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))),
    n = Math.sqrt(1 - c * c),
    mx = dx * c + kx * n,
    my = dy * c + ky * n,
    mz = dz * c + kz * n
  arc((wp[M] - wp[A]) / l1, (wp[M + 1] - wp[A + 1]) / l1, (wp[M + 2] - wp[A + 2]) / l1, mx, my, mz, T, 0)
  mul(T, 0, wq, a * 4, wq, a * 4)
  mul(T, 0, wq, a * 4 + 4, wq, a * 4 + 4)
  const ex = wp[A] + dx * d,
    ey = wp[A + 1] + dy * d,
    ez = wp[A + 2] + dz * d,
    ox = (wp[E] - wp[M]) / l2,
    oy = (wp[E + 1] - wp[M + 1]) / l2,
    oz = (wp[E + 2] - wp[M + 2]) / l2
  rotate(T, 0, ox, oy, oz, T, 4)
  wp[M] = wp[A] + mx * l1
  wp[M + 1] = wp[A + 1] + my * l1
  wp[M + 2] = wp[A + 2] + mz * l1
  arc(T[4], T[5], T[6], (ex - wp[M]) / l2, (ey - wp[M + 1]) / l2, (ez - wp[M + 2]) / l2, T, 0)
  mul(T, 0, wq, a * 4 + 4, wq, a * 4 + 4)
  const mvx = ex - wp[E],
    mvy = ey - wp[E + 1],
    mvz = ez - wp[E + 2]
  for (let i = E; i <= end * 3; i += 3) {
    wp[i] += mvx
    wp[i + 1] += mvy
    wp[i + 2] += mvz
  }
}

export function place(wq: Float32Array, wp: Float32Array, x: number, y: number, z: number, angle: number): void {
  const s = Math.sin(angle),
    c = Math.cos(angle)
  T[4] = 0
  T[5] = Math.sin(angle / 2)
  T[6] = 0
  T[7] = Math.cos(angle / 2)
  for (let i = 0; i < BONES; i++) {
    const v = i * 3,
      px = wp[v],
      pz = wp[v + 2]
    wp[v] = px * c + pz * s + x
    wp[v + 1] += y
    wp[v + 2] = pz * c - px * s + z
    mul(T, 4, wq, i * 4, wq, i * 4)
  }
}

const LEGS = [B.thighL, B.calfL, B.thighR, B.calfR]

export function match(c: Clip, shown: Pose): number {
  let best = Infinity,
    at = 0
  for (let f = 0; f < c.frames - 1; f += 2) {
    const o = c.at + f * c.per + 3
    let s = 0
    for (const b of LEGS) {
      const k = b * 4
      let d = 0
      for (let j = 0; j < 4; j++) d += c.data[o + k + j] * shown.q[k + j]
      d /= 32767
      s += 1 - d * d
    }
    if (s < best) {
      best = s
      at = f
    }
  }
  return (at / (c.frames - 1)) * c.seconds
}
