// What hangs on them and is not them: hair, a beard, hems, ropes, weed, the end of a hose. Each is one pendulum on a bone, or two for what bends half way,
// stepped with the run: it hangs down when the body bends, stays behind when it turns or starts, and goes on when it stops. Only for the eye: nothing in the
// run asks where they are, and they take nothing from the dice. Plain arrays, no allocation while it runs, and nothing to do when a body lies still.
import { arc, B, BONES, type Body, long, mul, rotate } from './motion.ts'

export const SWINGS = 10
/** As the tool writes it into rig.json: what it hangs on, a bone or, from BONES on, the end of one before it in the list, and where it begins and ends in the bind pose. */
export interface SwingFile {
  name: string
  on: number
  at: number[]
  tip: number[]
}
/** pull: back to how it was made, per second squared. drag: by what it hangs on, and by the air, per second. most: how far it goes from there, in radians. limp: how fast it
 * gives way when it is thrown above its root, per second: a pendulum would stand there for a while, a wet strand does not. */
interface Kind {
  pull: number
  drag: number
  air: number
  most: number
  limp: number
  /** how far it may sink into what lies behind it, as a share of its length */ sink?: number
}
const KINDS: Record<string, Kind> = {
  hair: { pull: 6, drag: 4.5, air: 0.6, most: 2.5, limp: 12, sink: 0.35 },
  beard: { pull: 45, drag: 6, air: 0.5, most: 0.9, limp: 0 },
  hem: { pull: 16, drag: 5, air: 1.2, most: 0.95, limp: 5 },
  rope: { pull: 1.5, drag: 1.7, air: 0.2, most: 2, limp: 14 },
  weed: { pull: 3, drag: 2.6, air: 0.5, most: 1.4, limp: 14 },
  scarf: { pull: 6, drag: 3.6, air: 0.7, most: 1.3, limp: 10 },
  hose: { pull: 16, drag: 3, air: 0.2, most: 0.8, limp: 4 },
}
export interface Hang extends Kind {
  name: string
  on: number
  at: Float32Array
  /** Its direction in the bind pose, and the length of the pendulum. */
  dir: Float32Array
  long: number
  /** The body lies behind it: which way is out, and seen from which bone. */
  out: Float32Array
  back: number
  /** A hem: both thighs push it. */
  hem: boolean
  /** What it lies on further down, at a third, two thirds and the end of it: the bone, and where, from the joint. So it follows a back that is bent and a thigh that
   *  is lifted, and stays outside of a round one. None when it lies on nothing but what holds it. */
  under: { bone: number; at: Float32Array }[]
  /** For what hangs about the hips instead: hips, thighs and trunk, each from a joint to another and as thick as it lies on them. So a rope slides off a thigh and
   *  hangs down beside it. */
  round: Bar[]
  /** The same for one that lies: all of the body that is near it, as round as it is, so that it lies on it or falls off its side. */
  lies: Bar[]
}
/** r: how thick. stood: the same while its owner stands, 0 for what is not asked about then. */
interface Bar {
  from: number
  to: number
  r: number
  stood: number
}
/** Where along a strand it is asked whether it touches the body. */
const SPOTS = [0.4, 0.7, 1]
/** What it may lie on when its owner is down, from joint to joint, and how thick that is at most. */
const flesh = (): [number, number, number][] => [
  [B.pelvis, B.spine3, 0.17],
  [B.spine3, B.neck, 0.13],
  [B.armL, B.armR, 0.12],
  [B.neck, B.head, 0.09],
  [B.thighL, B.thighR, 0.155],
  [B.thighL, B.calfL, 0.125],
  [B.thighR, B.calfR, 0.125],
  [B.armL, B.foreL, 0.07],
  [B.armR, B.foreR, 0.07],
]
/** For one that is down. free: how far a strand may turn there at least, in radians, bend: how
 *  far its middle may sink into the flesh, for a pendulum cannot bend round it, and an end that stands off is worse, pull: how much its own shape still pulls, wet: how it clings to what it is pressed
 *  against (it holds up to a slope of so much), drag: what a strand loses there besides, per second, down and up: how fast it goes over to all that and back, per second. */
const LIES = { free: 2, bend: 0.7, pull: 0.25, wet: 0.8, drag: 3, down: 4, up: 1.8 }
const G = 9.81,
  SHORT = 0.24,
  STILL = 0.0004,
  TRUNK = [0, 1, 2, 3]
const unit = (x: number, y: number, z: number) => {
  const l = long(x, y, z) || 1
  return Float32Array.of(x / l, y / l, z / l)
}
const C = new Float32Array(3)
/** How far a point is from the line between two joints. C is the way from there to it. */
function off(x: number, y: number, z: number, p: Float32Array, a: number, b: number) {
  const ux = p[b] - p[a],
    uy = p[b + 1] - p[a + 1],
    uz = p[b + 2] - p[a + 2]
  x -= p[a]
  y -= p[a + 1]
  z -= p[a + 2]
  const t = Math.min(1, Math.max(0, (x * ux + y * uy + z * uz) / (ux * ux + uy * uy + uz * uz || 1)))
  C[0] = x - ux * t
  C[1] = y - uy * t
  C[2] = z - uz * t
  return long(C[0], C[1], C[2])
}
/** Reads what the tool wrote. A file from before there were any gives none. */
export function readSwings(list: SwingFile[] | undefined, rest: Float32Array): Hang[] {
  const all: Hang[] = [],
    skirt = (list ?? []).some(s => s.name.startsWith('hem'))
  for (const s of (list ?? []).slice(0, SWINGS)) {
    const kind = KINDS[s.name.replace(/[A-Z\d]+$/, '')]
    if (!kind) throw new Error(`nothing is known about how "${s.name}" hangs`)
    const [ax, ay, az] = s.at,
      x = s.tip[0] - ax,
      y = s.tip[1] - ay,
      z = s.tip[2] - az,
      hem = s.name.startsWith('hem'),
      high = s.on === B.neck || s.on === B.head || s.on === B.jaw,
      hair = s.name.startsWith('hair'),
      free = hem || hair || s.name === 'beard',
      back = s.on >= BONES ? all[s.on - BONES].back : hair ? B.neck : high ? B.spine3 : s.on,
      front = az > rest[back * 3 + 2] ? 1 : -1
    const under = free
      ? []
      : [1 / 3, 2 / 3, 1].map(t => {
          const px = ax + x * t,
            py = ay + y * t,
            pz = az + z * t,
            bone =
              py < rest[1] - 0.08
                ? px > 0
                  ? B.thighL
                  : B.thighR
                : TRUNK.reduce((a, b) => (rest[b * 3 + 1] < py + 0.02 ? b : a)),
            o = bone * 3
          return { bone, at: Float32Array.of(px - rest[o], py - rest[o + 1], pz - rest[o + 2]) }
        })
    // About the hips it goes round: as thick as in the bind pose, where it lies on them, but no thicker than hips, thighs and trunk are. Only a skirt stands off.
    const about = !free && ay < rest[1] + 0.2,
      round = !about
        ? []
        : [
            [B.thighL, B.thighR],
            [B.thighL, B.calfL],
            [B.thighR, B.calfR],
            [B.pelvis, B.spine3],
          ].map(([from, to], i) => {
            let r = skirt ? 0.19 : [0.155, 0.125, 0.125, 0.17][i]
            for (const t of [0, ...SPOTS]) {
              const px = ax + x * t,
                py = ay + y * t,
                pz = az + z * t
              r = Math.min(r, off(px, py, pz, rest, from * 3, to * 3))
            }
            return { from, to, r: r * 0.97, stood: r * 0.97 }
          })
    const lies = flesh().flatMap(([from, to, thick]) => {
      const stood = round.find(c => c.from === from && c.to === to)?.r ?? 0
      if (!stood && off(ax, ay, az, rest, from * 3, to * 3) > Math.max(SHORT, long(x, y, z)) + thick + 0.1) return []
      let r = thick
      for (const t of [0, ...SPOTS])
        r = Math.min(r, off(ax + x * t, ay + y * t, az + z * t, rest, from * 3, to * 3) * 0.97)
      return [{ from, to, r, stood }]
    })
    // What falls from the head lies on the neck, the chest and the back, not on the head: that one can hang upside down.
    all.push({
      ...kind,
      name: s.name,
      on: s.on,
      at: Float32Array.from(s.at),
      dir: unit(x, y, z),
      long: Math.max(SHORT, long(x, y, z)),
      out:
        hem || s.name === 'beard'
          ? Float32Array.of(0, 0, front)
          : unit(ax - rest[back * 3], 0, az - rest[back * 3 + 2]),
      back,
      hem,
      under: about ? [] : under,
      round,
      lies,
    })
  }
  return all
}

const T = new Float32Array(4),
  P = new Float32Array(3),
  D = new Float32Array(3),
  N = new Float32Array(3),
  U = new Float32Array(3),
  E = new Float32Array(3),
  UP = Float32Array.of(0, 1, 0)
/** Turns U until its share along `axis` is `share`, the short way. */
function lean(axis: Float32Array, share: number) {
  const a = U[0] * axis[0] + U[1] * axis[1] + U[2] * axis[2]
  let x = U[0] - axis[0] * a,
    y = U[1] - axis[1] * a,
    z = U[2] - axis[2] * a,
    l = long(x, y, z)
  if (l < 1e-4) {
    const flat = Math.abs(axis[1]) < 0.9
    x = flat ? -axis[0] * axis[1] : 1 - axis[0] * axis[0]
    y = flat ? 1 - axis[1] * axis[1] : -axis[1] * axis[0]
    z = flat ? -axis[2] * axis[1] : -axis[2] * axis[0]
    l = long(x, y, z)
  }
  const k = Math.sqrt(1 - share * share) / l
  U[0] = x * k + axis[0] * share
  U[1] = y * k + axis[1] * share
  U[2] = z * k + axis[2] * share
}
/** The state of all that hangs on one of them. */
export class Swings {
  /** Turns in the world like those of the bones, a step ago and now. */
  pq = new Float32Array(SWINGS * 4)
  wq = new Float32Array(SWINGS * 4)
  private x = new Float32Array(SWINGS * 3)
  private o = new Float32Array(SWINGS * 3)
  private root = new Float32Array(SWINGS * 3)
  private snap = true
  private quiet = 0
  private loose = 0
  constructor() {
    for (let i = 3; i < SWINGS * 4; i += 4) this.pq[i] = this.wq[i] = 1
  }
  /** Somewhere else, or somebody else: it hangs there at once. */
  reset() {
    this.snap = true
    this.quiet = 0
  }
  /** Whether there is nothing left to do for a body that lies still. */
  get rests() {
    return this.quiet > 0.4
  }
  /** wq, wp: the bones in the world. floor: how high it is there. still: the body has not moved since the last step. down: it lies, or is on its way there. */
  step(
    body: Body,
    size: number,
    wq: Float32Array,
    wp: Float32Array,
    floor: number,
    dt: number,
    still = false,
    down = false,
  ) {
    const all = body.swings
    if (!all.length) return
    this.pq.set(this.wq)
    if (!still) this.quiet = 0
    else if (this.rests) return
    this.loose = down ? Math.min(1, this.loose + LIES.down * dt) : Math.max(0, this.loose - LIES.up * dt)
    if (this.snap) this.loose = down ? 1 : 0
    const x = this.x,
      o = this.o,
      root = this.root,
      rest = body.rest,
      loose = this.loose
    let moved = 0
    for (let s = 0; s < all.length; s++) {
      const h = all[s],
        i = s * 3,
        L = h.long * size,
        up = h.on - BONES,
        tq = up < 0 ? wq : this.wq,
        q = (up < 0 ? h.on : up) * 4,
        b = (up < 0 ? h.on : up) * 3,
        bind = up < 0 ? rest : all[up].at,
        tp = up < 0 ? wp : root,
        c = up < 0 ? b : 0
      rotate(tq, q, (h.at[0] - bind[c]) * size, (h.at[1] - bind[c + 1]) * size, (h.at[2] - bind[c + 2]) * size, P, 0)
      P[0] += tp[b]
      P[1] += tp[b + 1]
      P[2] += tp[b + 2]
      rotate(tq, q, h.dir[0], h.dir[1], h.dir[2], D, 0)
      rotate(wq, h.back * 4, h.out[0], h.out[1], h.out[2], N, 0)
      if (this.snap || long(P[0] - root[i], P[1] - root[i + 1], P[2] - root[i + 2]) > 0.5)
        for (let k = 0; k < 3; k++) {
          root[i + k] = P[k]
          x[i + k] = o[i + k] = P[k] + D[k] * L
        }
      // Where it was going, less what the water in it and the air take from that, and the pulls of the earth and of its own shape.
      const keep = 1 - (h.drag + h.air + LIES.drag * loose) * dt,
        along = h.drag * dt,
        g = dt * dt,
        pull = h.pull * (1 - (1 - LIES.pull) * loose)
      for (let k = 0; k < 3; k++)
        U[k] =
          (x[i + k] - o[i + k]) * keep +
          (P[k] - root[i + k]) * along +
          (pull * (P[k] + D[k] * L - x[i + k]) - (k === 1 ? G : 0)) * g
      const slow = Math.min(1, (9 * dt) / (long(U[0], U[1], U[2]) || 1))
      for (let k = 0; k < 3; k++) U[k] = x[i + k] + U[k] * slow - P[k]
      // What was thrown up collapses, and to its own side: between two limits it could get caught on the other.
      if (U[1] > 0.1 * L) {
        U[1] -= (U[1] - 0.1 * L) * h.limp * dt
        if (D[1] < 0.5) {
          const back = h.limp * 0.5 * dt
          for (let k = 0; k < 3; k++) U[k] += (D[k] * L - U[k]) * back
        }
      }
      const l = long(U[0], U[1], U[2])
      if (l > 1e-4) {
        U[0] /= l
        U[1] /= l
        U[2] /= l
      } else U.set(D)
      // Not further from its shape than it bends, not into the body, and not through the floor. A thigh that comes forward takes the hem along.
      const far = Math.cos(h.most + Math.max(0, LIES.free - h.most) * loose)
      if (U[0] * D[0] + U[1] * D[1] + U[2] * D[2] < far) lean(D, far)
      let held = false,
        press = 0
      if (loose < 1 && !h.round.length) {
        // Flat beside one that stands, round beside one that lies.
        let least = h.dir[0] * h.out[0] + h.dir[1] * h.out[1] + h.dir[2] * h.out[2] - (h.sink ?? 0)
        if (h.hem)
          least = Math.min(
            0.92,
            least + Math.max(0, thigh(B.thighL * 3, h, rest, wp), thigh(B.thighR * 3, h, rest, wp)) * 0.85,
          )
        if (h.under.length) {
          // Out is now square to the line along the body, from its root to where its end lies, and at least so far out that it clears what is between.
          for (let k = 2; k >= 0; k--) {
            const m = h.under[k],
              t = m.bone * 3
            rotate(wq, m.bone * 4, m.at[0] * size, m.at[1] * size, m.at[2] * size, E, 0)
            const x = E[0] + wp[t] - P[0],
              y = E[1] + wp[t + 1] - P[1],
              z = E[2] + wp[t + 2] - P[2],
              far = long(x, y, z) || 1
            if (k < 2) {
              least = Math.max(least, Math.min(0.9, (x * N[0] + y * N[1] + z * N[2]) / far))
              continue
            }
            const a = (x * N[0] + y * N[1] + z * N[2]) / (far * far),
              nx = N[0] - x * a,
              ny = N[1] - y * a,
              nz = N[2] - z * a,
              w = long(nx, ny, nz)
            if (w < 0.2) break
            N[0] = nx / w
            N[1] = ny / w
            N[2] = nz / w
            least = 0
          }
        }
        least = (least + 1) * (1 - loose) - 1
        if (U[0] * N[0] + U[1] * N[1] + U[2] * N[2] < least) lean(N, least)
      }
      const near = loose > 0 ? h.lies : h.round
      for (const at of SPOTS)
        for (const c of near) {
          const s = L * at,
            l = off(P[0] + U[0] * s, P[1] + U[1] * s, P[2] + U[2] * s, wp, c.from * 3, c.to * 3),
            r = (c.stood + (c.r - c.stood) * loose) * size * (1 - (1 - at) * LIES.bend * loose)
          if (l >= r || l < 1e-4) continue
          const push = (r - l) / l
          held = true
          press += (r - l) * at
          for (let k = 0; k < 3; k++) U[k] = U[k] * s + C[k] * push
          const w = long(U[0], U[1], U[2]) || 1
          U[0] /= w
          U[1] /= w
          U[2] /= w
        }
      const low = Math.min(0.98, (floor + 0.015 - P[1]) / L)
      if (U[1] < low && P[1] > floor) press += (low - U[1]) * L
      if (loose > 0 && press > 0) {
        // Wet as it is, it does not creep on: of its way along what it lies on it loses as much as it is pressed.
        for (let k = 0; k < 3; k++) E[k] = P[k] + U[k] * L - x[i + k] - (P[k] - root[i + k])
        const way = long(E[0], E[1], E[2]),
          k = way > 1e-9 ? Math.min(1, (LIES.wet * press) / way) * loose : 0
        for (let j = 0; j < 3; j++) U[j] = U[j] * L - E[j] * k
        const w = long(U[0], U[1], U[2]) || 1
        U[0] /= w
        U[1] /= w
        U[2] /= w
      }
      if (U[1] < low && P[1] > floor) lean(UP, low) // the floor has the last word
      for (let k = 0; k < 3; k++) {
        const to = P[k] + U[k] * L
        moved = Math.max(moved, Math.abs(to - x[i + k]))
        const by = P[k] - root[i + k]
        o[i + k] = held ? to - by - (to - x[i + k] - by) * 0.4 : x[i + k]
        x[i + k] = to
        /* what it touches holds it back */ root[i + k] = P[k]
      }
      arc(D[0], D[1], D[2], U[0], U[1], U[2], T, 0)
      mul(T, 0, tq, q, this.wq, s * 4)
    }
    this.quiet = still && moved < STILL ? this.quiet + dt : 0
    if (this.snap) {
      this.snap = false
      this.pq.set(this.wq)
    }
  }
}
/** How much further out a thigh points than in the bind pose, seen from the hips. N is the way out in the world. */
function thigh(k: number, h: Hang, rest: Float32Array, wp: Float32Array) {
  const x = rest[k + 3] - rest[k],
    y = rest[k + 4] - rest[k + 1],
    z = rest[k + 5] - rest[k + 2],
    a = wp[k + 3] - wp[k],
    b = wp[k + 4] - wp[k + 1],
    c = wp[k + 5] - wp[k + 2]
  return (a * N[0] + b * N[1] + c * N[2]) / long(a, b, c) - (x * h.out[0] + y * h.out[1] + z * h.out[2]) / long(x, y, z)
}
