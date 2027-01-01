// The dead lie on each other. A body that goes down meets those that lie there already as what they are made of: round bars from joint to joint. Only one way: the later one
// lies on the earlier one, which does not move for it. So nothing pushes to and fro, and a heap comes to rest. No allocation while it runs, no dice.
import type { Fall } from './fall.ts'
import { B, long } from './motion.ts'
import { LOUD, P, THICK } from './points.ts'
import { HEAP, SLOTS } from './tuning.ts'

// from, to, how thick, the bone it goes with, and whether it is of the trunk, or a leg from the knee down: that stands on the floor while the legs still carry it.
const Of = { Limb: 0, Trunk: 1, Shin: 2 } as const
type Of = (typeof Of)[keyof typeof Of]
const BARS: readonly (readonly [number, number, number, number, Of])[] = [
  [P.pelvis, P.chest, THICK[P.pelvis], B.pelvis, Of.Trunk],
  [P.armL, P.armR, 0.09, B.spine3, Of.Trunk],
  [P.thighL, P.thighR, THICK[P.thighL], B.pelvis, Of.Trunk],
  [P.neck, P.top, THICK[P.top], B.head, Of.Limb],
  [P.armL, P.foreL, 0.055, B.armL, Of.Limb],
  [P.foreL, P.handL, 0.045, B.foreL, Of.Limb],
  [P.armR, P.foreR, 0.055, B.armR, Of.Limb],
  [P.foreR, P.handR, 0.045, B.foreR, Of.Limb],
  [P.thighL, P.calfL, 0.08, B.thighL, Of.Limb],
  [P.calfL, P.footL, 0.055, B.calfL, Of.Shin],
  [P.footL, P.toeL, 0.04, B.footL, Of.Shin],
  [P.thighR, P.calfR, 0.08, B.thighR, Of.Limb],
  [P.calfR, P.footR, 0.055, B.calfR, Of.Shin],
  [P.footR, P.toeR, 0.04, B.footR, Of.Shin],
]
const N = BARS.length,
  FROM = Uint8Array.from(BARS, b => b[0] * 3),
  TO = Uint8Array.from(BARS, b => b[1] * 3),
  WIDE = Float32Array.from(BARS, b => b[2]),
  BONE = Uint8Array.from(BARS, b => b[3]),
  PART = Uint8Array.from(BARS, b => b[4])
/** What there is to know of one that falls or lies. downAt: when it went down. */
export interface Lying {
  id: number
  downAt: number
  fade: number
  size: number
  gone: ArrayLike<number>
  fall: Fall
}

/** All bars of all that there can be: none is ever left out. */
const MOST = SLOTS * N
/** On how many others one can lie. */
export const BEDS = 8
const bears = (a: Lying) => a.fall.on && !a.fall.pin && a.fade <= HEAP.gone
/** It falls asleep: where the hips and the chest of those are that it lies on. */
export function settled(f: Fall) {
  for (let i = 0; i < f.beds; i++) {
    const x = f.bed[i]!.fall.x
    for (let k = 0; k < 6; k++) f.lay[i * 6 + k] = x[k]
  }
}
/** Do all that it lies on still lie there, as they did? */
export function held(f: Fall) {
  for (let i = 0; i < f.beds; i++) {
    const a = f.bed[i]!
    if (a.id !== f.name[i] || !bears(a)) return false
    const x = a.fall.x,
      l = f.lay,
      k = i * 6
    if (
      long(x[0] - l[k], x[1] - l[k + 1], x[2] - l[k + 2]) > HEAP.stir ||
      long(x[3] - l[k + 3], x[4] - l[k + 4], x[5] - l[k + 5]) > HEAP.stir
    )
      return false
  }
  return true
}
/** It has lost its hold, or a part of it: for a moment it is loose again, gives way as it did when it died, and settles anew. */
export function wake(f: Fall) {
  f.asleep = false
  f.still = 0
  f.time = Math.min(f.time, 3.5)
  f.rest = Math.min(f.rest, HEAP.again)
  f.low = 0
}
/** The bars under one body in this step: both ends and how thick. pairs: which of its own may touch which of these, looked for once a step. */
const bars = new Float32Array(MOST * 7),
  pairs = new Uint16Array(MOST * N),
  whose = Array<Lying | null>(MOST).fill(null)
/** What one body has under it. One of these is enough for all: it is filled for each in its turn. */
export class Heap {
  count = 0
  private near = 0
  private own: Lying | null = null
  /** Looks for those that lie under z or near it: whoever went down before it, alive or dead. */
  gather(z: Lying, list: readonly Lying[]) {
    this.count = 0
    this.own = z
    z.fall.beds = 0
    const x = z.fall.x
    let x0 = 1e9,
      x1 = -1e9,
      y0 = 1e9,
      y1 = -1e9,
      z0 = 1e9,
      z1 = -1e9
    for (let k = 0; k < 54; k += 3) {
      x0 = Math.min(x0, x[k])
      x1 = Math.max(x1, x[k])
      y0 = Math.min(y0, x[k + 1])
      y1 = Math.max(y1, x[k + 1])
      z0 = Math.min(z0, x[k + 2])
      z1 = Math.max(z1, x[k + 2])
    }
    const m = HEAP.near
    x0 -= m
    x1 += m
    y0 -= m
    y1 += m
    z0 -= m
    z1 += m
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      if (a === z || !bears(a) || a.downAt > z.downAt || (a.downAt === z.downAt && a.id > z.id)) continue
      const e = a.fall.x
      if (e[0] < x0 - 1.4 || e[0] > x1 + 1.4 || e[2] < z0 - 1.4 || e[2] > z1 + 1.4) continue
      for (let b = 0; b < N; b++) {
        // The skin can retain a short stump on a bar whose other joint
        // has gone. Never use the hidden joint as a support.
        if (a.gone[BONE[b]] || a.fall.detached & (1 << (TO[b] / 3))) continue
        const u = FROM[b],
          v = TO[b]
        if (
          (e[u] < x0 && e[v] < x0) ||
          (e[u] > x1 && e[v] > x1) ||
          (e[u + 1] < y0 && e[v + 1] < y0) ||
          (e[u + 1] > y1 && e[v + 1] > y1) ||
          (e[u + 2] < z0 && e[v + 2] < z0) ||
          (e[u + 2] > z1 && e[v + 2] > z1)
        )
          continue
        whose[this.count] = a
        const o = this.count++ * 7
        for (let k = 0; k < 3; k++) {
          bars[o + k] = e[u + k]
          bars[o + 3 + k] = e[v + k]
        }
        bars[o + 6] = WIDE[b] * a.size
      }
    }
  }
  /** Out of what it lies on, as far as flesh does not give way. first: once a step also the speed towards it goes, and it drags. */
  press(f: Fall, first: boolean, dt: number) {
    const z = this.own
    if (!z || !this.count) return
    const x = f.x,
      o = f.o
    if (first) {
      // As balls round their middles, a little larger, for they move while the links are drawn tight.
      this.near = 0
      for (let i = 0; i < N; i++) {
        if (z.gone[BONE[i]] || f.detached & (1 << (TO[i] / 3)) || (f.legs > 0 && PART[i] === Of.Shin)) continue
        const u = FROM[i],
          v = TO[i],
          mx = x[u] + x[v],
          my = x[u + 1] + x[v + 1],
          mz = x[u + 2] + x[v + 2],
          half = long(x[u] - x[v], x[u + 1] - x[v + 1], x[u + 2] - x[v + 2]),
          r = WIDE[i] * f.size
        for (let j = 0; j < this.count; j++) {
          const b = j * 7,
            dx = mx - bars[b] - bars[b + 3],
            dy = my - bars[b + 1] - bars[b + 4],
            dz = mz - bars[b + 2] - bars[b + 5],
            reach =
              half +
              long(bars[b] - bars[b + 3], bars[b + 1] - bars[b + 4], bars[b + 2] - bars[b + 5]) +
              2 * (r + bars[b + 6] + 0.04)
          if (dx * dx + dy * dy + dz * dz < reach * reach) pairs[this.near++] = (i << 10) | j
        }
      }
    }
    const some = this.near,
      more = first ? 0.04 : 0
    if (first) this.near = 0
    for (let n = 0; n < some; n++) {
      const i = pairs[n] >> 10,
        j = pairs[n] & 1023,
        u = FROM[i],
        v = TO[i],
        b = j * 7,
        all = WIDE[i] * f.size + bars[b + 6] - HEAP.soft
      C[5] = all + more
      if (!closest(x, u, v, b)) continue
      if (first) {
        pairs[this.near++] = pairs[n]
        if (C[4] >= all + (PART[i] === Of.Trunk ? HEAP.soft : 0)) continue
      } // the next times only those that are really near
      const a = whose[j]!
      let k = 0
      while (k < f.beds && f.bed[k] !== a) k++
      if (k === f.beds) {
        if (k === BEDS) continue /* one that is not remembered cannot wake it, so it does not bear it either */
        f.bed[k] = a
        f.name[k] = a.id
        f.beds++
      }
      if (first) {
        if (PART[i] === Of.Trunk)
          f.borne = true /* also where their skins only touch: almost at rest it sinks too slowly to press into it again */
        if (C[4] >= all) continue
      }
      const t = C[3],
        w = 1 / ((1 - t) * (1 - t) + t * t),
        deep = Math.min(all - C[4], HEAP.push),
        a0 = (1 - t) * w,
        a1 = t * w
      if (first) {
        // The speed towards it is gone, and of the rest a part.
        const vx = (x[u] - o[u]) * (1 - t) + (x[v] - o[v]) * t,
          vy = (x[u + 1] - o[u + 1]) * (1 - t) + (x[v + 1] - o[v + 1]) * t,
          vz = (x[u + 2] - o[u + 2]) * (1 - t) + (x[v + 2] - o[v + 2]) * t,
          go = Math.min(0, vx * C[0] + vy * C[1] + vz * C[2]),
          g = HEAP.drag
        const dx = go * C[0] + (vx - go * C[0]) * g,
          dy = go * C[1] + (vy - go * C[1]) * g,
          dz = go * C[2] + (vz - go * C[2]) * g
        o[u] += dx * a0
        o[u + 1] += dy * a0
        o[u + 2] += dz * a0
        o[v] += dx * a1
        o[v + 1] += dy * a1
        o[v + 2] += dz * a1
        const end = (t < 0.5 ? u : v) / 3,
          bit = 1 << end
        if (f.high & bit && -go / dt >= LOUD) {
          f.fell |= bit
          f.speed[end] = -go / dt
          f.high &= ~bit
        } // one hears it as if the floor were there
      }
      const d = deep * HEAP.firm,
        dx = C[0] * d,
        dy = C[1] * d,
        dz = C[2] * d
      x[u] += dx * a0
      x[u + 1] += dy * a0
      x[u + 2] += dz * a0
      x[v] += dx * a1
      x[v + 1] += dy * a1
      x[v + 2] += dz * a1
      const c = 0.95
      o[u] += dx * a0 * c
      o[u + 1] += dy * a0 * c
      o[u + 2] += dz * a0 * c
      o[v] += dx * a1 * c
      o[v + 1] += dy * a1 * c
      o[v + 2] += dz * a1 * c
    }
  }
}
/** Which way out (three numbers), the nearest place on the body's bar (0..1), how far that is from the other, and how far it is asked for. In an array, because a fraction that is handed over is an object made anew each time. */
const C = new Float64Array(6)
/** Are the two bars nearer than C[5]? Then C tells where and which way out: never downwards, for below is the floor. */
function closest(x: Float32Array, u: number, v: number, b: number) {
  const px = x[u],
    py = x[u + 1],
    pz = x[u + 2],
    ax = x[v] - px,
    ay = x[v + 1] - py,
    az = x[v + 2] - pz,
    qx = bars[b],
    qy = bars[b + 1],
    qz = bars[b + 2],
    bx = bars[b + 3] - qx,
    by = bars[b + 4] - qy,
    bz = bars[b + 5] - qz
  const rx = px - qx,
    ry = py - qy,
    rz = pz - qz,
    aa = ax * ax + ay * ay + az * az || 1e-9,
    bb = bx * bx + by * by + bz * bz || 1e-9
  const f = bx * rx + by * ry + bz * rz,
    c = ax * rx + ay * ry + az * rz,
    ab = ax * bx + ay * by + az * bz,
    den = aa * bb - ab * ab
  let t = den > 1e-9 * aa * bb ? Math.min(1, Math.max(0, (ab * f - c * bb) / den)) : 0.5,
    s = (ab * t + f) / bb
  if (s < 0) {
    s = 0
    t = Math.min(1, Math.max(0, -c / aa))
  } else if (s > 1) {
    s = 1
    t = Math.min(1, Math.max(0, (ab - c) / aa))
  }
  let dx = rx + ax * t - bx * s,
    dy = ry + ay * t - by * s,
    dz = rz + az * t - bz * s
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (d >= C[5]) return false
  C[3] = t
  C[4] = d
  if (dy < 0) dy = 0
  dy += HEAP.up
  const n = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz)
  dx *= n
  dy *= n
  dz *= n
  C[0] = dx
  C[1] = dy
  C[2] = dz
  return true
}
