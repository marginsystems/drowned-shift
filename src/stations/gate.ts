// The roller gate that machine.ts works out, drawn: slats on their hinges, drum, chain, motor and brake. Every stiff part is one piece of the batch, so none
// of them costs a draw call of its own. When the file with the solids is missing, plain shapes of the same size stand in for them.
import * as THREE from 'three'
import type { Ctx, DoorLeaf, DoorMachine, DoorSpot, Hit } from '../contract.ts'
import type { Bits } from './bits.ts'
import { clamp, jitter, Kit, lathe, mix, noise, pipe, smooth, type Geo, type Mat, type Put, type V3 } from './build.ts'
import {
  DRIVE,
  GATE,
  HEARD,
  HINGES,
  hinges,
  lifted,
  LAID,
  moment,
  RATIO,
  REST,
  roller,
  STILL,
  wheel,
  when,
  type Heard,
  type Moment,
} from './machine.ts'
import type { Look, Rect } from './materials.ts'
import type { SolidName } from './solids.ts'

const { slat: SLAT, bar: BAR, drum: DRUM, guide: GUIDE, chain: CHAIN, teeth: TEETH, run: RUN } = GATE
/** Where the lever of the limit switch turns, and how long it is. */
const LIMIT = { x: 1.45, y: RUN.limit + 0.078, z: 0.158, arm: 0.055, rest: 0.55, struck: 0.6, stud: 0.062, near: 0.016 }
/** How far round the door of the control box stands open. */
const DOOR = (105 / 180) * Math.PI
/** The wheels at the ends of the drum. They are wider than the roll ever gets, and clear the frame of the opening by a finger. */
export const HUB = { x: 1.473, r: 0.166, rim: 0.142, thick: 0.007, parts: 10 }
const BRAKE = { x: 1.93, down: 0.085, wide: 0.05, opens: 0.018 },
  BOX = { x: 1.86, y: 1.42 },
  SIDE = 1.55
const moss = 0x4f6f63,
  dark = 0x39443f

/** Does this door have the size the gate was built for, and is there room above it on the side where the drum hangs? */
export const fits = (ctx: Ctx, d: DoorSpot): boolean =>
  d.id === 'dock-shutter' &&
  Math.abs(d.size.w - GATE.opening.w) < 0.01 &&
  Math.abs(d.size.h - GATE.opening.h) < 0.01 &&
  !!ctx.world

// ---------------------------------------------------------------- slats
/** How many points a side of the sheet, the small curl and the wide one take, less one. None of them is far from the curve: a slat is a finger thick, and there are 43. */
const CUTS = (fine: boolean) => (fine ? ([3, 1, 4] as const) : ([3, 1, 3] as const))
/** The section of a slat, once round: a sheet that bulges towards the wall, a wide curl at its foot and a small one at its head that lies in the curl of the next. [y, z] */
function section(fine: boolean): { y: number; z: number; ny: number; nz: number; s: number; shade: number }[] {
  const R = SLAT.hook,
    r = SLAT.eye,
    t = SLAT.sheet,
    p = SLAT.pitch,
    pts: [number, number, number][] = [],
    [n, small, wide] = CUTS(fine)
  const belly = (y: number) => -SLAT.sag * Math.sin(Math.PI * clamp((y - R) / (p - 2 * R))) ** 0.7
  for (let i = 0; i <= n; i++) {
    const y = mix(R * 0.72, p - R * 0.9, i / n)
    pts.push([y, belly(y) - R * 0.55 * (1 - i / n) - t, 0.95])
  }
  for (let i = 0; i <= small; i++) {
    const a = mix(-0.9, 0.9, i / small)
    pts.push([p + r * Math.cos(a), r * Math.sin(a), 0.45])
  }
  for (let i = n; i >= 0; i--) {
    const y = mix(R * 0.72, p - R * 0.9, i / n)
    pts.push([y, belly(y) + R * 0.4 * (1 - i / n) + t, mix(0.62, 1, Math.sin((Math.PI * i) / n))])
  }
  for (let i = 0; i <= wide; i++) {
    const a = mix(0.72, Math.PI * 2 - 0.72, i / wide)
    pts.push([R * Math.cos(a), R * Math.sin(a), mix(0.8, 1.1, smooth(Math.sin(a), -1, 1))])
  }
  let s = 0
  return pts.map(([y, z, shade], i) => {
    const a = pts[(i + pts.length - 1) % pts.length],
      b = pts[(i + 1) % pts.length],
      dy = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dy, dz) || 1
    if (i) s += Math.hypot(y - pts[i - 1][0], z - pts[i - 1][1])
    return { y, z, ny: dz / l, nz: -dy / l, s, shade }
  })
}
/** Places where something once ran into the curtain: x, how high, how wide, and how deep it still is. */
const DENTS = [
  [-0.62, 0.78, 0.42, 0.0052],
  [0.7, 0.42, 0.3, 0.0045],
  [0.35, 1.72, 0.36, 0.0035],
  [-0.95, 1.95, 0.25, 0.003],
] as const
const dent = (x: number, y: number) => {
  let deep = 0
  for (const [dx, dy, r, d] of DENTS) {
    const f = Math.hypot(x - dx, (y - dy) * 1.1) / r
    if (f < 1) deep += d * (1 - f * f) ** 2
  }
  return deep
}
/** Slats that somebody has put in since, from what there was. They show that the curtain moves, and that the roll turns. */
const NEWER: Record<number, number> = {
  5: 0x8f9a94,
  13: 0x7d9384,
  14: 0x7d9384,
  19: 0x6b3426,
  26: 0x8f9a94,
  32: 0x7d9384,
  36: 0x6b3426,
  39: 0x8f9a94,
  40: 0x8f9a94,
}
/** Where rust runs down a slat, from 0 to 1. k counts places 0.24 apart from its left end. */
const runs = (i: number, k: number, y: number) =>
  smooth(noise(k * 3.7 + 1) + 0.25 * noise(i * 0.7 + k), 0.7, 1.15) * smooth(y, 2.4, 0.6)
const PLACES = 12,
  widthOf = (i: number) => SLAT.w / 2 - 0.004 * noise(i * 5.1)
/** At which of those places slat i needs points: where a dent or rust would not be the same without. */
export function columns(i: number): { k: number; x: number }[] {
  const half = widthOf(i),
    low = BAR.h + i * SLAT.pitch,
    x = (k: number) => half * ((k / PLACES) * 2 - 1),
    is = (k: number) =>
      [0, 0.5, 1].flatMap(u => [dent(x(k), low + u * SLAT.pitch) / 0.0011, runs(i, k, low + u * SLAT.pitch) / 0.3])
  const all = Array.from({ length: PLACES + 1 }, (_, k) => is(k)),
    out = [0, PLACES]
  const split = (a: number, b: number) => {
    let worst = 1.3,
      at = -1
    for (let k = a + 1; k < b; k++)
      all[k].forEach((q, j) => {
        const far = Math.abs(q - mix(all[a][j], all[b][j], (k - a) / (b - a)))
        if (far > worst) {
          worst = far
          at = k
        }
      })
    if (at > 0) {
      out.push(at)
      split(a, at)
      split(at, b)
    }
  }
  split(0, PLACES)
  return out.sort((a, b) => a - b).map(k => ({ k, x: x(k) }))
}
/** What is painted on both sides of the curtain: over which slats, and how wide. */
const WORDS = { from: 22, to: 28, w: 2.1 }
/** Letters sprayed through a stencil onto the shut gate, long ago. */
function sprayed(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#a89c78'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${Math.round(h * 0.98)}px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif`
  g.fillText('KEEP CLEAR', w / 2, h * 0.54, w * 0.98)
  g.globalCompositeOperation = 'destination-out'
  // The bridges of the stencil, and what salt and rust have taken since.
  for (let i = 0; i < 10; i++) g.fillRect(((i + 0.5) / 10) * w - 2.5, 0, 5, h)
  g.globalAlpha = 0.16
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 1500; i++) {
    const r = 0.8 + noise(i * 2.7) ** 4 * 13
    g.globalAlpha = 0.25 + 0.6 * noise(i * 5.1)
    g.beginPath()
    g.ellipse(noise(i * 1.3) * w, noise(i * 7.9) * h, r, r * (0.6 + noise(i * 3.3)), i, 0, 7)
    g.fill()
  }
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
}
/** The part of the words that lies on slat i, along its curl and its sheet. side 1 is the room, -1 the back, which is what one sees on the roll. */
export function letters(i: number, side: number, fine: boolean, r: Rect): Geo {
  const ring = section(fine),
    [n, small] = CUTS(fine),
    front = n + small + 2,
    curl = front + n + 1,
    half = (ring.length - curl) >> 1,
    low = BAR.h + i * SLAT.pitch,
    g: Geo = { p: [], n: [], uv: [], i: [] }
  const strip =
      side > 0 ? ring.slice(front, curl + half + 1).reverse() : [...ring.slice(curl + half), ...ring.slice(0, n + 1)],
    y0 = BAR.h + WORDS.from * SLAT.pitch,
    high = (WORDS.to - WORDS.from + 1) * SLAT.pitch
  // It has its points where the slat has them, and so lies on it everywhere.
  const at = columns(i),
    edge = WORDS.w / 2,
    xs = [-edge, ...at.map(c => c.x).filter(x => Math.abs(x) < edge), edge],
    X = xs.length
  const deep = (x: number, y: number) => {
    const b = Math.max(
        1,
        at.findIndex(c => c.x >= x),
      ),
      p = at[b - 1].x,
      q = at[b].x
    return mix(dent(p, y), dent(q, y), (x - p) / (q - p))
  }
  strip.forEach((q, j) => {
    for (let k = 0; k < X; k++) {
      const x = xs[k],
        u = x / WORDS.w + 0.5,
        y = low + q.y
      g.p.push(x, q.y + q.ny * 0.0012, q.z - deep(x, y) + q.nz * 0.0012)
      g.n.push(0, q.ny, q.nz)
      g.uv.push(mix(r.u0, r.u1, side > 0 ? u : 1 - u), mix(r.v0, r.v1, clamp((y - y0) / high)))
      if (j && k) {
        const b = g.p.length / 3 - 1,
          a = b - X
        if (side > 0) g.i.push(a - 1, a, b, a - 1, b, b - 1)
        else g.i.push(a, a - 1, b, b, a - 1, b - 1)
      }
    }
  })
  return g
}
/** A piece of a flat ring round the x axis, from angle a to angle b, thick wide. */
export function piece(r0: number, r1: number, thick: number, a: number, b: number, steps: number): Geo {
  const g: Geo = { p: [], n: [], uv: [], i: [] },
    face = (at: (u: number, v: number) => [V3, V3]) => {
      const o = g.p.length / 3
      for (let k = 0; k <= steps; k++)
        for (const v of [0, 1]) {
          const [p, n] = at(k / steps, v)
          g.p.push(...p)
          g.n.push(...n)
          g.uv.push(p[1] + p[0], p[2])
          if (k && v) {
            const q = o + k * 2
            g.i.push(q - 2, q, q - 1, q - 1, q, q + 1)
          }
        }
    }
  const on = (u: number, r: number, x: number): V3 => {
      const t = mix(a, b, u)
      return [x, r * Math.sin(t), r * Math.cos(t)]
    },
    h = thick / 2
  face((u, v) => [on(u, v ? r1 : r0, h), [1, 0, 0]])
  face((u, v) => [on(u, v ? r0 : r1, -h), [-1, 0, 0]])
  face((u, v) => [on(u, r1, v ? -h : h), on(u, 1, 0)])
  face((u, v) => [on(u, r0, v ? h : -h), on(u, -1, 0)])
  return g
}
/** What of its section is left from afar, for the fine one: the lip that catches the light and the dark groove under it are what makes a row, so they stay. */
const ROW = [1, 4, 5, 7, 8, 10, 11, 12]
/** Slat number i from the foot. Each has its own points, so that rust and dirt run on from one to the next. */
export function slat(i: number, fine: boolean, far = false): Geo {
  const all = section(fine || far),
    ring = far ? ROW.map(j => all[j]) : all,
    N = ring.length,
    at = columns(i),
    g: Geo = { p: [], n: [], uv: [], i: [], c: [] },
    c = new THREE.Color(),
    base = new THREE.Color(NEWER[i] ?? moss),
    rust = new THREE.Color(0x7a3c1c),
    low = BAR.h + i * SLAT.pitch,
    half = widthOf(i)
  // The ends rub in the guides, and only there.
  at.splice(1, 0, { k: 0.4, x: -1.33 })
  at.splice(-1, 0, { k: PLACES - 0.4, x: 1.33 })
  for (const [k, { k: place, x }] of at.entries()) {
    for (const q of ring) {
      const y = low + q.y,
        deep = dent(x, y)
      // The foot stands in salt water at every tide, and the ends rub in the guides.
      const wet = 1 - smooth(y, 0.12, 0.62),
        rub = smooth(Math.abs(x), 1.33, 1.41),
        run = runs(i, Math.round(place), y)
      g.p.push(x, q.y, q.z - deep)
      g.n.push(0, q.ny, q.nz)
      g.uv.push(x * 0.7 + 0.31, (low + q.s) * 0.7)
      c.copy(base)
        .lerp(rust, clamp(0.16 * noise(i * 9.1) + 0.55 * wet + 0.4 * run))
        .multiplyScalar(q.shade * (0.84 + 0.22 * noise(i * 3.3)) * mix(1, 0.62, wet) * mix(1, 0.8, rub))
      g.c!.push(c.r, c.g, c.b)
    }
    if (k)
      for (let j = 0; j < N; j++) {
        const a = (k - 1) * N + j,
          b = (k - 1) * N + ((j + 1) % N)
        g.i.push(a, b, a + N, b, b + N, a + N)
      }
  }
  // Its ends: seen on the roll from the side.
  for (const s of [-1, 1]) {
    const o = g.p.length / 3
    for (const q of ring) {
      g.p.push(half * s, q.y, q.z)
      g.n.push(s, 0, 0)
      g.uv.push(q.y, q.z)
      g.c!.push(0.1, 0.07, 0.05)
    }
    const flat = THREE.ShapeUtils.triangulateShape(
      ring.map(q => new THREE.Vector2(q.z, q.y)),
      [],
    )
    for (const [a, b, d] of flat)
      if (s > 0) g.i.push(o + a, o + d, o + b)
      else g.i.push(o + a, o + b, o + d)
  }
  return g
}

// ---------------------------------------------------------------- stand-ins
/** A wheel with teeth, its axis along x. */
function cog(teeth: number, thick: number): Geo {
  const r = wheel(teeth),
    out: [number, number][] = []
  for (let i = 0; i < teeth; i++)
    for (const [f, k] of [
      [-0.5, r - CHAIN.roller],
      [-0.2, r + 0.001],
      [-0.08, r + 0.0062],
      [0.08, r + 0.0062],
      [0.2, r + 0.001],
    ] as const) {
      const a = ((i + f) / teeth) * 2 * Math.PI
      out.push([k * Math.cos(a), k * Math.sin(a)])
    }
  const g: Geo = { p: [], n: [], uv: [], i: [] },
    n = out.length
  for (const s of [-1, 1]) {
    const o = g.p.length / 3
    g.p.push((s * thick) / 2, 0, 0)
    g.n.push(s, 0, 0)
    g.uv.push(0, 0)
    for (const [z, y] of out) {
      g.p.push((s * thick) / 2, y, z)
      g.n.push(s, 0, 0)
      g.uv.push(z, y)
    }
    for (let i = 0; i < n; i++) {
      const a = o + 1 + i,
        b = o + 1 + ((i + 1) % n)
      if (s > 0) g.i.push(o, b, a)
      else g.i.push(o, a, b)
    }
  }
  const o = g.p.length / 3
  for (let i = 0; i <= n; i++) {
    const [z, y] = out[i % n],
      l = Math.hypot(z, y)
    for (const s of [-1, 1]) {
      g.p.push((s * thick) / 2, y, z)
      g.n.push(0, y / l, z / l)
      g.uv.push(i * 0.004, (s * thick) / 2)
    }
    if (i) {
      const q = o + i * 2
      g.i.push(q - 2, q - 1, q, q, q - 1, q + 1)
    }
  }
  return g
}
const across: V3 = [0, 0, Math.PI / 2]

export interface Gate {
  group: THREE.Object3D
  set(k: number, t: number): void
  heard(was: number, now: number): void
  falls(was: number, now: number, floor: number): void
  leaf: DoorLeaf & { free: number }
  machine: DoorMachine
}

export function createGate(ctx: Ctx, look: Look, bits: Bits, spot: DoorSpot, root: THREE.Group, wall: number): Gate {
  const fine = look.fine,
    group = new THREE.Group()
  group.name = 'gate'
  group.position.z = wall
  root.add(group)
  const parts = look.solids?.parts,
    places: Record<string, V3 | undefined> = look.solids?.places ?? {},
    one = (name: SolidName): Geo | undefined => parts?.get(name)
  /** A place that is measured from the control box. */
  const inBox = (name: string, instead: V3): V3 => {
    const [x, y, z] = places[name] ?? instead
    return [BOX.x + x, BOX.y + y, z]
  }
  /** Puts a solid into a kit, or what stands in for it. */
  const put = (kit: Kit, name: SolidName, at: V3, instead: (k: Kit, at: V3) => void, o: Put = {}) => {
    const g = one(name)
    if (g) kit.add('steel', g, { ...o, at })
    else instead(kit, at)
    return kit
  }
  const box =
    (mat: Mat, w: number, h: number, d: number, off: V3 = [0, 0, 0], o: Put = {}) =>
    (k: Kit, at: V3) => {
      k.box(mat, w, h, d, { at: [at[0] + off[0], at[1] + off[1], at[2] + off[2]], ...o })
    }
  const rod =
    (mat: Mat, r: number, l: number, off: V3 = [0, 0, 0], o: Put = {}) =>
    (k: Kit, at: V3) => {
      k.rod(mat, r, l, { at: [at[0] + off[0], at[1] + off[1], at[2] + off[2]], rot: across, seg: 20, ...o })
    }

  // What never moves.
  const frame = new Kit(),
    axis: V3 = [0, DRUM.y, DRUM.z],
    drive = (x: number): V3 => [x, DRIVE.y, DRIVE.z]
  for (const s of [-1, 1]) {
    const flip: Put = s < 0 ? { scale: [-1, 1, 1] } : {}
    put(
      frame,
      'guide',
      [(s * GATE.opening.w) / 2, 0, 0],
      (k, at) => {
        const x = at[0] + s * GUIDE.deep,
          h = GUIDE.y
        k.box('steel', 0.006, h, GUIDE.gap + 0.012, { at: [x, h / 2, GUIDE.z] })
        for (const e of [-1, 1])
          k.box('steel', GUIDE.deep, h, 0.005, {
            at: [x - (s * GUIDE.deep) / 2, h / 2, GUIDE.z + e * (GUIDE.gap / 2 + 0.003)],
          })
        k.box('steel', 0.07, h, 0.006, { at: [x + s * 0.035, h / 2, 0.049] })
        for (let y = 0.2; y < h; y += 0.5) k.bolt(x + s * 0.045, y, 0.052)
      },
      flip,
    )
    put(
      frame,
      'cheek',
      [s * SIDE, DRUM.y, DRUM.z],
      (k, at) => {
        k.box('steel', 0.01, 0.3, DRUM.z + 0.07, { at: [at[0], at[1], (DRUM.z + 0.07) / 2] })
        k.rod('paint', 0.05, 0.03, { at: [at[0] + s * 0.02, at[1], at[2]], rot: across, seg: 20, color: dark })
      },
      flip,
    )
  }
  put(frame, 'gearbox', drive(CHAIN.x), (k, at) => {
    rod('paint', 0.085, 0.15, [0.12, 0, 0], { color: dark })(k, at)
    rod('bright', 0.014, 0.06)(k, at)
  })
  put(frame, 'motor', drive(2), (k, at) => {
    rod('paint', 0.088, 0.3, [0.15, 0, 0], { color: dark })(k, at)
    box('paint', 0.1, 0.06, 0.05, [0.13, 0.02, 0.1], { color: dark })(k, at)
  })
  put(frame, 'brake-coil', drive(BRAKE.x), box('paint', 0.05, 0.05, 0.07, [0, 0.16, 0], { color: dark }))
  put(frame, 'bracket', drive(BRAKE.x), (k, at) => {
    box('steel', 0.62, 0.012, 0.36, [0.02, -0.11, 0.18 - at[2]], { color: 0x8a4a34 })(k, at)
    for (const x of [-0.2, 0.24]) box('steel', 0.012, 0.2, 0.3, [x, -0.21, 0.15 - at[2]], { color: 0x8a4a34 })(k, at)
  })
  put(
    frame,
    'limit-body',
    [LIMIT.x, LIMIT.y, LIMIT.z],
    box('paint', 0.045, 0.09, 0.035, [0.01, 0.02, -0.01], { color: 0x56605c }),
  )
  put(frame, 'box', [BOX.x, BOX.y, 0], box('paint', 0.26, 0.38, 0.13, [0, 0, 0.065], { color: 0x5c6a62, rust: 0.12 }))
  put(frame, 'contactor', inBox('contactor', [0, 0, 0.01]), () => {})
  put(
    frame,
    'hand-box',
    places['hand-box'] ?? [-1.66, DRUM.y, DRUM.z],
    box('paint', 0.06, 0.12, 0.1, [0, 0, 0], { color: dark }),
  )
  // The cables: out of the top of the box, up the wall in a pipe, and in loose bends to the motor, the magnet of the brake and the limit switch.
  const top = inBox('box-cable-top', [-0.05, 0.19, 0.05]),
    ends: [V3, V3, number][] = [
      [places['motor-cable'] ?? [2.13, 2.42, 0.375], [0, -1, 0], 0.0075],
      [places['coil-cable'] ?? [1.93, 2.62, 0.3], [0, 0, 1], 0.005],
      [places['limit-cable'] ?? [1.45, 2.5, 0.13], [0, -1, 0], 0.005],
    ],
    up = 2.12
  frame.add(
    'steel',
    pipe([top, [top[0], top[1] + 0.1, top[2]], [top[0], top[1] + 0.22, 0.026], [top[0], up, 0.026]], 0.0125, 8, 16),
    { shade: 0.8 },
  )
  for (const y of [1.95, 2.08]) frame.box('steel', 0.05, 0.016, 0.03, { at: [top[0], y, 0.024] })
  for (const [i, [[x, y, z], [, dy, dz], r]] of ends.entries())
    frame.add(
      'rubber',
      pipe(
        [
          [top[0] + (i - 1) * 0.006, up - 0.01, 0.026],
          [top[0] + (i - 1) * 0.02, up + 0.08, 0.04],
          [mix(top[0], x, 0.55), mix(up + 0.08, y, 0.35) - 0.07, mix(0.05, z, 0.6)],
          [x, y + dy * 0.05, z + dz * 0.05],
          [x, y, z],
        ],
        r,
        7,
        26,
      ),
      { color: 0x141617, rough: 0.3 },
    )
  group.add(frame.mesh(look, 'gate-frame'))

  // What turns, hangs and swings.
  const moves = (name: SolidName, at: V3, instead: (k: Kit, at: V3) => void, o: Put = {}) => {
    const m = put(new Kit(), name, [0, 0, 0], instead, o).mesh(look, `gate-${name}`)
    m.position.set(...at)
    group.add(m)
    return m
  }
  const big = one('sprocket-big') ?? cog(TEETH.big, 0.011),
    small = one('sprocket-small') ?? cog(TEETH.small, 0.011)
  const barrel = put(new Kit(), 'drum', [0, 0, 0], (k, at) => {
    rod('steel', DRUM.r, DRUM.half * 2)(k, at)
    rod('bright', 0.02, CHAIN.x * 2 + 0.05)(k, at)
  })
  // A wheel at each end keeps the curtain on the drum. Its rim is painted in turns, so that one sees from below how it turns.
  for (const s of [-1, 1])
    for (let i = 0; i < HUB.parts; i++) {
      const a = (i / HUB.parts) * 2 * Math.PI,
        at: V3 = [s * HUB.x, 0, 0]
      barrel.add('paint', piece(HUB.rim, HUB.r, HUB.thick, a, a + (2 * Math.PI) / HUB.parts, fine ? 4 : 2), {
        at,
        color: i % 2 ? 0x23211c : 0xc98a12,
        rust: 0.12,
      })
      if (i % 2)
        barrel.box('steel', 0.006, HUB.rim - DRUM.r + 0.004, 0.022, {
          at: [at[0], ((HUB.rim + DRUM.r) / 2) * Math.cos(a), ((HUB.rim + DRUM.r) / 2) * Math.sin(a)],
          rot: [a, 0, 0],
          shade: 0.8,
        })
    }
  const drum = barrel.mesh(look, 'gate-drum')
  drum.position.set(...axis)
  group.add(drum)
  const sprockets = [
      ['sprocket-big', big, [CHAIN.x, DRUM.y, DRUM.z]],
      ['sprocket-small', small, drive(CHAIN.x)],
    ] as const,
    wheels = sprockets.map(([name, g, at]) => {
      const m = new Kit().add('steel', g).mesh(look, `gate-${name}`)
      m.position.set(at[0], at[1], at[2])
      group.add(m)
      return m
    })
  const brakeDrum = moves('brake-drum', drive(BRAKE.x), (k, at) => {
      rod('bright', 0.06, 0.045)(k, at)
      rod('steel', 0.018, 0.13)(k, at)
    }),
    fan = moves('fan', places.fan ?? drive(2.28), rod('plain', 0.07, 0.01, [0, 0, 0], { color: 0x202524 }))
  const arms = [1, -1].map(s =>
    moves(
      'brake-arm',
      [BRAKE.x, DRIVE.y - BRAKE.down, DRIVE.z + s * BRAKE.wide],
      box('paint', 0.03, 0.2, 0.014, [0, 0.1, s * 0.02], { color: 0x7d2b1c }),
      s < 0 ? { scale: [1, 1, -1] } : {},
    ),
  )
  const core = places['brake-core'] ?? [BRAKE.x, DRIVE.y + 0.13, DRIVE.z],
    armature = moves('brake-core', core, box('steel', 0.03, 0.03, 0.03))
  const lever = moves(
    'limit-lever',
    [LIMIT.x, LIMIT.y, LIMIT.z],
    box('bright', LIMIT.arm, 0.01, 0.005, [-LIMIT.arm / 2, 0, 0]),
  )
  const pulls = inBox('contactor', [0, 0, 0.01]),
    bridge = moves('contactor-bridge', pulls, () => {})
  moves('hand-wheel', places['hand-wheel'] ?? [-1.72, DRUM.y, DRUM.z], rod('steel', 0.075, 0.02))
  const bar = moves('bar', [0, 0, GUIDE.z], k => {
    k.box('steel', BAR.w, BAR.h - BAR.seal, 0.022, { at: [0, (BAR.h + BAR.seal) / 2, 0] }).box(
      'rubber',
      BAR.w - 0.08,
      BAR.seal,
      0.03,
      { at: [0, BAR.seal / 2, 0], color: 0x141617, rough: 0.6 },
    )
    for (const s of [-1, 1])
      k.add(
        'steel',
        pipe(
          [
            [s * 0.5 - 0.07, 0.06, 0.012],
            [s * 0.5 - 0.06, 0.065, 0.06],
            [s * 0.5 + 0.06, 0.065, 0.06],
            [s * 0.5 + 0.07, 0.06, 0.012],
          ],
          0.008,
          6,
        ),
        {},
      ).rod('steel', 0.006, 0.06, { at: [s * 1.395, 0.05, 0.03], rot: [Math.PI / 2, 0, 0] })
  })
  bar.name = 'shutter-bar'
  const words = look.sheet.picture('gate:words', 640, 160, sprayed),
    slats = Array.from({ length: SLAT.count }, (_, i) => {
      const k = new Kit(),
        rust = NEWER[i] ? 0.07 : 0.16
      k.add('paint', slat(i, fine), { rust }).far = new Kit().add('paint', slat(i, fine, true), { rust })
      if (i >= WORDS.from && i <= WORDS.to) for (const side of [1, -1]) k.add('decal', letters(i, side, fine, words))
      const m = k.mesh(look, 'gate-slat')
      group.add(m)
      return m
    })
  // Two kinds of links in turn, and the even ones carry the rollers.
  const plates = (k: Kit, x: number, thick: number) => {
    for (const s of [-1, 1]) k.box('steel', thick, 0.0155, CHAIN.pitch + 0.013, { at: [s * x, 0, 0], bevel: 0.0015 })
  }
  const inner = put(new Kit(), 'link-inner', [0, 0, 0], k => {
      plates(k, 0.0065, 0.0018)
      for (const s of [-1, 1])
        k.rod('bright', CHAIN.roller, 0.011, { at: [0, 0, (s * CHAIN.pitch) / 2], rot: across, seg: 8 })
    }),
    outer = put(new Kit(), 'link-outer', [0, 0, 0], k => {
      plates(k, 0.009, 0.0018)
      for (const s of [-1, 1]) k.rod('steel', 0.0028, 0.022, { at: [0, 0, (s * CHAIN.pitch) / 2], rot: across, seg: 6 })
    })
  const links = [inner, outer].map(k => k.meshes(look, 'gate-link', CHAIN.links / 2))
  for (const m of links.flat()) {
    m.position.x = CHAIN.x
    group.add(m)
  }
  // The hand chain for when there is no current: two strands of short pieces, which hang from the wheel and swing.
  const ring = pipe(
      [
        [0, 0.016, 0],
        [0.009, 0.008, 0],
        [0.009, -0.008, 0],
        [0, -0.016, 0],
        [-0.009, -0.008, 0],
        [-0.009, 0.008, 0],
      ],
      0.0028,
      3,
      4,
      true,
    ),
    RINGS = 8,
    STEP = 0.0265,
    bit = new Kit()
  for (let i = 0; i < RINGS; i++)
    bit.add('steel', ring, { at: [0, -(i + 0.5) * STEP, 0], rot: [0, i % 2 ? Math.PI / 2 : 0, 0] })
  const handAt = places['hand-wheel'] ?? [-1.72, DRUM.y, DRUM.z],
    hand = bit.meshes(look, 'gate-hand-chain', 16)
  for (const m of hand) group.add(m)
  // Two lamps on the door of the box: red while it is shut, green while it is open.
  const lamps = (
    [
      [0xff2a14, 'left'],
      [0x35ff7a, 'right'],
    ] as const
  ).map(([color, side], i) => {
    const at = inBox(`box-lamp-${side}`, [i * 0.05 - 0.06, 0.12, 0.137]),
      m = new Kit()
        .add(
          'glow',
          lathe(
            [
              [0.011, -0.002],
              [0.011, 0.004],
              [0.007, 0.009],
              [0, 0.011],
            ],
            10,
          ),
          { rot: [Math.PI / 2, 0, 0], color, shade: 0.8 },
        )
        .mesh(look, `gate-lamp-${side}`)
    m.position.set(at[0], at[1], at[2])
    if (parts) m.rotation.y = DOOR
    group.add(m)
    return m
  })
  const lit = lamps.map(m => look.dimmer(m)),
    glow = new THREE.Color()

  const z = new Float64Array(HINGES),
    y = new Float64Array(HINGES),
    now: Moment = { drum: 0, motor: 0, lift: 0, lag: 0, slack: 0, brake: 0, contact: 0, strain: 0 },
    a = { y: 0, z: 0 },
    b = { y: 0, z: 0 }
  // A roller lies between two teeth. The solids have a gap at +z, and what stands in for them a tooth.
  const turnBig = parts ? 0 : Math.PI / TEETH.big,
    turnSmall = parts ? 0 : Math.PI / TEETH.small
  const start = (() => {
    let best = 0,
      near = 9
    for (let k = 0; k < CHAIN.links; k++) {
      roller(k, CHAIN.slack, a)
      const d = Math.hypot(a.y - DRUM.y, a.z - DRUM.z) - DRIVE.R
      if (Math.abs(d) < near) {
        near = Math.abs(d)
        best = Math.atan2(a.y - DRUM.y, a.z - DRUM.z)
      }
    }
    return best
  })()
  const low = (() => {
    let best = 0,
      near = 9
    for (let k = 0; k < CHAIN.links; k++) {
      roller(k, CHAIN.slack, a)
      const d = Math.abs(Math.hypot(a.y - DRIVE.y, a.z - DRIVE.z) - DRIVE.r) + (a.y > DRIVE.y ? 1 : 0)
      if (d < near) {
        near = d
        best = Math.atan2(a.y - DRIVE.y, a.z - DRIVE.z)
      }
    }
    return best
  })()

  // What lies under a whole turn of the roll one sees only from its ends.
  const rolled = slats.map(m => look.solid.placed.find(p => p.o === m)!)
  let shown = -1,
    raised = -1
  function set(k: number, t: number) {
    if (t === shown && k === raised) return
    shown = t
    raised = k
    moment(t, now)
    if (t <= 0) now.lift = k * (spot.size.h - 0.06)
    hinges(now, z, y)
    const last = HINGES - 1,
      up = when('off') + 0.4
    // It shakes in its guides while it runs, each slat a little later than the one below it.
    const speed = t > 0 ? clamp((lifted(t + 0.02) - lifted(t - 0.02)) / 0.04) : 0,
      hung = Math.round((GUIDE.y - RUN.catch.lift - 0.5) / SLAT.pitch)
    let left = 0
    for (; left < last && z[left] !== GUIDE.z; left++);
    // Before the bar lets go the whole curtain trembles with the motor that pulls at it.
    for (let i = left; i <= last; i++)
      z[i] +=
        (speed * 0.0026 * Math.sin(t * 51 + i * 1.9) + now.strain * 0.0016 * Math.sin(t * 143 + i * 2.6)) *
        clamp((i - left) / 3)
    for (let j = 1; j <= last; j++) {
      // Slats are numbered from the foot, hinges from the drum.
      rolled[last - j].covered =
        j < left && (left - j) * SLAT.pitch > 2 * Math.PI * Math.hypot(y[left] - DRUM.y, z[left] - DRUM.z) + 0.15
      const m = slats[last - j],
        dy = y[j - 1] - y[j],
        dz = z[j - 1] - z[j],
        tilt = j > left ? (clamp((j - left - hung + 10) / 10) * now.lag) / SLAT.w : 0
      m.position.set(jitter(j * 7.7) * 0.0025, y[j], z[j])
      m.rotation.set(Math.atan2(dz, dy), 0, -tilt)
    }
    bar.position.set(0, now.lift, z[last])
    bar.rotation.set(t > up ? 0 : speed * 0.012 * Math.sin(t * 33), 0, -now.lag / SLAT.w)
    drum.rotation.x = REST + now.drum
    wheels[0].rotation.x = turnBig - start + now.drum
    wheels[1].rotation.x = turnSmall - low + now.motor / RATIO.box
    brakeDrum.rotation.x = fan.rotation.x = now.motor
    for (let i = 0; i < CHAIN.links; i++) {
      const u = i + (now.drum * TEETH.big) / (2 * Math.PI)
      roller(u, now.slack, a)
      roller(u + 1, now.slack, b)
      const m = links[i % 2][i >> 1]
      m.position.y = (a.y + b.y) / 2
      m.position.z = (a.z + b.z) / 2
      m.rotation.x = Math.atan2(a.y - b.y, b.z - a.z)
    }
    const open = now.brake * BRAKE.opens
    arms[0].rotation.x = open
    arms[1].rotation.x = -open
    armature.position.set(core[0], core[1] - now.brake * 0.012, core[2])
    bridge.position.set(pulls[0], pulls[1], pulls[2] - now.contact * 0.006)
    // The stud of the bar lifts the lever and leaves it standing on the other side.
    const touch = Math.asin(clamp((now.lift + LIMIT.stud + LIMIT.near - LIMIT.y) / LIMIT.arm, -1, 1))
    lever.rotation.z = -Math.min(LIMIT.struck, Math.max(-LIMIT.rest, t > when('off') + 0.1 ? LIMIT.struck : touch))
    // The hand chain hangs still until the drum shakes the frame, and swings for a while when it stops.
    const s = t - when('stop'),
      swing =
        t <= 0
          ? 0
          : (0.006 * Math.max(speed, now.strain) + (s > 0 ? 0.045 * Math.exp(-s * 1.1) : 0)) * Math.sin(t * 2.9),
      half = hand.length / 2
    for (let i = 0; i < hand.length; i++) {
      const side = i < half ? 1 : -1,
        d = (i % half) * RINGS * STEP,
        m = hand[i],
        f = d / 1.7
      m.position.set(handAt[0] - swing * f * f * 0.4, handAt[1] - d, handAt[2] + side * 0.075 + swing * 4 * f * f)
      m.rotation.set((-swing * 4 * 2 * f) / 1.7, 0, -swing * 0.4)
    }
    lit[0](glow.setScalar(mix(1, 0.05, now.contact || Number(t > when('off')))))
    lit[1](glow.setScalar(t > 0 ? mix(0.05, 1, clamp(t * 20)) : 0.05))
  }

  // ---------------------------------------------------------------- what one hears, what falls, and what a shot hits
  const v = new THREE.Vector3(),
    down = new THREE.Vector3(0, -1, 0),
    out = new THREE.Vector3(),
    place = (x: number, py: number, pz: number) => group.localToWorld(v.set(x, py, pz))
  const from: Record<Heard, V3> = {
    contactor: [BOX.x, BOX.y, 0.12],
    motor: drive(2.1),
    chain: [CHAIN.x, (DRUM.y + DRIVE.y) / 2, 0.36],
    free: [0, 0.05, GUIDE.z],
    slat: [1.38, 1.7, GUIDE.z],
    off: [LIMIT.x, LIMIT.y, LIMIT.z],
    stop: drive(BRAKE.x),
  }
  const runs = when('off') - when('motor'),
    told = { door: spot.id, what: 'contactor' as Heard, at: v, seconds: undefined as number | undefined }
  function heard(was: number, t: number) {
    for (const h of HEARD)
      if (h.t < t && h.t >= was) {
        const [x, py, pz] = from[h.what]
        place(x, py, pz)
        told.what = h.what
        told.seconds = h.what === 'motor' ? runs : undefined
        ctx.bus.emit('door:machine', told)
      }
  }
  let drips = 0,
    spray = 0
  /** Where water gathers under the bar. */
  const RILLS = Array.from({ length: 11 }, (_, i) => ((i + 0.5 + jitter(i * 3.3) * 0.35) / 11) * 2.76 - 1.38)
  function falls(was: number, t: number, floor: number) {
    const passed = (at: number) => at >= was && at < t,
      lift = lifted(t)
    if (passed(when('chain')))
      for (let i = 0; i < 4; i++) bits.burst('grit', 2, place(CHAIN.x, DRUM.y - 0.1 * i, 0.33), down, 0.3, floor, 0.02)
    // While the seal tears loose from left to right, water that stood behind it shoots through where it has just let go.
    if (now.strain > 0.99 && t < when('free')) {
      spray += (t - was) * 190
      while (spray >= 1) {
        spray--
        const n = t * 83 + spray * 7
        bits.burst(
          'drop',
          1,
          place(mix(-1.4, 1.4, clamp(now.lag / RUN.sticks.deep)) - 0.25 * noise(n), 0.012, GUIDE.z + 0.03),
          out.set(0.1, 0.35, 0.9).transformDirection(group.matrixWorld).multiplyScalar(0.9),
          0.5,
          floor,
          0.03,
        )
      }
    }
    // Then it is off: the rest runs in along the whole width, and rust jumps off the bar.
    if (passed(when('free')))
      for (let i = 0; i < 16; i++) {
        place((i / 15 - 0.5) * 2.7, 0.03, GUIDE.z + 0.03)
        bits.burst('drop', 3, v, out.set(0, 0.5, 0.8).transformDirection(group.matrixWorld), 0.6, floor, 0.05)
        if (i % 3 === 0) bits.burst('grit', 2, place((i / 15 - 0.5) * 2.6, 0.1, GUIDE.z + 0.03), down, 0.4, floor, 0.05)
      }
    if (passed(when('slat'))) {
      bits.burst('grit', 14, place(1.36, lift + 0.55, GUIDE.z + 0.02), down, 1.1, floor, 0.08)
      bits.burst('drop', 8, place(1.1, lift, GUIDE.z), down, 0.5, floor, 0.2)
    }
    if (passed(when('stop')))
      for (let i = 0; i < 7; i++)
        bits.burst(
          i % 2 ? 'drop' : 'grit',
          2,
          place((noise(i * 3.1) - 0.5) * 2.7, i % 2 ? lift : DRUM.y - 0.15, i % 2 ? GUIDE.z : DRUM.z),
          down,
          0.4,
          floor,
          0.05,
        )
    // Water runs off the bar as it rises, in strings where it always has, less and less. And rust crumbles where the slats bend onto the roll.
    if (was > 0 && t > when('free') && t < when('stop') + 1.6) {
      drips += (t - was) * (6 + 260 * Math.exp(-(t - when('free')) * 1.25))
      while (drips >= 1) {
        drips--
        const n = t * 97 + drips * 13,
          x = noise(n) < 0.75 ? RILLS[Math.floor(noise(n * 1.7) * RILLS.length)] : (noise(n * 2.3) - 0.5) * 2.75
        bits.burst('rill', 1, place(x, lift, GUIDE.z), down, 0.06, floor, 0.012)
      }
    }
    if (was > 0 && t > when('free') && t < when('off') && Math.floor(was * 11) !== Math.floor(t * 11))
      bits.burst('grit', 1, place((noise(t * 61) - 0.5) * 2.7, GUIDE.y + 0.03, GUIDE.z + 0.02), down, 0.3, floor, 0.04)
  }

  group.updateWorldMatrix(true, false)
  const into = new THREE.Matrix4().copy(group.matrixWorld).invert(),
    o = new THREE.Vector3(),
    d = new THREE.Vector3(),
    hit: Hit = { point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0, surface: 'metal' }
  const leaf = {
    free: 0,
    ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null {
      o.copy(origin).applyMatrix4(into)
      d.copy(dir).transformDirection(into)
      let best = max,
        nx = 0,
        ny = 0,
        nz = 0,
        found = false
      // The curtain and its bar: a thin slab from where it hangs now up to the roll.
      const lo = [-GATE.opening.w / 2 - 0.05, leaf.free, GUIDE.z - SLAT.hook - SLAT.sag / 2],
        hi = [GATE.opening.w / 2 + 0.05, GUIDE.y + 0.02, GUIDE.z + SLAT.hook]
      let near = 0,
        far = max,
        ax = -1
      for (let i = 0; i < 3; i++) {
        const p = o.getComponent(i),
          w = d.getComponent(i)
        if (Math.abs(w) < 1e-9) {
          if (p < lo[i] || p > hi[i]) far = -1
          continue
        }
        let s = (lo[i] - p) / w,
          e = (hi[i] - p) / w
        if (s > e) {
          const c = s
          s = e
          e = c
        }
        if (s > near) {
          near = s
          ax = i
        }
        if (e < far) far = e
      }
      if (near <= far && ax >= 0) {
        best = near
        found = true
        nx = ax === 0 ? -Math.sign(d.x) : 0
        ny = ax === 1 ? -Math.sign(d.y) : 0
        nz = ax === 2 ? -Math.sign(d.z) : 0
      }
      // The roll above it: a cylinder that grows as it winds.
      const R = DRUM.first + 0.012 + (SLAT.layer * (LAID[4] + now.drum)) / (2 * Math.PI),
        py = o.y - DRUM.y,
        pz = o.z - DRUM.z,
        A = d.y * d.y + d.z * d.z,
        B = py * d.y + pz * d.z,
        C = py * py + pz * pz - R * R,
        D = B * B - A * C
      if (A > 1e-9 && D > 0 && C > 0) {
        const s = (-B - Math.sqrt(D)) / A
        if (s > 0 && s < best && Math.abs(o.x + d.x * s) < SLAT.w / 2) {
          best = s
          found = true
          nx = 0
          ny = (py + d.y * s) / R
          nz = (pz + d.z * s) / R
        }
      }
      if (!found) return null
      hit.distance = best
      hit.point.copy(dir).multiplyScalar(best).add(origin)
      hit.normal.set(nx, ny, nz).transformDirection(group.matrixWorld)
      return hit
    },
  }
  // An offer, and not yet a fact: the world has no World.leaf so far (issue 589). Until it has, its ray knows only the closed door, which stops every shot
  // until the way is free, also one that goes below the bar, and none after that, not even at what still hangs above two metres.
  ctx.world.leaf?.(spot.id, leaf)
  const eye = place(-1.25, 0.62, 2.7).clone(),
    aim = place(0.3, 1.5, 0.1).clone()
  return { group, set, heard, falls, leaf, machine: { seconds: STILL, view: { from: eye, look: aim, fov: 62 } } }
}
