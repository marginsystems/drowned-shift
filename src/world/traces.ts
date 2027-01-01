// What the people of 1961 left on the walls and the floors, hands in the frost, bare feet, a count in chalk, and what those who come tonight add to it with every tide. Told by things: no words, no numbers, no blood.
// One mesh for all rooms, written once. Each piece multiplies what is behind it by a factor (1: nothing), so it has the light of its wall, whatever that is.
import * as THREE from 'three'
import { ageOf } from './age.ts'
import { CRATES, DOORS, PERKS, PROPS, STAIRS, WALL_WEAPONS, WINDOWS, WINDOW, type V3 } from './layout.ts'

export const MOST = 320
export const CELLS = 4,
  SMEAR = 10,
  SOAKED = [11, 12] // the last two are for wet.ts
const CELL = 128,
  SIZE = CELL * CELLS
const HAND = [0, 1, 2, 3],
  FOOT = [4, 5],
  NAILS = 6,
  CHALK = 7,
  RUN = 8,
  BOOT = 9
/** at: the middle. out: away from the wall. up: where the top of the print points. The factor is by red, green and blue. tide: the one that leaves it, 0 for those of 1961. */
export interface Trace {
  what: 'hand' | 'foot' | 'nails' | 'chalk' | 'run' | 'boot'
  tide: number
  cell: number
  at: V3
  out: V3
  up: V3
  w: number
  h: number
  mirrored: boolean
  factor: V3
}

/** A row of numbers of its own: these prints are in the same place in every run, and take nothing from ctx.random(). */
function row(seed: number) {
  let s = seed
  return (lo = 0, hi = 1) => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return lo + (hi - lo) * (((t ^ (t >>> 14)) >>> 0) / 4294967296)
  }
}

/** The factors go above 2: every target the world is drawn into (the picture, the puddles, the reflections) has half floats, so half of 5.5 is written as it is and not cut off at 1. On walls this dark 2 is not to be seen.
 *  Their hands and feet were wet with the sea. In the cold it froze, elsewhere it dried to salt: both are pale, and one sees them on a dark wall. */
const ICE: V3 = [3.4, 4.2, 4.8],
  SALT: V3 = [3.4, 4.1, 4.6],
  MUD: V3 = [0.12, 0.1, 0.08],
  SILT: V3 = [0.4, 0.36, 0.31],
  WHITE: V3 = [2.4, 4, 5.5]
const weaker = (f: V3, k: number): V3 => [1 + (f[0] - 1) * k, 1 + (f[1] - 1) * k, 1 + (f[2] - 1) * k]

export function traces(): Trace[] {
  const all: Trace[] = [],
    r = row(1961)
  // On a wall along x: out is +1 or -1 along z. turn 0: fingers up.
  const wall = (
    what: Trace['what'],
    cell: number,
    x: number,
    y: number,
    z: number,
    out: number,
    turn: number,
    w: number,
    h: number,
    factor: V3,
    mirrored = false,
  ) =>
    all.push({
      what,
      tide: 0,
      cell,
      at: [x, y, z + out * 0.004],
      out: [0, 0, out],
      up: [Math.sin(turn) * out, Math.cos(turn), 0],
      w,
      h,
      mirrored,
      factor,
    })
  const hand = (x: number, y: number, z: number, out: number, turn: number, factor: V3) => {
    const s = r(0.2, 0.245)
    wall('hand', HAND[Math.floor(r(0, 4))]!, x, y, z, out, turn, s, s, factor, r() < 0.5)
  }

  // The shift was in the cold store when the water came, and the freezer door opens from the other side. The higher, the fewer.
  const door = DOORS.find(d => d.id === 'freezer-door')!,
    face = door.at[2] + 0.2,
    edge = door.w / 2 + 0.24,
    taken: [number, number][] = []
  for (let i = 0; taken.length < 44 && i < 900; i++) {
    const side = r() < 0.5 ? -1 : 1,
      x = door.at[0] + side * (edge + Math.abs(r(-1, 1) * r()) * 2.1),
      y = 1.14 + 1.7 * Math.pow(r(), 2)
    if (taken.some(([a, b]) => Math.hypot(a - x, b - y) < 0.2)) continue
    taken.push([x, y])
    hand(x, y, face, 1, side * r(-0.5, 0.25), weaker(ICE, r(0.45, 1)))
  }
  hand(door.at[0] + edge + 0.35, 3.18, face, 1, 0.12, ICE)
  hand(door.at[0] + edge + 0.62, 3.05, face, 1, -0.2, weaker(ICE, 0.8))
  for (const [side, y] of [
    [-1, 0.42],
    [-1, 0.7],
    [1, 0.36],
    [1, 0.62],
    [1, 0.86],
    [-1, 1.12],
  ] as const)
    wall(
      'nails',
      NAILS,
      door.at[0] + side * (edge - 0.02 + r(0, 0.06)),
      y,
      face,
      1,
      side * r(-0.7, -0.2),
      0.2,
      0.24,
      [0.3, 0.3, 0.32],
    )

  // One of the canvases on the rack by the shutter hangs open and empty. From there to the one place at the bench without boots, and not back.
  const way = new THREE.CatmullRomCurve3(
    [
      [-7.05, 12.68],
      [-5.6, 12.75],
      [-3.8, 13],
      [-1.9, 14.2],
      [1.6, 15],
      [5.4, 15.35],
      [7.8, 15.75],
      [8.46, 16.2],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  )
  const long = way.getLength(),
    steps = Math.round(long / 0.56),
    p = new THREE.Vector3(),
    t = new THREE.Vector3(),
    shutter = DOORS.find(d => d.id === 'boiler-shutter')!
  const foot = (x: number, z: number, turn: number, left: boolean, k: number) =>
    all.push({
      what: 'foot',
      tide: 0,
      cell: FOOT[Math.floor(r(0, 2))]!,
      at: [x, 0.005, z],
      out: [0, 1, 0],
      up: [Math.sin(turn), 0, Math.cos(turn)],
      w: 0.33,
      h: 0.33,
      mirrored: left,
      factor: weaker(x < shutter.at[0] ? ICE : SALT, k),
    })
  for (let i = 0; i <= steps; i++) {
    way.getPointAt(i / steps, p)
    way.getTangentAt(i / steps, t)
    const left = i % 2 === 0,
      s = left ? 1 : -1
    if (Math.abs(p.x - shutter.at[0]) < 0.36) continue // the shutter stands here
    foot(
      p.x + t.z * 0.085 * s + r(-0.02, 0.02),
      p.z - t.x * 0.085 * s + r(-0.02, 0.02),
      Math.atan2(t.x, t.z) + s * r(0.02, 0.2),
      left,
      r(0.75, 1),
    )
  }
  foot(8.57, 16.52, Math.PI - 0.12, true, 1)
  foot(8.37, 16.5, Math.PI + 0.16, false, 1) // here he sat down

  // Over the empty place somebody counted. Five to a bundle, and the last one is not finished.
  const bench = PROPS.find(q => q.look === 'bench')!,
    back = bench.z1
  for (let i = 0; i < 48; i++) {
    const bundle = Math.floor(i / 5),
      n = i % 5,
      x = 8.83 - (bundle % 3) * 0.21 - (n < 4 ? n * 0.036 : 0.054) + r(-0.004, 0.004),
      y = 1.58 - Math.floor(bundle / 3) * 0.16 + r(-0.006, 0.006) // seen from the room, x runs to the left
    if (n < 4) wall('chalk', CHALK, x, y, back, -1, r(-0.09, 0.09), 0.034, r(0.11, 0.13), weaker(WHITE, r(0.75, 1)))
    else wall('chalk', CHALK, x, y, back, -1, 1.02 + r(-0.08, 0.08), 0.034, 0.2, weaker(WHITE, r(0.8, 1)))
  }

  // At the windows to the sea: what came in took hold on this side, under the sill and beside the opening.
  for (const w of WINDOWS)
    if (w.id.startsWith('window-packing')) {
      const z = w.at[2],
        grip = (x: number, y: number, turn: number, k: number) => {
          hand(x, y, z, 1, turn, weaker(MUD, k))
          if (k > 0.8)
            wall('run', RUN, x + r(-0.03, 0.03), y - 0.24, z, 1, r(-0.05, 0.05), 0.2, 0.36, weaker(MUD, k * 0.75))
        }
      for (const [x, k] of [
        [-0.5, 1],
        [0.34, 0.9],
      ] as const)
        grip(w.at[0] + x + r(-0.12, 0.12), WINDOW.sill - r(0.2, 0.27), Math.PI + r(-0.3, 0.3), k)
      for (const [side, k] of [
        [-1, 0.75],
        [1, 1],
      ] as const)
        grip(w.at[0] + side * r(1.14, 1.26), r(1.1, 1.55), side * r(0.9, 1.5), k)
    }

  // Tonight. With each tide more hands have held on to the walls round the windows of all four rooms, and in the two rooms where the floor does not drown, boots have come in.
  const busy = [...WALL_WEAPONS, ...PERKS, ...CRATES],
    late: Trace[] = []
  for (const w of WINDOWS)
    if (!w.open) {
      const o: V3 = [Math.sign(Math.round(w.inside[0] - w.at[0])), 0, Math.sign(Math.round(w.inside[2] - w.at[2]))],
        a: V3 = [o[2], 0, -o[0]],
        held: [number, number][] = [] // a: along the wall, to the right of who looks at it
      const put = (
        what: Trace['what'],
        cell: number,
        tide: number,
        u: number,
        y: number,
        turn: number,
        s: number,
        h: number,
        factor: V3,
      ) =>
        late.push({
          what,
          tide,
          cell,
          at: [w.at[0] + a[0] * u + o[0] * 0.004, y, w.at[2] + a[2] * u + o[2] * 0.004],
          out: o,
          up: [a[0] * Math.sin(turn), Math.cos(turn), a[2] * Math.sin(turn)],
          w: s,
          h,
          mirrored: r() < 0.5,
          factor,
        })
      for (const q of all)
        if (q.what === 'hand' && Math.hypot(q.at[0] - w.at[0], q.at[2] - w.at[2]) < 2.5)
          held.push([(q.at[0] - w.at[0]) * a[0] + (q.at[2] - w.at[2]) * a[2], q.at[1]])
      for (let tide = 2; tide <= 10; tide++)
        for (let tries = 0; tries < 12; tries++) {
          const side = r() < 0.5 ? -1 : 1,
            low = r() < 0.3,
            u = low ? r(-0.65, 0.65) : side * (0.98 + 0.75 * r() * r()),
            y = low ? WINDOW.sill - r(0.2, 0.42) : r(0.95, 2.25)
          if (
            held.some(([b, c]) => Math.hypot(b - u, c - y) < 0.24) ||
            busy.some(b => Math.hypot(w.at[0] + a[0] * u - b.at[0], w.at[2] + a[2] * u - b.at[2]) < 1.1)
          )
            continue
          const k = r(0.55, 1),
            s = r(0.2, 0.245)
          held.push([u, y])
          put(
            'hand',
            HAND[Math.floor(r(0, 4))]!,
            tide,
            u,
            y,
            low ? Math.PI + r(-0.4, 0.4) : side * r(0.8, 1.7),
            s,
            s,
            weaker(MUD, k),
          )
          if (k > 0.94)
            put('run', RUN, tide, u + r(-0.03, 0.03), y - 0.24, r(-0.05, 0.05), 0.2, 0.36, weaker(MUD, k * 0.75))
          break
        }
      if (w.zone === 'cold' || w.zone === 'boiler')
        for (const tide of [4, 8]) {
          let x = w.inside[0] - o[0] * 0.5 + a[0] * r(-0.3, 0.3),
            z = w.inside[2] - o[2] * 0.5 + a[2] * r(-0.3, 0.3),
            turn = Math.atan2(o[0], o[2]) + r(-0.5, 0.5)
          const bend = r(-0.12, 0.12)
          for (let i = 0; i < 8; i++) {
            turn += bend
            x += Math.sin(turn) * 0.5
            z += Math.cos(turn) * 0.5
            const s = i % 2 ? 1 : -1,
              px = x + Math.cos(turn) * 0.11 * s,
              pz = z - Math.sin(turn) * 0.11 * s
            if (
              PROPS.some(q => px > q.x0 - 0.25 && px < q.x1 + 0.25 && pz > q.z0 - 0.25 && pz < q.z1 + 0.25) ||
              Object.values(STAIRS).some(
                q => px > q.x0 - 0.25 && px < q.x1 + 0.25 && pz > q.z0 - 0.25 && pz < q.z1 + 0.25,
              )
            )
              break // here something stands in the way
            late.push({
              what: 'boot',
              tide,
              cell: BOOT,
              at: [px, 0.005, pz],
              out: [0, 1, 0],
              up: [Math.sin(turn + s * 0.12), 0, Math.cos(turn + s * 0.12)],
              w: 0.36,
              h: 0.36,
              mirrored: s < 0,
              factor: weaker(SILT, 1 - i * 0.095),
            }) // the water in them does not last
          }
        }
    }
  return [...all, ...late.sort((p, q) => p.tide - q.tide)]
}

/** How much of the print there is at each point, 0 to 255. Worked out, not painted: the same bytes everywhere, and nothing to download. */
export function atlas(): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(SIZE * SIZE),
    r = row(7),
    grain = Float32Array.from({ length: 64 * 64 }, () => r())
  const at = (x: number, y: number) => grain[(y & 63) * 64 + (x & 63)]!,
    soft = (x: number, y: number) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        u = x - i,
        v = y - j
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    }
  const step = (a: number, b: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)
  }
  /** A line with round ends that gets thinner: 1 inside, 0 outside. */
  const line = (
    x: number,
    y: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    ra: number,
    rb: number,
    e = 0.012,
  ) => {
    const dx = bx - ax,
      dy = by - ay,
      k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return 1 - step(-e, e, Math.hypot(x - ax - dx * k, y - ay - dy * k) - ra - (rb - ra) * k)
  }
  const blob = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
    (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry) // how far outside
  const limb = (x: number, y: number, ax: number, ay: number, bx: number, by: number, ra: number, rb: number) => {
    const dx = bx - ax,
      dy = by - ay,
      k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x - ax - dx * k, y - ay - dy * k) - ra - (rb - ra) * k
  }
  const join = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
  } // two shapes that run into each other
  const fat = (x: number, y: number, cx: number, cy: number, r: number) =>
    Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r)) // where the weight is
  // Little finger, ring, middle, first: three joints each, a little bent, and the tip is the widest part.
  const fingers = [
    [0.335, 0.47, 0.265, 0.6, 0.205, 0.71, 0.034],
    [0.425, 0.52, 0.385, 0.69, 0.36, 0.83, 0.037],
    [0.525, 0.53, 0.525, 0.72, 0.53, 0.88, 0.038],
    [0.62, 0.5, 0.655, 0.67, 0.695, 0.8, 0.037],
  ] as const
  const print = (x: number, y: number) => {
    if (x < 0.1 || x > 0.95 || y < 0.05 || y > 0.97) return 0
    const wx = x + (soft(x * 6, y * 6) - 0.5) * 0.035,
      wy = y + (soft(x * 6 + 31, y * 6) - 0.5) * 0.035
    let d = join(blob(wx, wy, 0.4, 0.27, 0.1, 0.17), blob(wx, wy, 0.59, 0.28, 0.105, 0.16), 0.05),
      w =
        0.8 * fat(x, y, 0.4, 0.24, 0.12) +
        0.85 * fat(x, y, 0.61, 0.28, 0.12) +
        0.9 * fat(x, y, 0.38, 0.45, 0.1) +
        0.9 * fat(x, y, 0.55, 0.46, 0.12)
    d = join(d, blob(wx, wy, 0.48, 0.44, 0.185, 0.085), 0.08)
    d = join(
      d,
      join(limb(wx, wy, 0.64, 0.3, 0.76, 0.42, 0.05, 0.036), limb(wx, wy, 0.76, 0.42, 0.835, 0.51, 0.034, 0.042), 0.02),
      0.05,
    )
    w += fat(x, y, 0.83, 0.5, 0.06) + 0.5 * fat(x, y, 0.72, 0.38, 0.06)
    for (const [ax, ay, bx, by, cx, cy, r] of fingers) {
      d = join(
        d,
        Math.min(limb(wx, wy, ax, ay, bx, by, r * 0.92, r * 0.86), limb(wx, wy, bx, by, cx, cy, r * 0.86, r * 1.08)),
        0.025,
      )
      w +=
        1.1 * fat(x, y, cx, cy, 0.05) +
        0.75 * fat(x, y, (bx + cx) / 2, (by + cy) / 2, 0.045) +
        0.7 * fat(x, y, (ax + bx) / 2, (ay + by) / 2, 0.05)
    }
    return (1 - step(-0.022, 0.012, d)) * (0.16 + 0.84 * step(0.15, 0.85, w))
  }
  const sole = (x: number, y: number) => {
    const wx = x + (soft(x * 6 + 11, y * 6) - 0.5) * 0.03,
      wy = y + (soft(x * 6 + 50, y * 6) - 0.5) * 0.03
    let d = join(blob(wx, wy, 0.5, 0.17, 0.092, 0.11), limb(wx, wy, 0.545, 0.22, 0.575, 0.56, 0.05, 0.062), 0.08)
    d = join(d, blob(wx, wy, 0.485, 0.63, 0.15, 0.105), 0.1)
    for (const [a, b, c] of [
      [0.375, 0.8, 0.047],
      [0.462, 0.83, 0.034],
      [0.535, 0.82, 0.031],
      [0.6, 0.79, 0.029],
      [0.655, 0.745, 0.027],
    ] as const)
      d = Math.min(d, blob(wx, wy, a, b, c, c * 1.25))
    const w =
      fat(x, y, 0.5, 0.16, 0.12) +
      fat(x, y, 0.42, 0.65, 0.13) +
      0.8 * fat(x, y, 0.58, 0.62, 0.11) +
      0.55 * fat(x, y, 0.57, 0.4, 0.13) +
      fat(x, y, 0.4, 0.81, 0.08) +
      0.8 * fat(x, y, 0.58, 0.8, 0.1)
    return (1 - step(-0.02, 0.012, d)) * (0.25 + 0.75 * step(0.15, 0.85, w))
  }
  /** Worked out once for each point of a cell, and then read as often as it takes. */
  const once = (f: (x: number, y: number) => number) => {
    const a = Float32Array.from({ length: CELL * CELL }, (_, k) =>
      f(((k % CELL) + 0.5) / CELL, (Math.floor(k / CELL) + 0.5) / CELL),
    )
    return (x: number, y: number) =>
      x <= 0 || x >= 1 || y <= 0 || y >= 1 ? 0 : a[Math.floor(y * CELL) * CELL + Math.floor(x * CELL)]!
  }
  const palm = once(print),
    bare = once(sole),
    draw: ((x: number, y: number) => number)[] = [
      palm,
      (x, y) => palm(x, y) * step(0.2, 0.55, y + 0.25 * (x - 0.5)),
      (x, y) => palm(x, y) * step(0.25, 0.6, soft(x * 5 + 20, y * 5)), // whole, more fingers than palm, in patches
      (x, y) => {
        const at = y * 0.8 + 0.2
        let v = palm(x, at)
        for (let i = 1; i < 6; i++)
          v = Math.max(
            v,
            palm(x + i * 0.004, Math.min(0.96, at + i * 0.035)) * (0.6 - i * 0.09) * (0.4 + 0.6 * soft(x * 40, 5)),
          )
        return v
      }, // it slid down
      bare,
      (x, y) => bare(x, y) * (0.35 + 0.65 * step(0.35, 0.6, soft(x * 7 + 9, y * 7))),
      (x, y) => {
        let v = 0
        for (let i = 0; i < 4; i++) {
          const a = 0.24 + i * 0.16,
            b = 0.06 * Math.sin(y * 3 + i)
          v = Math.max(
            v,
            line(x, y, a + b, 0.93 - i * 0.03, a + 0.05 + b, 0.1 + i * 0.05, 0.022, 0.004, 0.01) *
              (0.6 + 0.4 * soft(3, y * 30 + i * 9)),
          )
        }
        return v
      },
      (x, y) =>
        (1 - step(0.24, 0.42, Math.abs(x - 0.5) + 0.12 * (soft(2, y * 14) - 0.5))) *
        step(0, 0.05, y) *
        (1 - step(0.95, 1, y)) *
        (0.25 + 0.75 * step(0.3, 0.75, 0.5 * soft(x * 6, y * 16) + 0.5 * soft(x * 14 + 5, y * 47))),
      (x, y) => {
        let v = 0
        for (let i = 0; i < 5; i++) {
          const a = 0.18 + i * 0.155,
            end = [0.35, 0.08, 0.5, 0.2, 0.62][i]!
          v = Math.max(
            v,
            line(x, y, a, 1.05, a + 0.02 * Math.sin(y * 6 + i), end, 0.028, 0.012, 0.02) * (0.4 + 0.6 * y),
          )
        }
        return v
      },
      (x, y) => {
        // a rubber boot: the ball and the heel, with bars across, and a waist that hardly touches
        const wx = x + (soft(x * 6 + 71, y * 6) - 0.5) * 0.02,
          d = Math.min(
            join(blob(wx, y, 0.485, 0.68, 0.135, 0.2), limb(wx, y, 0.505, 0.5, 0.52, 0.36, 0.085, 0.07), 0.1),
            limb(wx, y, 0.52, 0.2, 0.52, 0.25, 0.1, 0.095),
          )
        const bar = 0.5 + 0.5 * Math.sin(y * 95 + (x - 0.5) * (y > 0.35 ? 14 : 0)),
          waist = y > 0.32 && y < 0.5 ? 0.35 : 1
        return (1 - step(-0.014, 0.01, d)) * waist * (0.35 + 0.65 * step(0.25, 0.6, bar))
      },
      (x, y) => {
        // a wet belly and wet sleeves, dragged along: streaks with dry floor between them, the fewer the further out. wet.ts lays one piece over the end of the other
        const out = Math.abs(x - 0.5) / 0.46 + 0.3 * (soft(5 + x * 3, y * 5) - 0.5),
          streak = 0.6 * soft(x * 17, y * 1.3 + 3) + 0.4 * soft(x * 41 + 9, y * 2.7)
        return step(0.3, 0.62, streak + 0.24 - 0.55 * out * out) * (1 - step(0.85, 1, out))
      },
      ...[3, 8].map(seed => {
        // a soaked foot, in a rag or a boot or bare: a full shape that gets deeper towards the middle, so that it dries from the edge, and drops beside it
        const q = row(seed),
          drops = Array.from({ length: 16 }, () => {
            const a = q(0, 6.283),
              far = q(0.16, 0.44)
            return [0.5 + Math.cos(a) * far, 0.5 + Math.sin(a) * far, q(0.006, 0.012) + 0.02 * q() ** 3] as const
          })
        return (x: number, y: number) => {
          const wx = 0.5 + (x - 0.5) * 1.6 + (soft(x * 11 + seed, y * 11) - 0.5) * 0.07,
            wy = 0.5 + (y - 0.5) * 1.6 + (soft(x * 11 + seed, y * 11 + 30) - 0.5) * 0.07
          let d = join(blob(wx, wy, 0.51, 0.2, 0.095, 0.115), limb(wx, wy, 0.53, 0.25, 0.54, 0.55, 0.07, 0.09), 0.06)
          d = join(join(d, blob(wx, wy, 0.49, 0.65, 0.15, 0.14), 0.08), blob(wx, wy, 0.47, 0.79, 0.115, 0.1), 0.06)
          let v = 1 - step(-0.085, 0.008, d)
          for (const [a, b, c] of drops) v = Math.max(v, 0.7 * (1 - step(c * 0.3, c, Math.hypot(x - a, y - b))))
          return v
        }
      }),
    ]
  draw.forEach((f, cell) => {
    for (let j = 0; j < CELL; j++)
      for (let i = 0; i < CELL; i++) {
        const x = (i + 0.5) / CELL,
          y = (j + 0.5) / CELL,
          worn =
            cell === CHALK
              ? 1
              : 0.62 + 0.38 * step(0.2, 0.55, soft(x * 11 + cell * 7, y * 11) * 0.5 + soft(x * 37, y * 37 + cell) * 0.5)
        const rim = Math.min(1, Math.min(i, j, CELL - 1 - i, CELL - 1 - j) / 3) // no print touches the one in the next cell, not in the small pictures either
        out[(Math.floor(cell / CELLS) * CELL + j) * SIZE + (cell % CELLS) * CELL + i] = Math.round(
          255 * Math.min(1, f(x, y)) * worn * (cell === CHALK || cell === RUN ? 1 : rim),
        )
      }
  })
  return out
}

const FADE = 0.09
/** wAge: how long the night has been, see age.ts. What a tide leaves fades in while the house gets older. */
export function createTraces(wAge: THREE.IUniform<number> = { value: 0 }): {
  mesh: THREE.Mesh
  map: THREE.Texture
  frame(): void
} {
  const all = traces(),
    n = all.length,
    position = new Float32Array(n * 12),
    uv = new Float32Array(n * 8),
    factor = new Float32Array(n * 12),
    since = new Float32Array(n * 4),
    index: number[] = [],
    side = new THREE.Vector3(),
    up = new THREE.Vector3(),
    out = new THREE.Vector3()
  all.forEach((q, i) => {
    up.set(...q.up)
    out.set(...q.out)
    side.crossVectors(up, out)
    ;(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
    ).forEach(([a, b], k) => {
      const o = i * 4 + k
      for (const [j, c] of (['x', 'y', 'z'] as const).entries()) {
        position[o * 3 + j] = q.at[j]! + (side[c] * a * q.w) / 2 + (up[c] * b * q.h) / 2
        factor[o * 3 + j] = q.factor[j]!
      }
      since[o] = q.tide ? ageOf(q.tide) : -1
      uv[o * 2] = ((q.cell % CELLS) + (q.mirrored ? -a : a) * 0.5 + 0.5) / CELLS
      uv[o * 2 + 1] = (Math.floor(q.cell / CELLS) + b * 0.5 + 0.5) / CELLS
    })
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('factor', new THREE.BufferAttribute(factor, 3))
  g.setAttribute('since', new THREE.BufferAttribute(since, 1))
  g.setIndex(index)
  g.computeBoundingSphere()
  const map = new THREE.DataTexture(atlas(), SIZE, SIZE, THREE.RedFormat)
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 8
  map.needsUpdate = true
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, wAge },
      fog: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.SrcColorFactor, // 2 × this × what is there: half of the factor is written, and so it can brighten too
      vertexShader: /* glsl */ `
attribute vec3 factor; attribute float since; uniform float wAge; varying vec2 vAt; varying float vFar; flat varying vec3 vFactor;
void main() { vAt = uv; vFactor = mix(vec3(1.0), factor, since < 0.0 ? 1.0 : smoothstep(since - ${FADE}, since, wAge)); vec4 p = viewMatrix * vec4(position, 1.0); vFar = length(p.xyz); gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `
uniform sampler2D map; uniform float fogDensity; varying vec2 vAt; varying float vFar; flat varying vec3 vFactor;
void main() { gl_FragColor = vec4(0.5 * mix(vec3(1.0), vFactor, texture(map, vAt).r * exp(-fogDensity * fogDensity * vFar * vFar)), 1.0); }`,
    }),
  )
  mesh.name = 'traces'
  mesh.renderOrder = 1.8
  mesh.matrixAutoUpdate = false
  // They stand in the order of their tide, so that what has not happened yet is not drawn.
  const from = all.map(q => (q.tide ? ageOf(q.tide) - FADE : -1))
  let shown = -1
  const frame = () => {
    let k = 0
    while (k < n && from[k]! < wAge.value) k++
    if (k !== shown) g.setDrawRange(0, (shown = k) * 6)
  }
  frame()
  return { mesh, map, frame }
}
