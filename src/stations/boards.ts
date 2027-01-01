// The planks on the windows. rules.boards says how many hang there; this file only decides how they come and go.
// All planks of one window are one mesh that the processor bends, so that a plank can bulge, crack and tumble.
// Every plank is modelled in two pieces that fit into each other at its weakest place: whole, one sees no seam.
import * as THREE from 'three'
import { MAX_BOARDS, STEP, type Ctx, type Gait, type Stations, type WindowId, type WindowSpot, type ZombieView } from '../contract.ts'
import type { Bits } from './bits.ts'
import { clamp, jitter, lathe, mix, noise, plankU, smooth, type Geo } from './build.ts'
import { KIND, type Look } from './materials.ts'
import { anchor, facing, show, wallAt, type Station } from './place.ts'

/** Tuned by eye. Seconds, metres. blows: at which part of the time the hammer lands. The last one lands as the plank is up. */
export const BOARDS = { rings: 5, thick: 0.024, lap: [0.2, 0.42], auto: 0.42, stagger: 0.08, blows: [0.5, 0.74, 0.98], raise: 0.37 }
/** A plank that is not nailed yet: how far its right and its left end and its nails stand out and how askew it is, and how much of that is left after each blow. */
export const HELD = { right: 0.095, left: 0.035, nail: 0.055, turn: 0.105, left_: [1, 0.56, 0.25, 0], drive: 0.035 }
/**
 * What has worked loose when so many planks are left: how far one end comes off the wall. The next to go hangs from a single nail when
 * two or one are left. For the last one and the last but one: how low it hangs, and how much of `off` its end stands out. The last one
 * stands out furthest, because it is all that one sees from the side.
 */
export const LOOSE = { much: [1, 1, 1, 0.42, 0.16, 0, 0], off: 0.075, low: [0.14, 0.27], out: [1, 0.8] }
/** What stays on the wall when a plank breaks: its length, and for how long it hangs there. */
export const STUMP = { long: [0.125, 0.155], hangs: [1.8, 4.6] }
/** From which height the next one goes: the drowned open the middle first, and the lowest plank is the last to go. */
const SLOT = [0, 5, 1, 4, 2, 3]
// Old fish boxes: most are bare wood, some still carry the colour of the boat they came from.
const TINT = [0xffffff, 0xc3d2cf, 0xece4d2, 0xf6f4ee, 0xd2c0b0, 0xb8c6cc]
/** Wood that has not seen the light yet, where a plank breaks: as many times brighter than the old face. */
const RAW = [2.9, 2.35, 1.6] as const

/** How hard a plank is pulled at when it begins to split, 0 to 1. */
const SPLIT = 0.45
/** The last plank: how much more it bows and cracks, how much more of a pull is one long heave, how much more its stump leans, and how fast it comes into the room (metres per second) when it goes. */
const LAST = { bow: 1.4, heave: 0.1, crack: 1.4, lean: 0.4, up: 0.8, in: 1.6 }
/** Seconds from one pull at a plank to the next, and about how long whoever goes like this needs for a plank. */
const PULL: Record<Gait, [number, number]> = { walk: [0.62, 1.83], run: [0.46, 1.25], sprint: [0.35, 0.9], crawl: [0.7, 2.1] }
/** Who stands so near to a window with a gap is what they reach for, and no plank is pulled. Metres into the room and to each side of the opening. */
const NEAR = { deep: 1.55, side: 0.7 }
const At = { Off: 0, On: 1, Hands: 2, Loose: 3 } as const
type At = typeof At[keyof typeof At]
/** A piece of wood that may fall. Its place is that of its own middle. */
interface Body { pos: THREE.Vector3; q: THREE.Quaternion; vel: THREE.Vector3; spin: THREE.Vector3; settle: number; still: boolean; inside: boolean; long: number; high: number }
interface Plank {
  state: At; i: number; long: number; high: number
  home: THREE.Vector3; homeQ: THREE.Quaternion; from: THREE.Vector3; fromQ: THREE.Quaternion
  /** The larger piece, and the whole plank as long as it is whole. */
  body: Body
  /** The piece at the end that holds. apart: it goes its own way. left: for how long it still hangs, below 0 it falls. */
  stub: Body; apart: boolean; left: number; droop: number; stubFrom: THREE.Vector3; stubQ: THREE.Quaternion
  /** The end that comes loose, 1 or -1. The place where it breaks, and the middle of the stump, along the plank. */
  end: number; crack: number; middle: number
  /** 1 when the loose end goes up while it is pulled, and on which edge the fingers lie: 1 is the upper one. */
  up: number; edge: number
  p: number; auto: boolean; wait: number; bend: number
  /** Blows of the hammer that have landed, and how many of them the plank has followed. */
  struck: number; seat: number
  /** How hard it is pulled at, 0 to 1, for how long as a part of the time it takes, and how many pulls: every plank has its own, so that none takes over what was done to another. */
  strain: number; work: number; beat: number
  /** How far it is the last one that keeps them out, 0 to 1: it bows and cracks more than any before it. */
  brink: number
  /** How far the loose end stands off the wall and how far it hangs down (radians), and how fast that changes. loosenedAt: lowest board count during a pull since this plank was seated. A new nail only seats its own plank. */
  gape: number; gapeV: number; hang: number; hangV: number; loosenedAt: number
  nails: [number, number][]; live: boolean
  /** Its first point, and where the points of the stump, of the rest and of the nails in each end. */
  start: number; parts: number[]
  /** The numbers of MOVES as they were a step ago. What is drawn lies between those and the ones of now. */
  was: number[]; now: number[]
}
/** What of a plank changes with every step, and so has to be drawn between two of them. */
const MOVES = ['p', 'seat', 'strain', 'beat', 'brink', 'gape', 'hang'] as const
/** A step has passed, or it is somewhere else all at once. */
const keep = (k: Plank) => { for (let i = 0; i < MOVES.length; i++) k.was[i] = k[MOVES[i]] }
/** Puts in what is to be drawn at `a`, from 0, a step ago, to 1, now. True when that differs from the step before. */
function between(k: Plank, a: number): boolean {
  let moved = false
  // A pull that begins anew is no way back through the last one.
  for (let i = 0; i < MOVES.length; i++) { const m = MOVES[i], now = k.now[i] = k[m], was = m === 'beat' && now < k.was[i] ? now : k.was[i]; if (was !== now) { moved = true; k[m] = mix(was, now, a) } }
  return moved
}
const restore = (k: Plank) => { for (let i = 0; i < MOVES.length; i++) k[MOVES[i]] = k.now[i] }
/** Where the fingers of the drowned lie, in the space of the window. on: 0 away, 1 holds. low: they are those of one that crawls. Its body does not reach up here, so its hands are drawn by the stations; whoever stands brings their own. */
export interface Grip { id: WindowId; root: THREE.Object3D; plank: number; who: number; low: boolean; x: number; apart: number; on: [number, number]; at: [THREE.Vector3, THREE.Vector3]; q: [THREE.Quaternion, THREE.Quaternion]; from: THREE.Vector3 }
export interface Boards extends Station {
  /** Planks that hang on a window now, or are on their way up to it. */
  nailed(id: WindowId): number
  /** How much the gloved hand bears on the timber in this frame. */
  press(weight: number): void
  /** For the hands: where the next blow of the hammer lands, and where the other hand holds the plank. Null when nobody nails. */
  work: { point: THREE.Vector3; hold: THREE.Vector3; normal: THREE.Vector3; p: number } | null
  /** Where a pair of drowned hands is, for each window. */
  grips: readonly Grip[]
  /** For the zombies: where that one of them holds a plank, as of the last step and in the world. */
  gripOf(id: number): Held | null
}
export type Held = NonNullable<ReturnType<NonNullable<Stations['grip']>>>

const v = new THREE.Vector3(), n = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), f = new THREE.Vector3(), r = new THREE.Vector3(), O = new THREE.Vector3(), Q = new THREE.Quaternion()
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), FLIP = new THREE.Quaternion(0, 0, 1, 0), turn = new THREE.Matrix4()

/** far: the corners from afar, of the same points. */
interface Out { p: number[]; n: number[]; uv: number[]; c: number[]; k: number[]; i: number[]; far: number[] }
/**
 * One plank along x, its front to +z, with chamfered edges, broken ends and four nails, in two pieces that part at `crack`.
 * `end` is the side of the larger one. Gives where each part of it ends: the stump, its torn face, the rest, its torn face, the nails of both.
 */
function plankShape(long: number, high: number, k: number, end: number, crack: number, nails: [number, number][], out: Out): number[] {
  const { rings, thick } = BOARDS, h = high / 2, t = thick / 2, e = 0.004, [u0, u1] = plankU(k * 4 + 1), shift = noise(k + 3), C = 8
  // Round the plank: its front from below to above, the upper edge, its back, the lower edge. [y, z, normal y, normal z, u, column]
  const ring: number[][] = [], across = (c: number) => mix(-h + e, h - e, (c + (c > 0 && c < C - 1 ? jitter(k * 17 + c) * 0.36 : 0)) / (C - 1))
  // Leave room on the scan for each 45° bevel. Collapsing the front bevel
  // to one texture coordinate made its tangent frame singular in grazing light.
  const acrossFace = (c: number) => 0.027 + 0.946 * (across(c) + h - e) / (high - 2 * e)
  for (let c = 0; c < C; c++) ring.push([across(c), t, 0, 1, acrossFace(c), c])
  ring.push([h, t - e, 1, 0, 1, C - 1], [h, -t + e, 1, 0, 0.92, C - 1])
  for (let c = C - 1; c >= 0; c--) ring.push([across(c), -t, 0, -1, acrossFace(c), c])
  ring.push([-h, -t + e, -1, 0, 0.08, 0], [-h, t - e, -1, 0, 0, 0])
  const tint = new THREE.Color(TINT[k % TINT.length]).multiplyScalar(0.82 + noise(k * 3 + 1) * 0.3), wave = (x: number) => Math.sin(x * 5 + k) * 0.003
  // It breaks along the grain: a few long teeth, many short ones, and askew. The stump is longer behind than in front, so that its raw wood looks into the room.
  const lean = jitter(k * 2.3) * 0.03
  const stump = Math.abs(crack + end * long / 2), most = 0.185 - stump, front = Array.from({ length: C }, (_, c) => crack + end * Math.min(most - 0.012, lean * (c / (C - 1) - 0.5) + (c % 2 ? 0.004 + 0.04 * noise(k * 3 + c) ** 2.2 : -0.004 - 0.034 * noise(k * 5 + c) ** 2))), back = front.map((x, c) => x + end * Math.min(most - (x - crack) * end, 0.005 + 0.024 * noise(k * 7 + c * 3)))
  const torn = (j: number) => ring[j][1] > 0 ? front[ring[j][5]] : back[ring[j][5]]
  // Its ends were sawn, some of them askew, and have worn since.
  const rag = (side: number) => (j: number) => side * (long / 2 + ring[j][0] / h * jitter(k * 13 + side * 3) * (side === end && k % 3 === 0 ? 0.04 : 0.008) + jitter(k * 19 + side * 7 + ring[j][5] * 3) * 0.004)
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, a: number, kind: number, u = 0, w = 0) => { out.p.push(x, y, z); out.n.push(nx, ny, nz); out.uv.push(u, w); out.c.push(c.r, c.g, c.b, a); out.k.push(kind); return out.p.length / 3 - 1 }
  const dull = new THREE.Color(tint.r * 0.75, tint.g * 0.7, tint.b * 0.6)
  // Only the torn end has a point for each tooth. From there on a plank is a box with its bevels: these points of the ring.
  const plain = [0, C - 1, C, C + 1, C + 2, 2 * C + 1, 2 * C + 2, 2 * C + 3], whole = ring.map((_, j) => j)
  function piece(at: ((j: number) => number)[], cap: number) { // from the left to the right, and a cap on the outer end
    const sets = at.map(x => { const on = x === torn ? whole : plain, base = out.p.length / 3; for (const j of on) { const [y, z, ny, nz, u] = ring[j], px = x(j); put(px, y + wave(px), z, 0, ny, nz, tint, 1, KIND.wood, mix(u0, u1, u), px / 2 + shift) } return { on, base } })
    /** Joins two rings, the left one first. Between two corners of the box the longer row goes to the nearest of the shorter one. */
    const join = (a: (typeof sets)[number], b: (typeof sets)[number], to: number[]) => { for (let m = 0; m < 8; m++) {
      const row = ({ on, base }: typeof a) => { const from = on.indexOf(plain[m]), end = on.indexOf(plain[(m + 1) % 8]), n = (end - from + on.length) % on.length; return Array.from({ length: n + 1 }, (_, i) => base + (from + i) % on.length) }, p = row(a), q = row(b)
      let i = 0, k = 0; while (i < p.length - 1 || k < q.length - 1) if (k === q.length - 1 || (i < p.length - 1 && (i + 1) / p.length <= (k + 1) / q.length)) to.push(p[i], q[k], p[++i]); else to.push(p[i], q[k], q[++k])
    } }
    for (let s = 1; s < sets.length; s++) join(sets[s - 1], sets[s], out.i)
    const mid = sets.length >> 1; if (sets.length > 2) { join(sets[0], sets[mid], out.far); join(sets[mid], sets.at(-1)!, out.far) } else join(sets[0], sets[1], out.far)
    const { base } = cap < 0 ? sets[0] : sets.at(-1)!, first = out.p.length / 3
    plain.forEach((j, m) => put(out.p[(base + m) * 3], out.p[(base + m) * 3 + 1], out.p[(base + m) * 3 + 2], cap, 0, 0, dull, 1, KIND.wood, mix(u0, u1, ring[j][4]), shift + ring[j][1] * 2))
    for (let m = 1; m < 7; m++) { const t = [first, first + (cap > 0 ? m + 1 : m), first + (cap > 0 ? m : m + 1)]; out.i.push(...t); out.far.push(...t) }
  }
  /** The torn face, which looks to `side`, and splinters that stand out of it. In a whole plank they are inside the other piece. */
  function tear(side: number, many: number, reach: number) {
    const face = (P: number[][], shade: number, far = false) => { // a flat triangle or quad, that looks to side
      const a = v.set(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]), b = n.set(P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]), m = a.cross(b).normalize(), turned = m.x * side < 0; if (turned) m.negate()
      const c = new THREE.Color(RAW[0] * shade, RAW[1] * shade, RAW[2] * shade), id = P.map(p => put(p[0], p[1], p[2], m.x, m.y, m.z, c, 1, KIND.wood, mix(u0, u1, 0.2 + 0.6 * (p[1] / high + 0.5)) + p[2] * 0.4, p[0] / 2 + shift + 0.3))
      for (let i = 2; i < id.length; i++) { const t = turned ? [id[0], id[i], id[i - 1]] : [id[0], id[i - 1], id[i]]; out.i.push(...t); if (far) out.far.push(...t) }
    }
    for (let c = 0; c < C - 1; c++) {
      const ya = c ? across(c) : -h, yb = c < C - 2 ? across(c + 1) : h
      face([[front[c], ya + wave(front[c]), t], [front[c + 1], yb + wave(front[c + 1]), t], [back[c + 1], yb + wave(back[c + 1]), -t], [back[c], ya + wave(back[c]), -t]], 0.7 + noise(k + c * 3 + side) * 0.4, true)
    }
    for (let s = 0; s < many; s++) {
      const y = mix(-h, h, (s + 0.25 + noise(k * 11 + s + side) * 0.5) / many), z = jitter(k * 9 + s) * 0.004, tip = [crack + side * reach * (0.6 + 0.4 * noise(k + s * 7 + side)), y + jitter(k + s * 5) * 0.012, z], from = crack - side * 0.03, w = 0.008 + noise(s + k) * 0.004
      const foot = [[from, y - w, z - 0.004], [from, y + w, z - 0.003], [from, y, z + 0.006]]
      for (let i = 0; i < 3; i++) { const a = foot[i], b = foot[(i + 1) % 3]; face([a, b, tip], 0.75 + 0.25 * noise(k + s + i)) }
    }
  }
  const start = out.p.length / 3, sign = -end, inner = (s: number) => () => mix(crack + end * 0.06, end * long / 2, s / (rings - 1)), mark = () => out.p.length / 3 - start, marks: number[] = []
  piece(end > 0 ? [rag(sign), torn] : [torn, rag(sign)], sign); marks.push(mark()); tear(end, 2, most); marks.push(mark())
  const all = [torn, ...Array.from({ length: rings - 2 }, (_, s) => inner(s + 1)), rag(end)]
  piece(end > 0 ? all : all.reverse(), end); marks.push(mark()); tear(sign, 3, 0.1); marks.push(mark())
  // Dark heads, and a bright shaft that one sees only as long as the nail is not in.
  // One raised rim with a hard normal split keeps the underside off the timber.
  const pin = lathe([[0, -0.064], [0.0032, -0.056], [0.0032, 0]], 3), cap = lathe([[0, 0], [0.0098, 0.0015], [0.0098, 0.0015], [0, 0.0055]], 5), foot = pin.p.length
  const nail: Geo = { p: [...pin.p, ...cap.p], n: [...pin.n, ...cap.n], uv: [...pin.uv, ...cap.uv], i: [...pin.i, ...cap.i.map(i => i + foot / 3)] }, head = new THREE.Color(0.9, 0.88, 0.85), shaft = new THREE.Color(0.5, 0.5, 0.48)
  for (const [x, y] of nails) {
    const at = out.p.length / 3
    for (let j = 0; j < nail.p.length; j += 3) put(x + nail.p[j], y + nail.p[j + 2], t + nail.p[j + 1], nail.n[j], nail.n[j + 2], nail.n[j + 1], j < foot ? shaft : head, j < foot ? 0.4 : 1, j < foot ? KIND.plain : KIND.steel, k * 0.1 + nail.uv[j / 3 * 2], nail.uv[j / 3 * 2 + 1])
    for (let j = 0; j < nail.i.length; j += 3) out.i.push(at + nail.i[j], at + nail.i[j + 2], at + nail.i[j + 1])
    marks.push(mark())
  }
  return [marks[0], marks[1], marks[2], marks[3], marks[5], marks[7]]
}

const newBody = (long: number, high: number): Body => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), spin: new THREE.Vector3(), settle: 0, still: true, inside: true, long, high })
/** How much of what HELD says is left after so many blows, a part of one included. */
const held = (seat: number) => { const i = Math.min(2, Math.floor(seat)); return mix(HELD.left_[i], HELD.left_[i + 1], seat - i) }
const landed = (p: number) => { let c = 0; for (const b of BOARDS.blows) if (p >= b) c++; return c }

interface Reach { plank: number; who: number; low: boolean; x: number; apart: number; on: [number, number]; from: THREE.Vector3 }
const reach = (): Reach => ({ plank: -1, who: -1, low: false, x: 0, apart: 0.16, on: [0, 0], from: new THREE.Vector3(0, 1.6, -0.35) })
function copy(to: Reach, from: Reach) { to.plank = from.plank; to.who = from.who; to.low = from.low; to.x = from.x; to.apart = from.apart; to.on[0] = from.on[0]; to.on[1] = from.on[1]; to.from.copy(from.from) }

class Window {
  readonly root: THREE.Group
  readonly mesh: THREE.Mesh
  readonly planks: Plank[] = []
  /** The most that any of its planks is pulled at. pull: seconds from one pull to the next, take: seconds for one plank. */
  strain = 0; rattle = 0; pull = PULL.walk[0]; take = PULL.walk[1]
  /** strain and rattle a step ago. */
  strain0 = 0; rattle0 = 0
  readonly near: THREE.Vector3
  /** The hands as they are drawn, and as they are in this step and were in the one before. */
  readonly grip: Grip; readonly hand = reach(); readonly hand0 = reach()
  /** How high the lintel is over the floor. */
  readonly top: number
  /** What the zombies are told about it. */
  readonly told: Held = { on: [0, 0], at: [new THREE.Vector3(), new THREE.Vector3()], turn: [new THREE.Quaternion(), new THREE.Quaternion()] }
  private readonly rest: Float32Array; private readonly restN: Float32Array
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute
  readonly spot: WindowSpot; readonly index: number
  constructor(ctx: Ctx, look: Look, material: THREE.Material, spot: WindowSpot, index: number) { this.spot = spot; this.index = index
    this.root = anchor(spot, `boards:${spot.id}`)
    const side = spot.width / 2 + 0.12, wall = Math.max(wallAt(ctx.world, spot, side, spot.sill + 0.5), wallAt(ctx.world, spot, -side, spot.sill + 0.5))
    // The contract gives the sill. The top is where a ray up through the opening meets the lintel.
    const up = ctx.world.ray(v.copy(spot.position).setY(spot.position.y + spot.sill + 0.2), Y, 2.4), top = spot.sill + (up ? 0.2 + up.distance : 1.25)
    this.top = top
    this.near = spot.position.clone().addScaledVector(facing(spot.yaw, f), wall)
    this.grip = { ...reach(), id: spot.id, root: this.root, at: [new THREE.Vector3(), new THREE.Vector3()], q: [new THREE.Quaternion(), new THREE.Quaternion()] }
    const out: Out = { p: [], n: [], uv: [], c: [], k: [], i: [], far: [] }, pitch = (top - spot.sill) / MAX_BOARDS, odd = noise(index * 3.1) > 0.5 ? 1 : -1
    for (let i = 0; i < MAX_BOARDS; i++) {
      const k = index * 6 + i, long = spot.width + mix(BOARDS.lap[0], BOARDS.lap[1], noise(k * 1.3 + 5)), high = clamp(pitch * (0.72 + noise(k * 2.1) * 0.2), 0.09, 0.24), start = out.p.length / 3
      // The last two come loose at opposite ends: one of them stands out towards you, from wherever you look along the wall.
      const end = i < 2 ? i ? -odd : odd : jitter(k * 5.3) > 0 ? 1 : -1, stump = mix(STUMP.long[0], STUMP.long[1], noise(k * 4.1)), crack = -end * (long / 2 - stump)
      const nails = ([[-end, -1], [-end, 1], [end, -1], [end, 1]] as const).map(([sx, sy]): [number, number] => [sx * (long / 2 - 0.052 - noise(k * 7 + sx + sy * 2) * 0.024), sy * high / 2 * (0.35 + noise(k + sx * sy) * 0.25)])
      const parts = plankShape(long, high, k, end, crack, nails, out), over = i > 3 ? 1 : 0, slot = SLOT[i]
      // Pairs on the same face of the jamb share a slope. Spend only the
      // clearance left above the sawn edge on offset and independent tilt.
      const slope = jitter((index * 3 + Math.floor(slot / 2)) * 3.7 + 1) * (over ? 0.11 : 0.05)
      const room = Math.max(0, (pitch - high) / 2 - 0.006), x = jitter(k + 0.5) * 0.05
      const y = spot.sill + pitch * (slot + 0.5) + Math.tan(slope) * x + jitter(k * 1.9) * room * 0.28
      const home = new THREE.Vector3(x, y, wall + BOARDS.thick * (0.5 + over) + over * 0.003)
      const homeQ = new THREE.Quaternion().setFromAxisAngle(Z, slope + jitter(k * 3.7 + 1) * room * 0.68 / (long / 2 + 0.12))
      this.planks.push({
        state: At.On, i, long, high, home, homeQ, from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), body: newBody(long, high), stub: newBody(stump + 0.03, high), apart: false, left: 0, droop: 0, stubFrom: new THREE.Vector3(), stubQ: new THREE.Quaternion(),
        end, crack, middle: -end * (long - stump) / 2, up: slot > 3 ? -1 : 1, edge: slot > 3 ? -1 : 1, p: 1, auto: false, wait: 0, bend: 0, struck: 3, seat: 3, strain: 0, work: 0, beat: 0, brink: 0, gape: 0, gapeV: 0, hang: 0, hangV: 0, loosenedAt: MAX_BOARDS, nails, live: true, start, parts, was: MOVES.map(() => 0), now: MOVES.map(() => 0),
      })
    }
    // In a full window the fingers take the side on which there is more room between the planks.
    const [, , , above, below, mid] = this.planks, room = (a: Plank, b: Plank) => Math.abs(a.home.y - b.home.y) - (a.high + b.high) / 2
    if (room(below, mid) > room(above, mid)) mid.edge = -1
    this.rest = new Float32Array(out.p); this.restN = new Float32Array(out.n)
    const g = new THREE.BufferGeometry()
    // The near and far meshes share a material across every window. Tag both halves
    // of each plank so a crossing board never picks up the support hand's shadow.
    const timber = new Uint16Array(out.p.length / 3)
    for (const k of this.planks) timber.fill(index * MAX_BOARDS + k.i, k.start, k.start + k.parts[5])
    g.setAttribute('timber', new THREE.BufferAttribute(timber, 1))
    // Offsets from the two nails on this piece, in the original plane of the
    // wood. The stain follows the grain even when the timber bends and splits.
    const holes = new Float32Array(timber.length * 4), edge = new Float32Array(timber.length * 2)
    for (const k of this.planks) {
      for (let i = 0; i < k.parts[3]; i++) {
        const j = k.start + i, x = out.p[j * 3], y = out.p[j * 3 + 1]
        const a = i < k.parts[1] ? 0 : 2
        for (let b = 0; b < 2; b++) {
          const nail = k.nails[a + b]
          holes[j * 4 + b * 2] = x - nail[0]
          holes[j * 4 + b * 2 + 1] = y - nail[1]
        }
        edge[j * 2] = y
        edge[j * 2 + 1] = k.high / 2
      }
    }
    g.setAttribute('holes', new THREE.BufferAttribute(holes, 4))
    g.setAttribute('across', new THREE.BufferAttribute(edge, 2))
    g.setAttribute('position', (this.pos = new THREE.BufferAttribute(new Float32Array(out.p), 3).setUsage(THREE.DynamicDrawUsage)))
    g.setAttribute('normal', (this.nor = new THREE.BufferAttribute(new Float32Array(out.n), 3).setUsage(THREE.DynamicDrawUsage)))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 4)); g.setAttribute('kind', new THREE.Float32BufferAttribute(out.k, 1)); g.setIndex(out.i)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spot.sill * 0.6, 0.4), 3)
    this.mesh = new THREE.Mesh(g, material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = this.root.name
    const lean = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) lean.setAttribute(name, a); lean.setIndex(out.far); lean.boundingSphere = g.boundingSphere
    look.solid.ease(this.mesh, lean, new THREE.Sphere(new THREE.Vector3(0, (spot.sill + top) / 2, wall), spot.width / 2))
    this.root.add(this.mesh); show(look, this.root)
  }
  get count() { let c = 0; for (const p of this.planks) if (p.state === At.On || (p.state === At.Hands && p.auto)) c++; return c }
  /** Puts the points of one plank where its two pieces are. The larger one is bent. */
  write(k: Plank) {
    const { body, crack, bend, start: s, parts: p } = k, far = k.long - Math.abs(crack + k.end * k.long / 2), out = held(k.seat) * HELD.nail
    const large = k.state !== At.Off ? body : null, small = large || k.apart ? k.stub : null
    // The torn faces lie a little inside the wood until it splits, or their edges would shine through the seam.
    const tuck = k.apart ? 0 : 1 - smooth(k.strain, SPLIT - 0.08, SPLIT)
    this.piece(s, s + p[0], small, k.middle, 0, 1, 0, 0, 0, 0); this.piece(s + p[0], s + p[1], small, k.middle, 0, 1, 0, 0, 0, -k.end * tuck)
    this.piece(s + p[1], s + p[2], large, 0, crack, k.end, far, bend, 0, 0); this.piece(s + p[2], s + p[3], large, 0, crack, k.end, far, bend, 0, k.end * tuck)
    this.piece(s + p[3], s + p[4], small, k.middle, 0, 1, 0, 0, out, 0); this.piece(s + p[4], s + p[5], large, 0, crack, k.end, far, bend, out, 0)
  }
  private piece(from: number, to: number, b: Body | null, middle: number, crack: number, end: number, far: number, bend: number, out: number, tuck: number) {
    const P = this.pos.array as Float32Array, N = this.nor.array as Float32Array, R = this.rest, RN = this.restN
    if (!b) { P.fill(0, from * 3, to * 3); return }
    // The turn as a matrix, once for all of its points.
    const e = turn.makeRotationFromQuaternion(b.q).elements, [a, d, g, , h, j, l, , o, r, t] = e, X0 = b.pos.x, Y0 = b.pos.y, Z0 = b.pos.z, thin = 1 - 0.35 * Math.abs(tuck), tall = 0.6 + 0.4 * thin, shift = tuck * 0.006 - middle, bent = far > 0 && bend !== 0
    for (let i = from * 3, last = to * 3; i < last; i += 3) {
      const x = R[i] + shift, y = R[i + 1] * tall; let z = R[i + 2] * thin + out, nx = RN[i], ny = RN[i + 1], nz = RN[i + 2]
      if (bent) { // A bow from the place where it breaks to its loose end.
        const u = clamp((R[i] - crack) * end / far); z += bend * 4 * u * (1 - u); nx -= nz * bend * 4 * (1 - 2 * u) * end / far; const k = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= k; ny *= k; nz *= k
      }
      P[i] = a * x + h * y + o * z + X0; P[i + 1] = d * x + j * y + r * z + Y0; P[i + 2] = g * x + l * y + t * z + Z0
      N[i] = a * nx + h * ny + o * nz; N[i + 1] = d * nx + j * ny + r * nz; N[i + 2] = g * nx + l * ny + t * nz
    }
  }
  flush() { this.pos.needsUpdate = this.nor.needsUpdate = true }
}

export function createBoards(ctx: Ctx, look: Look, bits: Bits): Boards {
  const windows = new Map<WindowId, Window>(), material = look.own('boards'); let index = 0
  // Only the timber receives this soft contact. The hand is drawn through a different
  // lens, so centre it on the world-space grip and scale the penumbra with distance.
  const palm = new THREE.Vector4(0, 0, 0, 0), heldTimber = { value: -1 }, before = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    shader.uniforms.boardPalm = { value: palm }
    shader.uniforms.heldTimber = heldTimber
    shader.vertexShader = 'attribute float timber; attribute vec4 holes; attribute vec2 across; uniform float heldTimber; varying float vHeldTimber; varying vec4 vHoles; varying vec2 vAcross;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvHoles = holes; vAcross = across; vHeldTimber = abs(timber - heldTimber) < .5 ? 1. : 0.;')
    shader.fragmentShader = '#define CRATE_PLANK\nuniform vec4 boardPalm; varying float vHeldTimber; varying vec4 vHoles; varying vec2 vAcross;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (boardPalm.w > 0. && vHeldTimber > .5) {
        vec3 at = (viewMatrix * vec4(boardPalm.xyz, 1.)).xyz;
        vec3 d = (-vViewPosition - at) / max(.55, -at.z);
        d.y += .033;
        d *= vec3(6., 8., 13.);
        outgoingLight *= 1. - .54 * boardPalm.w * (1. - smoothstep(.05, 1., dot(d,d)));
      }
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'stations|boards'
  for (const s of ctx.world.windows) if (!s.open) windows.set(s.id, new Window(ctx, look, material, s, index++))
  const grips = Array.from(windows.values(), w => w.grip)
  const work: NonNullable<Boards['work']> = { point: new THREE.Vector3(), hold: new THREE.Vector3(), normal: new THREE.Vector3(), p: 0 }
  const hint = new Map<WindowId, THREE.Vector3>()
  /** What the player nails up, where, and how long the hammer still rests on it when it is up. */
  let holding: Plank | null = null, holdAt: Window | null = null, linger = 0
  const want = (w: Window) => clamp(ctx.rules.boards.get(w.spot.id) ?? MAX_BOARDS, 0, MAX_BOARDS)
  /** Keep each surviving board on its own nails, even as the player fills in the gaps. */
  const slack = (k: Plank) => LOOSE.much[k.loosenedAt]
  // Pulls can leave a set even at three and four boards. On the inner
  // course, keep that set within the 3 mm gap to the next layer. At three
  // boards the tip moves 0.42 × 75 mm × 0.05 × 1.42, about 2.2 mm.
  // The shake itself still uses the full impulse.
  const sag = (k: Plank) => slack(k) * (k.loosenedAt <= 2 ? 1 : 0.05)
  const gapeOf = (k: Plank) => sag(k) * LOOSE.off * (single(k) ? LOOSE.out[k.i] : 0.9 + 0.1 * noise(k.i + k.long * 9)), hangOf = (k: Plank) => sag(k) * (single(k) ? LOOSE.low[k.i] : 0.018)
  /** The next one to go hangs from a single nail when the window is about to fall. */
  const single = (k: Plank) => k.loosenedAt <= 2 && k.i === k.loosenedAt - 1

  // ---------------------------------------------------------------- where a plank is
  /** Its stump is where the whole plank has it. */
  function join(k: Plank) { k.stub.q.copy(k.body.q); k.stub.pos.set(k.middle, 0, 0).applyQuaternion(k.body.q).add(k.body.pos) }
  /** On the wall: home, but for what has worked loose and what the hammer has not driven in yet. Writes O and Q. */
  function hung(k: Plank, gape: number, hang: number) {
    const [x, y] = k.nails[1], h = held(k.seat)
    // Turned about the nail that still holds.
    Q.setFromAxisAngle(Y, -k.end * gape / (k.long - 0.07)).multiply(q1.setFromAxisAngle(Z, -k.end * hang)).multiply(k.homeQ)
    O.set(x, y, 0).applyQuaternion(k.homeQ).add(k.home).sub(v.set(x, y, 0).applyQuaternion(Q)); O.z += gape * 0.42
    if (h > 0) { Q.premultiply(q1.setFromAxisAngle(Z, h * HELD.turn)).premultiply(q1.setFromAxisAngle(Y, -h * (HELD.right - HELD.left) / k.long)); O.z += h * (HELD.right + HELD.left) / 2 }
  }
  /** Even a tilted plank rests on its nail until an attacker shakes the frame. */
  function loose(k: Plank, t: number, strain: number) {
    const shiver = slack(k) * strain
    hung(k, k.gape + shiver * 0.009 * Math.sin(t * 31 + k.i * 2), k.hang + shiver * 0.012 * Math.sin(t * 23 + k.i))
  }
  /** The next plank to go, from where it hangs. One end holds and cracks; with every pull the other one comes further off the wall and higher or lower. */
  function strained(k: Plank) {
    const { body, stub, end, strain, brink } = k, a = strain * strain, x = k.beat % 1, heave = 0.18 + LAST.heave * brink, jerk = x < heave ? smooth(x / heave) : Math.pow(1 - smooth((x - heave) / (1 - heave)), 1.6), open = smooth(strain, SPLIT, 0.95) * (0.012 + 0.02 * jerk) * (1 + LAST.crack * brink)
    const swing = a * (0.045 + 0.135 * jerk), tilt = a * (0.05 + 0.05 * jerk), twist = a * jerk * 0.2
    k.bend = a * (0.012 + 0.045 * jerk) * (1 + LAST.bow * brink)
    // The stump leans along a little. The rest turns about the crack, and the crack opens.
    stub.q.copy(q1.setFromAxisAngle(Y, -end * swing * (0.12 + LAST.lean * brink))).multiply(Q); stub.pos.set(k.middle, 0, 0).applyQuaternion(Q).add(O)
    body.q.setFromAxisAngle(Y, -end * swing).multiply(q1.setFromAxisAngle(Z, end * k.up * tilt)).multiply(Q).multiply(q1.setFromAxisAngle(X, twist))
    body.pos.set(k.crack, 0, 0).applyQuaternion(Q).add(O).sub(v.set(k.crack - end * open, 0, 0).applyQuaternion(body.q)); body.pos.z += twist * k.high / 2
  }
  /** In the hands: p from 0 to 1 driven home. */
  function pose(k: Plank) {
    const up = smooth(k.p / BOARDS.raise), arc = Math.sin(up * Math.PI), b = k.body
    hung(k, 0, 0); b.pos.lerpVectors(k.from, O, up); b.pos.y += arc * 0.12; b.pos.z += arc * 0.1; b.q.slerpQuaternions(k.fromQ, Q, up)
    if (!k.apart) { join(k); return }
    // What still hung on the wall or lay on the floor goes into the new plank while that comes up.
    const in_ = smooth(k.p / (BOARDS.raise * 0.7)); v.set(k.middle, 0, 0).applyQuaternion(b.q).add(b.pos); k.stub.pos.lerpVectors(k.stubFrom, v, in_); k.stub.q.slerpQuaternions(k.stubQ, b.q, in_); if (in_ >= 1) k.apart = false
  }
  /** One step of a fall. home is as near to the wall as it can be. */
  function fall(b: Body, i: number, home: number, dt: number) {
    b.vel.y -= 9.8 * dt; if (!b.inside && b.vel.z > -3.4) b.vel.z -= 15 * dt; b.pos.addScaledVector(b.vel, dt)
    const spin = b.spin.length(); if (spin > 1e-4) b.q.premultiply(q1.setFromAxisAngle(v.copy(b.spin).divideScalar(spin), spin * dt))
    if (!b.inside) return
    // How far it reaches below its middle, the way it lies now.
    const low = Math.abs(v.set(b.long / 2, 0, 0).applyQuaternion(b.q).y) + Math.abs(v.set(0, b.high / 2, 0).applyQuaternion(b.q).y) + BOARDS.thick / 2
    if (b.pos.z < home) { b.pos.z = home; b.vel.z = Math.abs(b.vel.z) * 0.3 }
    if (b.pos.y < low) {
      b.pos.y = low; if (b.vel.y < -0.5) b.vel.y *= -0.28; else b.vel.y = 0
      b.vel.x *= 0.72; b.vel.z *= 0.72; b.spin.multiplyScalar(0.6)
    }
    if (b.pos.y <= low + 0.01 || b.settle > 0) {
      // Lies down on the face that is nearest to the floor.
      n.copy(Z).applyQuaternion(b.q); q2.setFromUnitVectors(n, v.copy(Y).multiplyScalar(n.y < 0 ? -1 : 1)).multiply(b.q)
      const a = 1 - Math.exp(-9 * dt); b.q.slerp(q2, a); b.settle += dt
      if (b.settle > 1.4) { b.still = true; b.pos.y = BOARDS.thick / 2 + 0.002 + i * 0.002; b.q.copy(q2) }
    }
  }
  function let_(b: Body) { b.settle = 0; b.still = false; b.inside = true }

  // ---------------------------------------------------------------- what happens to it
  function rest(k: Plank) { k.state = At.On; k.strain = k.work = k.beat = k.brink = k.bend = 0; k.p = 1; k.auto = false; k.apart = false; k.live = true }
  /** Off the wall with a crack: it breaks at its weakest place. dir is where it is pulled, in the world. */
  function tear(w: Window, k: Plank, dir: THREE.Vector3 | null) {
    // Behind the last one they push, so it bursts into the room with whoever held it.
    const last = !k.i && !want(w), inward = dir && !last ? Math.sign(dir.dot(facing(w.spot.yaw, f)) || 1) : 1, s = k.i * 3.3 + ctx.now, b = k.body, floor = w.spot.position.y
    hung(k, k.gape, k.hang); if (k.strain) strained(k); else { b.pos.copy(O); b.q.copy(Q); join(k) }
    k.state = At.Loose; let_(b); b.inside = inward > 0; k.auto = false; k.strain = k.work = k.beat = k.brink = 0
    // Into the room it flies. Outwards it is pulled through the opening, one end first.
    b.vel.set(inward > 0 ? jitter(s) * 0.7 : k.end * 0.5, 0.7 + noise(s + 1) * 0.9, inward > 0 ? 1.7 + noise(s + 2) * 1.3 : 0.2); b.spin.set(inward * (inward > 0 ? 3 + noise(s + 3) * 4 : 1), jitter(s + 4) * (inward > 0 ? 2.4 : 0.5), inward > 0 ? jitter(s + 5) * 3.5 : -k.end * (3.6 + noise(s + 3) * 1.4))
    keep(k); k.apart = true; k.droop = 0; k.left = mix(STUMP.hangs[0], STUMP.hangs[1], noise(s + 6)); let_(k.stub); k.stubFrom.copy(k.stub.pos); k.stubQ.copy(k.stub.q)
    if (last) { b.vel.set(jitter(s) * 0.4, LAST.up + noise(s + 1) * 0.5, LAST.in + noise(s + 2) * 0.5); b.spin.set(4.5 + noise(s + 3) * 2, jitter(s + 4) * 1.6, -k.end * (1.6 + noise(s + 5) * 1.4)); burstOpen(w, k) }
    if (holding === k) holding = null
    w.root.localToWorld(r.set(k.crack, 0, BOARDS.thick).applyQuaternion(Q).add(O)); facing(w.spot.yaw, f).multiplyScalar(1.5); f.y = 0.9
    bits.burst('splinter', 9, r, f, 1.4, floor, 0.06); bits.burst('chip', 9, r, f, 1.1, floor, 0.07); bits.burst('dust', 10, r, f.multiplyScalar(0.35), 0.4, floor, 0.1)
    w.root.localToWorld(r.set(k.end * k.long * 0.45, 0, 0).applyQuaternion(Q).add(O)); facing(w.spot.yaw, f).multiplyScalar(inward * 1.4); f.y = 0.7; bits.burst('splinter', 6, r, f, 1.2, floor)
    w.rattle = 1; shake(w, k, 0.75)
  }
  /** The window is open. What was left on the wall comes down with the last plank, sea water comes in with them, and dirt falls out of the lintel. */
  function burstOpen(w: Window, last: Plank) {
    const floor = w.spot.position.y
    last.left = 0; last.stub.vel.set(-last.end * 0.5, 0.9, 1.2); last.stub.spin.set(5, 2, last.end * 6)
    for (const o of w.planks) if (o !== last && o.apart && o.left > 0) o.left = 0.04 + 0.22 * noise(o.i * 3 + ctx.now)
    w.root.localToWorld(r.copy(last.body.pos)); r.y += 0.12; facing(w.spot.yaw, f).multiplyScalar(1.9); f.y = 1.1
    bits.burst('splinter', 14, r, f, 1.7, floor, 0.22); bits.burst('chip', 10, r, f, 1.5, floor, 0.25); bits.burst('drop', 26, r, f, 1.3, floor, 0.24); lintel(w, 9)
  }
  /** Dirt trickles out of the joint over the window. */
  function lintel(w: Window, n: number) {
    f.set(0, -0.2, 0)
    for (const x of [-0.36, -0.1, 0.16, 0.4]) { w.root.localToWorld(r.set(x * w.spot.width, w.top + 0.02, w.planks[0].home.z + 0.02)); bits.burst('dust', n, r, f, 0.16, w.spot.position.y, 0.07); bits.burst('grit', Math.ceil(n / 3), r, f, 0.22, w.spot.position.y, 0.07) }
  }
  /** What hangs loosely in this window gets a knock. */
  function shake(w: Window, but: Plank, much: number) {
    const c = want(w)
    for (const o of w.planks) if (o.state === At.On) {
      // A pull can loosen old nails, never drive them back in.
      o.loosenedAt = Math.min(o.loosenedAt, c)
      if (o === but) continue
      const a = slack(o) * much
      o.gapeV += a * (0.7 + 0.6 * noise(o.i)); o.hangV += a * jitter(o.i * 3 + o.beat + ctx.now) * 0.9
    }
  }
  /** Into the hands: from the floor if it lies there, else from beside the player. */
  function lift(w: Window, k: Plank, auto: boolean, wait: number) {
    if (k.state === At.Loose && k.body.inside && k.body.settle > 0) { k.from.copy(k.body.pos); k.fromQ.copy(k.body.q) } else {
      v.copy(ctx.player.position); w.root.worldToLocal(v)
      if (auto || v.distanceTo(k.home) > 4 || v.z < 0.3) v.set(k.home.x + jitter(k.i) * 0.5, k.home.y - 0.7, k.home.z + 1)
      else v.set(v.x + 0.35, v.y + 0.75, Math.max(v.z - 0.35, 0.35))
      k.from.copy(v); k.fromQ.setFromAxisAngle(n.set(0.3, 0.4, 1).normalize(), 1.1)
    }
    if (k.apart) { k.stubFrom.copy(k.stub.pos); k.stubQ.copy(k.stub.q) }
    k.state = At.Hands; k.p = 0; k.auto = auto; k.wait = wait; k.bend = 0; k.struck = k.seat = 0; k.gape = k.gapeV = k.hang = k.hangV = 0; k.loosenedAt = MAX_BOARDS; keep(k)
  }
  /** Out of the hands, onto the floor. */
  function drop(k: Plank) { if (holding === k) holding = null; k.state = At.Loose; let_(k.body); if (k.apart) { k.left = 0; let_(k.stub); k.stub.vel.set(0, 0, 0.3); k.stub.spin.set(1, 0, 1) } }
  /** p moves on. For every blow that lands on the way the nails and the plank go in by a step, and dust and chips come off. */
  function drive(w: Window, k: Plank, p: number) {
    const was = k.struck; k.p = p; k.struck = landed(p); if (k.struck <= was) return
    const [x, y] = k.nails[k.end > 0 ? 2 : 0]; w.root.localToWorld(r.set(x, y, BOARDS.thick).applyQuaternion(k.body.q).add(k.body.pos)); facing(w.spot.yaw, f).multiplyScalar(0.9); f.y = 0.35
    bits.burst('chip', 3 + k.struck, r, f, 0.8, w.spot.position.y, 0.015); bits.burst('dust', 6 + 2 * k.struck, r, f.multiplyScalar(0.3), 0.3, w.spot.position.y, 0.05)
    // Dust out of the joints of the wall, along the whole plank.
    if (k.struck > 1) for (const side of [-0.45, 0.45]) { w.root.localToWorld(r.set(side * k.long, -k.high / 2, 0).applyQuaternion(k.body.q).add(k.body.pos)); bits.burst('dust', 4, r, f.set(0, -0.1, 0), 0.25, w.spot.position.y, 0.08) }
  }
  const boarding = (w: Window) => { const p = ctx.rules.prompt; return !!p && p.kind === 'board' && ctx.rules.progress > 0 && nearest(p.id) === w }
  function nearest(id: string): Window | null {
    const same = windows.get(id); if (same) return same
    let best: Window | null = null, far = 3.5
    for (const w of windows.values()) { if (id.endsWith(w.spot.id)) return w; const d = w.near.distanceTo(ctx.player.position); if (d < far) { far = d; best = w } }
    return best
  }
  /** Who of the drowned works at the planks: the one that already does, or else the one nearest to the middle. */
  function puller(w: Window, c: number): ZombieView | null {
    if (!c) return null
    if (c < MAX_BOARDS) { v.copy(ctx.player.position); w.root.worldToLocal(v); if (v.z > -0.2 && v.z < NEAR.deep && Math.abs(v.x) < w.spot.width / 2 + NEAR.side && Math.abs(v.y) < 1.2) return null }
    let best: ZombieView | null = null, far = Infinity
    for (const z of ctx.zombies.list) {
      if (z.state !== 'window' || (z.position.distanceToSquared(w.spot.outside) > 2.6 && z.position.distanceToSquared(w.spot.position) > 2.6)) continue
      v.copy(z.position); w.root.worldToLocal(v); if (v.z > -0.25) continue // it is on its way in
      const d = z.id === w.hand.who ? -1 : Math.abs(v.x); if (d < far) { far = d; best = z }
    }
    return best
  }
  /** The hands: they let go of a plank that is gone, draw back, and come over the edge of the next one. */
  function seize(w: Window, z: ZombieView | null, next: number, dt: number) {
    // From one that stands to one that crawls it is not the same pair of hands: the old ones go back before the new ones come, or claws would be on the plank from one step to the next.
    const g = w.hand, low = z?.gait === 'crawl', fresh = low !== g.low; if (fresh && g.on[0] + g.on[1] > 0) z = null
    // Who crawls lies below the sill. With two planks left nothing would hide that no body hangs on those arms.
    const on = z && w.planks[next].state === At.On && !(low && next === 1) ? next : -1
    if (z) {
      v.copy(z.position); w.root.worldToLocal(v); const x = clamp(v.x, -w.spot.width / 2 + 0.32, w.spot.width / 2 - 0.32), here = (z.id !== g.who || fresh) && g.on[0] + g.on[1] === 0
      g.x += (x - g.x) * (here ? 1 : 1 - Math.exp(-6 * dt)); v.x = x; v.y += low ? 0.9 : 1.46; v.z += 0.33; if (here) g.from.copy(v); else g.from.lerp(v, 1 - Math.exp(-6 * dt)); g.who = z.id; g.low = low
      // Nobody has seen those hands yet: they come from here, and not from where the last ones went.
      if (here) { w.hand0.x = x; w.hand0.from.copy(v) }
    } else if (g.on[0] + g.on[1] === 0) g.who = -1
    if (g.plank !== on && g.on[0] + g.on[1] === 0) g.plank = on
    // One hand is a little quicker than the other. Through a wide gap they feel their way in with one arm: then a single hand holds, and the other one comes for the last pulls.
    // Which arm that is one cannot see from here, so the one that holds stays near the middle.
    const free = on >= 0 && on < 4 && w.planks[on].work < 0.86 ? g.who % 2 : -1
    const apart = free < 0 ? 0.16 : 0.07; g.apart += (apart - g.apart) * (g.on[0] + g.on[1] === 0 ? 1 : 1 - Math.exp(-9 * dt))
    for (let s = 0; s < 2; s++) g.on[s] = clamp(g.on[s] + (on >= 0 && g.plank === on && s !== free ? dt / (s ? 0.34 : 0.26) : -dt / (s ? 0.13 : 0.16)))
  }
  /** Lays them on the plank that they hold. When that has gone they stay where they were. */
  function hold(w: Window, a: number) {
    const g = w.grip, now = w.hand, was = w.hand0; copy(g, now); g.x = mix(was.x, now.x, a); g.apart = mix(was.apart, now.apart, a); g.from.lerpVectors(was.from, now.from, a); for (let s = 0; s < 2; s++) g.on[s] = mix(was.on[s], now.on[s], a)
    const k = w.planks[g.plank]; if (k?.state === At.On) lay(g, k, g.at, g.q)
  }
  /** Where the hands lie on plank k as it is now: on its edge, x along it, y over the edge and z into the room. */
  function lay(g: Reach, k: Plank, at: readonly THREE.Vector3[], q: readonly THREE.Quaternion[]) {
    const far = k.long - Math.abs(k.crack + k.end * k.long / 2)
    for (let s = 0; s < 2; s++) {
      const x = clamp(g.x + (s ? -g.apart : g.apart), -k.long / 2 + 0.25, k.long / 2 - 0.25), u = clamp((x - k.crack) * k.end / far)
      at[s].set(x, k.edge * k.high / 2 + Math.sin(x * 5) * 0.002, k.bend * 4 * u * (1 - u)).applyQuaternion(k.body.q).add(k.body.pos)
      q[s].copy(k.body.q); if (k.edge < 0) q[s].multiply(FLIP); q[s].multiply(q1.setFromAxisAngle(Z, (s ? -1 : 1) * 0.1 + jitter(k.i * 5 + s) * 0.1))
    }
  }

  /** The same for the zombies, of this step and in the world. It does not depend on what is drawn, so a run plays the same every time. */
  function tell(w: Window) {
    const g = w.hand, k = w.planks[g.plank], { on, at, turn } = w.told; on[0] = g.on[0]; on[1] = g.on[1]
    if (k?.state !== At.On) return
    loose(k, ctx.now, w.strain); if (k.strain) strained(k); else { k.body.pos.copy(O); k.body.q.copy(Q); join(k) }
    lay(g, k, at, turn); w.root.getWorldQuaternion(q2); for (let s = 0; s < 2; s++) { w.root.localToWorld(at[s]); turn[s].premultiply(q2) }
  }

  const off = [
    ctx.bus.on('board:break', e => { const w = windows.get(e.window); if (w) { let d = hint.get(e.window); if (!d) hint.set(e.window, (d = new THREE.Vector3())); d.copy(e.dir) } }),
  ]
  void off
  return {
    grips,
    get work() { return holding ? work : null },
    press(weight) {
      heldTimber.value = holding && holdAt ? holdAt.index * MAX_BOARDS + holding.i : -1
      palm.set(work.hold.x, work.hold.y, work.hold.z, holding ? smooth(weight, 0.8, 1) : 0)
    },
    nailed: id => windows.get(id)?.count ?? 0,
    gripOf(id) { for (const w of windows.values()) if (w.hand.who === id && w.hand.on[0] + w.hand.on[1] > 0) return w.told; return null },
    reset() {
      holding = holdAt = null; heldTimber.value = -1; linger = palm.w = 0; hint.clear()
      for (const w of windows.values()) {
        const c = want(w), g = w.hand; g.on[0] = g.on[1] = 0; g.plank = g.who = -1; g.low = false; copy(w.hand0, g); copy(w.grip, g); w.strain = w.rattle = w.strain0 = w.rattle0 = 0
        for (const k of w.planks) { rest(k); k.loosenedAt = c; k.struck = k.seat = 3; k.gape = gapeOf(k); k.hang = hangOf(k); k.gapeV = k.hangV = 0; if (k.i >= c) k.state = At.Off; hung(k, k.gape, k.hang); k.body.pos.copy(O); k.body.q.copy(Q); join(k); keep(k); w.write(k) }
        w.flush()
      }
    },
    step(dt) {
      if (linger > 0 && (linger -= dt) <= 0 && holding?.state === At.On) holding = null
      for (const w of windows.values()) {
        const c = want(w), dir = hint.get(w.spot.id) ?? null; let queue = 0
        for (const k of w.planks) keep(k); copy(w.hand0, w.hand); w.strain0 = w.strain; w.rattle0 = w.rattle
        // The numbers of rules are the truth. A plank that should not hang is torn off, one that should is brought.
        for (const k of w.planks) {
          if (k.i >= c && k.state === At.On) tear(w, k, dir)
          else if (k.i >= c && k.state === At.Hands && k.auto) { drop(k); k.body.vel.set(0, 0, 0.6); k.body.spin.set(1, 0, 1) }
          else if (k.i < c && k.state === At.Hands && !k.auto) { drive(w, k, 1); rest(k); if (holding === k) linger = 0.13 }
          else if (k.i < c && (k.state === At.Off || k.state === At.Loose)) lift(w, k, true, queue++ * BOARDS.stagger)
        }
        hint.delete(w.spot.id)
        // What the player holds up now is the next one.
        const next = c < MAX_BOARDS && boarding(w) ? w.planks[c] : null
        // Any other plank still in the hands is let go: the player may turn from one window to the next without a pause.
        for (const k of w.planks) if (k.state === At.Hands && !k.auto && k !== next) { const far = k.p > 0.12; drop(k); if (!far) k.state = At.Off; k.body.vel.set(0, 0.2, 0.7); k.body.spin.set(0.8, 0.3, 1.2); k.live = true }
        if (next && (next.state !== At.Hands || next.auto)) lift(w, next, false, 0)
        // The hammer rests on the last nail for a moment before it follows the next plank.
        if (next) { if (linger <= 0 || holding === next || !holding) { holding = next; holdAt = w; linger = 0 } drive(w, next, Math.min(ctx.rules.progress, 0.999)) }
        for (const k of w.planks) if (k.state === At.Hands && k.auto) { if (k.wait > 0) k.wait -= dt; else { drive(w, k, Math.min(1, k.p + dt / BOARDS.auto)); if (k.p >= 1) rest(k) } }
        // Somebody at the window: the next plank to go comes off more and more until it breaks.
        const z = puller(w, c), pulled = z ? c - 1 : -1; seize(w, z, pulled, dt)
        if (z) [w.pull, w.take] = PULL[z.gait]
        if (pulled >= 0 || w.strain) {
          w.strain = 0
          for (const k of w.planks) {
            const on = k.i === pulled && k.state === At.On, was = k.beat; if (on) { k.work += dt / w.take; k.beat += dt / w.pull }
            // Let go in the middle of a pull, it sinks back from where it is. Only then does the next pull start from the beginning.
            k.strain += ((on ? clamp(0.35 + k.work * 0.65) : 0) - k.strain) * (1 - Math.exp(-6 * dt)); k.brink += ((on && c === 1 ? 1 : 0) - k.brink) * (1 - Math.exp(-6 * dt)); if (!on && k.strain < 0.004) k.strain = k.work = k.beat = k.brink = 0
            w.strain = Math.max(w.strain, k.strain); if (!on || k.strain <= 0.3) continue
            // From the crack it crumbles all the time. Every pull shakes the window, and the end that comes loose spits splinters.
            const crumbs = k.strain > SPLIT && Math.floor(k.beat * 5) > Math.floor(was * 5), yank = Math.floor(k.beat) > Math.floor(was); if (!crumbs && !yank) continue
            facing(w.spot.yaw, f).multiplyScalar(0.5); f.y = 0.2; w.root.localToWorld(r.set(k.crack, 0, BOARDS.thick).applyQuaternion(k.body.q).add(k.body.pos)); bits.burst('splinter', 1, r, f, 0.5, w.spot.position.y, 0.07); if (!yank) continue
            w.rattle = Math.max(w.rattle, 0.35 * k.strain); shake(w, k, 0.5 * k.strain)
            bits.burst('chip', Math.round(5 * k.strain), r, f, 0.7, w.spot.position.y, 0.07); bits.burst('dust', 5, r, f, 0.3, w.spot.position.y, 0.1)
            w.root.localToWorld(r.set(k.end * k.long * 0.45, 0, BOARDS.thick).applyQuaternion(k.body.q).add(k.body.pos)); facing(w.spot.yaw, f).multiplyScalar(0.7); f.y = 0.3; bits.burst('splinter', 2 + Math.round(3 * k.strain), r, f, 0.8, w.spot.position.y)
            // At the last one the whole window gives: dirt from above with every pull, and one stump after the other lets go, the oldest first.
            if (k.brink > 0.5) { w.rattle = Math.max(w.rattle, 0.6 * k.strain); lintel(w, 3); for (let i = MAX_BOARDS - 1; i > 0; i--) { const o = w.planks[i]; if (o.apart && o.left > 0) { o.left = 0.02; break } } }
          }
        }
        w.rattle *= Math.exp(-7 * dt); if (w.rattle < 0.01) w.rattle = 0
        for (const k of w.planks) {
          if (k.seat !== k.struck && k.state !== At.Off) k.seat += clamp(k.struck - k.seat, -dt / HELD.drive, dt / HELD.drive)
          if (k.apart && k.left > 0 && k.state !== At.Hands && (k.left -= dt) <= 0) { k.stub.vel.set(0, 0, 0.45); k.stub.spin.set(1.5, 0, k.end * 2.5) }
          if (k.state !== At.On) continue
          // What is loose swings to where it hangs now, and not in one leap.
          const gape = gapeOf(k), hang = hangOf(k)
          if (Math.abs(gape - k.gape) + Math.abs(hang - k.hang) < 2e-4 && Math.abs(k.gapeV) + Math.abs(k.hangV) < 2e-3) { k.gape = gape; k.hang = hang; k.gapeV = k.hangV = 0; continue }
          k.gapeV += ((gape - k.gape) * 130 - k.gapeV * 7) * dt; k.gape = clamp(k.gape + k.gapeV * dt, 0, LOOSE.off * 1.1); if (k.gape === 0) k.gapeV = 0
          k.hangV += ((hang - k.hang) * 38 - k.hangV * 2.6) * dt; k.hang += k.hangV * dt
        }
        tell(w)
      }
    },
    frame(t, dt) {
      const a = clamp(1 - (ctx.now - t) / STEP)
      for (const w of windows.values()) {
        const strain = mix(w.strain0, w.strain, a), rattle = mix(w.rattle0, w.rattle, a); let move = false
        for (const k of w.planks) {
          const moved = between(k, a); let live = k.live || moved; k.live = moved
          if (k.state === At.On) {
            if (k.strain || strain || rattle || k.gapeV || k.hangV || k.seat < 3) live = k.live = true
            if (live) {
              loose(k, t, strain)
              if (k.strain) strained(k); else { k.body.pos.copy(O); k.body.q.copy(Q); join(k); k.bend = strain * 0.004 * Math.sin(t * 11 + k.i * 2) + rattle * 0.007 * Math.sin(t * 95 + k.i * 2) }
            }
          } else if (k.state === At.Hands) { pose(k); live = true }
          else if (k.state === At.Loose && !k.body.still) { fall(k.body, k.i, k.home.z, dt); k.bend *= Math.exp(-5 * dt); if (!k.body.inside && k.body.pos.y < -2) k.state = At.Off; if (!k.apart) join(k); live = true }
          if (k.apart && k.state !== At.Hands && !k.stub.still) {
            // The nails give slowly: it leans, and then it drops.
            if (k.left > 0) { k.droop += (0.22 - k.droop) * (1 - Math.exp(-1.3 * dt)); const [x, y] = k.nails[1]; k.stub.q.setFromAxisAngle(Z, -k.end * k.droop + rattle * 0.03 * Math.sin(t * 80)).multiply(k.stubQ); k.stub.pos.set(x - k.middle, y, 0).applyQuaternion(k.stubQ).add(k.stubFrom).sub(v.set(x - k.middle, y, 0).applyQuaternion(k.stub.q)) }
            else fall(k.stub, k.i + 6, k.home.z + 0.05, dt)
            live = true
          }
          if (live) { w.write(k); move = true }
        }
        if (move) w.flush()
        hold(w, a)
      }
      if (holding && holdAt) {
        // The hammer is in the right hand, so its nail is the lower one at the right end. It is the same one for every blow, and one sees it go in.
        const k = holding, [x, y] = k.nails[k.end > 0 ? 2 : 0], b = k.body
        work.p = k.p; holdAt.root.localToWorld(work.point.set(x, y, BOARDS.thick / 2 + 0.005 + held(k.seat) * HELD.nail).applyQuaternion(b.q).add(b.pos))
        holdAt.root.localToWorld(work.hold.set(-k.long * 0.16, k.high / 2, BOARDS.thick / 2).applyQuaternion(b.q).add(b.pos)); facing(holdAt.spot.yaw, work.normal)
      }
      for (const w of windows.values()) for (const k of w.planks) restore(k)
    },
  }
}
