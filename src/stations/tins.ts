// The four odd tins. Each has a shape of its own, and everything on it fits that shape: label, lid, food, and how a hand holds it.
import * as THREE from 'three'
import type { PerkId } from '../contract.ts'
import { Kit, lathe, mix, NEAR, noise, pipe, type Geo, type Lamp, type Put, type V3 } from './build.ts'
import { letters, weather } from './letters.ts'
import type { Look, Rect } from './materials.ts'
import type { ShapeName } from './sculpt.ts'

export interface TinLook {
  name: string
  line: string
  color: string
  ink: string
  glow: number
}
/** What a tin costs is not here: the cards on its locker ask rules. */
export const TINS: Record<PerkId, TinLook> = {
  ironbelly: { name: 'Ironbelly', line: 'Whale & barley stew', color: '#a8321f', ink: '#f3e3bf', glow: 0xff5a30 },
  quickhands: { name: 'Quick Hands', line: 'Sprats in mustard', color: '#d39a1e', ink: '#22180a', glow: 0xffc23a },
  sealegs: { name: 'Sea Legs', line: 'Eel in sour brine', color: '#1f7a78', ink: '#eef3df', glow: 0x35e0cf },
  secondwind: { name: 'Second Wind', line: 'Cod liver & rum', color: '#54407f', ink: '#efe6f6', glow: 0xa77bff },
}

// ---------------------------------------------------------------- shapes
/**
 * How a tin is built. a and b are half its width and depth, e makes the round (2) square (8), h is its height. Its foot is
 * at the origin and its front looks along +z. label is where the paper sits, curl how the lid rolls up: how tight and how thick.
 */
interface Form {
  a: number
  b: number
  e: number
  h: number
  /** How much smaller the top is. */ slim: number
  label: [number, number]
  curl: [number, number]
  food: number
}
export const FORM: Record<PerkId, Form> = {
  ironbelly: { a: 0.05, b: 0.05, e: 2, h: 0.142, slim: 1, label: [0.018, 0.124], curl: [0.016, 0.0022], food: 0.118 },
  quickhands: {
    a: 0.064,
    b: 0.042,
    e: 2.7,
    h: 0.027,
    slim: 1.03,
    label: [0.006, 0.021],
    curl: [0.0045, 0.0014],
    food: 0.0215,
  },
  sealegs: { a: 0.05, b: 0.031, e: 7, h: 0.09, slim: 0.82, label: [0.009, 0.08], curl: [0.0085, 0.0018], food: 0.074 },
  // A ball with a neck. Its sides are not straight, so it has a profile of its own below.
  secondwind: { a: 0.042, b: 0.042, e: 2, h: 0.094, slim: 1, label: [0.018, 0.062], curl: [0, 0], food: 0.084 },
}
const BALL: [number, number][] = [
  [0, 0.003],
  [0.02, 0.003],
  [0.022, 0],
  [0.025, 0.002],
  [0.034, 0.012],
  [0.04, 0.024],
  [0.042, 0.038],
  [0.0405, 0.05],
  [0.036, 0.061],
  [0.028, 0.071],
  [0.019, 0.077],
  [0.0155, 0.081],
  [0.0155, 0.081],
  [0.0145, 0.082],
  [0.0145, 0.094],
  [0.0145, 0.094],
  [0.0125, 0.094],
  [0.0125, 0.094],
  [0.012, 0.07],
]
const SEG = 48
type Rim = { x: number; z: number; nx: number; nz: number }
/** The outline seen from above, in even steps. It starts at the back and runs over the left to the front, so that a label reads round it. */
const rims = new Map<Form, Rim[]>()
function around(f: Form, i: number): Rim {
  let all = rims.get(f)
  if (all) return all[i]
  const k = 2 / f.e,
    fine: Rim[] = [],
    long = [0],
    N = 1440
  for (let j = 0; j <= N; j++) {
    const t = (j / N) * Math.PI * 2,
      s = -Math.sin(t),
      c = -Math.cos(t),
      x = f.a * Math.sign(s) * Math.abs(s) ** k,
      z = f.b * Math.sign(c) * Math.abs(c) ** k,
      nx = (Math.sign(x) * (Math.abs(x) / f.a) ** (f.e - 1)) / f.a,
      nz = (Math.sign(z) * (Math.abs(z) / f.b) ** (f.e - 1)) / f.b,
      l = Math.hypot(nx, nz) || 1
    fine.push({ x, z, nx: nx / l, nz: nz / l })
    if (j) long.push(long[j - 1] + Math.hypot(x - fine[j - 1].x, z - fine[j - 1].z))
  }
  all = []
  for (let n = 0, j = 0; n <= SEG; n++) {
    while (j < N && long[j] < (n / SEG) * long[N]) j++
    all.push(fine[n === SEG ? N : j])
  }
  rims.set(f, all)
  return all[i]
}
/** A wall along that outline. A row is a height, how far it stands out, and how large the outline is there. Inside looks in. */
function wall(f: Form, rows: readonly (readonly [y: number, out: number])[], label?: Rect, inside = false): Geo {
  const g: Geo = { p: [], n: [], uv: [], i: [] },
    size = (y: number) => mix(1, f.slim, y / f.h),
    y0 = rows[0][0],
    y1 = rows[rows.length - 1][0]
  for (const [r, [y, out]] of rows.entries()) {
    const same = (i: number, j: number) => rows[i][0] === rows[j][0] && rows[i][1] === rows[j][1],
      back = r > 0 && !same(r, r - 1) ? r - 1 : r,
      fore = r < rows.length - 1 && !same(r, r + 1) ? r + 1 : r
    const dy = rows[fore][0] - rows[back][0],
      dr = rows[fore][1] - rows[back][1] + (size(rows[fore][0]) - size(rows[back][0])) * f.b,
      l = Math.hypot(dy, dr) || 1,
      side = (inside ? -1 : 1) * (dy < 0 ? -1 : 1),
      up = Math.abs(dy) / l,
      tip = (-dr / l) * Math.sign(dy || 1)
    for (let i = 0; i <= SEG; i++) {
      const o = around(f, i),
        s = size(y)
      g.p.push(o.x * s + o.nx * out, y, o.z * s + o.nz * out)
      if (dy === 0) g.n.push(0, inside ? -Math.sign(dr) || 1 : 1, 0)
      else g.n.push(o.nx * up * side, tip * side * (dy < 0 ? -1 : 1), o.nz * up * side)
      g.uv.push(
        label ? mix(label.u0, label.u1, i / SEG) : (i / SEG) * 0.3,
        label ? mix(label.v0, label.v1, (y - y0) / (y1 - y0)) : y,
      )
      if (r && i && !same(r, r - 1)) {
        const q = r * (SEG + 1) + i,
          u = q - SEG - 1
        faces(g, u - 1, q - 1, q, u)
      }
    }
  }
  return g
}
/** Two triangles, turned so that they look the way their first point does. */
function faces(g: Geo, a: number, b: number, c: number, d: number) {
  for (const [i, j, k] of [
    [a, b, c],
    [a, c, d],
  ]) {
    const P = (q: number, x: number) => g.p[q * 3 + x],
      u = [0, 1, 2].map(x => P(j, x) - P(i, x)),
      v = [0, 1, 2].map(x => P(k, x) - P(i, x)),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    let s = 0
    for (const q of [i, j, k]) for (let x = 0; x < 3; x++) s += n[x] * g.n[q * 3 + x]
    if (s < 0) g.i.push(i, k, j)
    else g.i.push(i, j, k)
  }
}
/** A flat face over the whole outline. */
function flat(f: Form, y: number, inset: number, up = true): Geo {
  const g: Geo = { p: [0, y, 0], n: [0, up ? 1 : -1, 0], uv: [0, 0], i: [] },
    s = mix(1, f.slim, y / f.h)
  for (let i = 0; i <= SEG; i++) {
    const o = around(f, i)
    g.p.push(o.x * s - o.nx * inset, y, o.z * s - o.nz * inset)
    g.n.push(0, up ? 1 : -1, 0)
    g.uv.push(o.x, o.z)
    if (i) faces(g, 0, i, i + 1, i + 1)
  }
  return g
}
/**
 * The lid with `off` metres of it torn loose, from the front to the back. What is loose rolls up on itself, or on the key.
 * At 0 it is shut, at the end it hangs on by its last edge.
 */
function lid(f: Form, off: number, r?: Rect): { top: Geo; under: Geo; edge: V3; roll: V3 } {
  const s = f.slim,
    a = f.a * s - 0.0022,
    b = f.b * s - 0.0022,
    y = f.h - 0.0012,
    rows = 20,
    [r0, c] = f.curl,
    turn = (Math.sqrt(r0 * r0 + 2 * c * off) - r0) / c,
    R = r0 + c * turn,
    top: Geo = { p: [], n: [], uv: [], i: [] },
    under: Geo = { p: [], n: [], uv: [], i: [] },
    edge = [0, 0, 0] as [number, number, number]
  for (let i = 0; i <= rows; i++) {
    const z0 = b - (i / rows) * b * 2,
      half = a * Math.max(0, 1 - (Math.abs(z0) / b) ** f.e) ** (1 / f.e),
      l = off - (b - z0)
    let z = z0,
      h = 0,
      ny = 1,
      nz = 0
    if (l > 0) {
      const t = (R - Math.sqrt(Math.max(0, R * R - 2 * c * l))) / c,
        q = R - c * t
      z = b - off + q * Math.sin(t)
      h = R - q * Math.cos(t)
      ny = Math.cos(t)
      nz = -Math.sin(t)
    }
    if (!i) {
      edge[0] = 0
      edge[1] = y + h
      edge[2] = z
    }
    for (const x of [-1, 0, 1])
      for (const [g, side] of [
        [top, 1],
        [under, -1],
      ] as const) {
        g.p.push(x * half, y + h + (side - 1) * 0.0004 * ny, z + (side - 1) * 0.0004 * nz)
        g.n.push(0, ny * side, nz * side)
        g.uv.push(
          r && side > 0 ? mix(r.u0, r.u1, (x * half) / a / 2 + 0.5) : x * half,
          r && side > 0 ? mix(r.v0, r.v1, 0.5 - z0 / b / 2) : z0,
        )
      }
    if (i)
      for (const g of [top, under])
        for (const o of [0, 1]) {
          const q = i * 3 + o
          faces(g, q - 3, q, q + 1, q - 2)
        }
  }
  return { top, under, edge, roll: [0, y + R, b - off] }
}

// ---------------------------------------------------------------- paper and print
/** Pixels on the sheet: the band round the tin, and under it what is printed on the lid. */
const PAPER = { w: 500, h: 200, lid: 72 }
interface Paper {
  band: Rect
  lid: Rect
}
export function label(look: Look, id: PerkId): Paper {
  const t = TINS[id],
    f = FORM[id],
    { w, h } = PAPER,
    wide = id === 'quickhands',
    band = wide ? 44 : 128,
    all = look.sheet.picture(`tin:${id}`, w, h, g => {
      g.save()
      g.beginPath()
      g.rect(-2, -2, w + 4, band + 2)
      g.clip()
      g.fillStyle = t.color
      g.fillRect(-2, -2, w + 4, band + 4)
      g.fillStyle = t.ink
      g.fillRect(0, 6, w, 3)
      g.fillRect(0, band - 9, w, 3)
      // The name stands in front and once more behind, where the band is closed.
      for (const x of [0, w / 2, w]) {
        g.save()
        g.translate(x, 0)
        g.strokeStyle = g.fillStyle = t.ink
        g.lineCap = g.lineJoin = 'round'
        if (wide) letters(g, t.name, 0, 33, { size: 20, weight: 0.2, align: 'center', fit: 190 })
        else {
          g.save()
          g.translate(0, 38)
          g.scale(0.78, 0.78)
          emblem(g, id, 0, 0)
          g.restore()
          letters(g, t.name, 0, 95, { size: 26, weight: 0.21, align: 'center', fit: id === 'sealegs' ? 140 : 165 })
          letters(g, t.line, 0, 112, { size: 10, weight: 0.13, align: 'center', fit: 150 })
        }
        g.restore()
      }
      weather(g, w, band, t.name.length * 250)
      g.restore()
      // The lid: tinplate with pressed rings. That of the fish tin is painted, for it is all that one sees of it.
      const ly = band + 6,
        lh = h - ly,
        lw = wide ? (lh * f.a) / f.b : 92
      g.save()
      g.beginPath()
      g.rect(-2, ly - 2, lw + 4, lh + 4)
      g.clip()
      g.translate(0, ly)
      g.fillStyle = wide ? t.color : '#b9b5a8'
      g.fillRect(-2, -2, lw + 4, lh + 4)
      g.lineCap = g.lineJoin = 'round'
      for (const [inset, dark] of [
        [4, 0.35],
        [6, -0.5],
        [13, 0.3],
        [15, -0.45],
      ] as const) {
        g.strokeStyle = dark > 0 ? `rgba(30,26,20,${dark})` : `rgba(255,252,240,${-dark})`
        g.lineWidth = 1.6
        g.beginPath()
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2,
            q = 2 / f.e,
            x = lw / 2 + (lw / 2 - inset) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** q,
            y = lh / 2 + (lh / 2 - inset) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** q
          if (i) g.lineTo(x, y)
          else g.moveTo(x, y)
        }
        g.stroke()
      }
      if (wide) {
        g.strokeStyle = g.fillStyle = t.ink
        g.save()
        g.translate(lw / 2, 50)
        g.scale(1.05, 1.05)
        emblem(g, id, 0, 0)
        g.restore()
        letters(g, t.name, lw / 2, 106, { size: 23, weight: 0.21, align: 'center', fit: 165 })
      }
      weather(g, lw, lh, t.name.length * 90)
      g.restore()
    }),
    U = (x: number) => mix(all.u0, all.u1, x / w),
    V = (y: number) => mix(all.v1, all.v0, y / h),
    ly = band + 6,
    lw = wide ? ((h - ly) * f.a) / f.b : 92
  return {
    band: { u0: U(0), u1: U(w), v0: V(band), v1: V(0) },
    lid: { u0: U(1), u1: U(lw - 1), v0: V(h - 1), v1: V(ly + 1) },
  }
}
export function emblem(g: CanvasRenderingContext2D, id: PerkId, x: number, y: number) {
  g.save()
  g.translate(x, y)
  g.lineWidth = 5
  g.beginPath()
  if (id === 'ironbelly') {
    g.ellipse(-8, 0, 52, 24, 0, 0.35, 5.95)
    g.moveTo(40, -9)
    g.quadraticCurveTo(58, -6, 66, -26)
    g.moveTo(40, 9)
    g.quadraticCurveTo(60, 4, 74, -16)
    g.moveTo(-36, -4)
    g.lineTo(-35, -4)
    g.moveTo(-58, 8)
    g.quadraticCurveTo(-40, 14, -22, 8)
  } else if (id === 'quickhands')
    for (const o of [-20, 0, 20]) {
      g.moveTo(-48 + o * 0.6, o)
      g.quadraticCurveTo(-6 + o * 0.6, o - 15, 34 + o * 0.6, o)
      g.quadraticCurveTo(-6 + o * 0.6, o + 13, -48 + o * 0.6, o)
      g.moveTo(34 + o * 0.6, o)
      g.lineTo(50 + o * 0.6, o - 8)
      g.moveTo(34 + o * 0.6, o)
      g.lineTo(50 + o * 0.6, o + 8)
    }
  else if (id === 'sealegs') {
    g.moveTo(-66, 10)
    for (let i = 0; i < 4; i++) g.quadraticCurveTo(-50 + i * 34, i % 2 ? 34 : -22, -32 + i * 34, i % 2 ? 10 : 6)
    g.moveTo(-60, -20)
    g.lineTo(-40, -20)
    g.moveTo(10, 28)
    g.lineTo(36, 28)
  } else {
    g.arc(0, 0, 30, -2.6, 1.9)
    g.moveTo(-26, -15)
    g.lineTo(-40, -8)
    g.moveTo(-26, -15)
    g.lineTo(-20, -30)
    g.moveTo(0, -14)
    g.lineTo(0, 2)
    g.lineTo(13, 9)
  }
  g.stroke()
  g.restore()
}

// ---------------------------------------------------------------- the pieces
const PLATE = 0xe8e6dd
/** Everything of a tin but its lid and what is in it. bail: how far its handle is folded back, for the one that has one. */
function body(look: Look, id: PerkId, open: boolean, bail: number): Kit {
  const k = new Kit(),
    f = FORM[id],
    p = label(look, id),
    [l0, l1] = f.label,
    round = (o: readonly (readonly [number, number])[], most: number) =>
      lathe(o, most, undefined, open ? NEAR : undefined)
  if (id === 'secondwind') {
    const paper = BALL.filter(([, y]) => y > l0 - 0.006 && y < l1),
      side = round(
        [[mix(0.034, 0.04, 0.5), 0.018], ...paper, [0.0352, 0.062]].map(([r, y]) => [r + 0.0004, y] as const),
        36,
      ),
      rows = paper.length + 2,
      n = side.uv.length / 2 / rows
    // It turns the other way round than the sides above, and starts at the right.
    for (let i = 0; i < side.uv.length / 2; i++) {
      side.uv[i * 2] = mix(p.band.u1, p.band.u0, ((i % n) / (n - 1) + 0.25) % 1.0001)
      side.uv[i * 2 + 1] = mix(p.band.v0, p.band.v1, Math.floor(i / n) / (rows - 1))
    }
    // The seam lies where the band is closed, so no face may run over it backwards.
    for (let i = 0; i < side.i.length; i += 3) {
      const us = [0, 1, 2].map(j => side.uv[side.i[i + j] * 2])
      if (Math.max(...us) - Math.min(...us) > (p.band.u1 - p.band.u0) / 2) side.i[i + 1] = side.i[i + 2] = side.i[i]
    }
    k.add('sign', side).add('bright', round(BALL, 32), { color: PLATE })
    k.add(
      'plain',
      round(
        [
          [0.0123, 0.085],
          [0, 0.0845],
        ],
        16,
      ),
      { color: 0x3a2208, rough: 0.12 },
    )
    // The thread that the cap goes on.
    for (const y of [0.0855, 0.0895])
      k.add(
        'bright',
        round(
          [
            [0.0145, y - 0.0012],
            [0.0158, y],
            [0.0145, y + 0.0012],
          ],
          20,
        ),
        { color: PLATE },
      )
    return k
  }
  const h = f.h,
    ribs: [number, number][] =
      id === 'ironbelly'
        ? [
            [0.012, 0],
            [0.0135, 0.0014],
            [0.015, 0],
            [0.018, 0],
          ]
        : []
  k.add(
    'sign',
    wall(
      f,
      [
        [l0, 0.0003],
        [l1, 0.0003],
      ],
      p.band,
    ),
  )
  k.add(
    'bright',
    wall(f, [[0, -0.0015], [0, 0.0014], [0, 0.0014], [0.0035, 0.0018], [0.006, 0], ...ribs, [l0 + 0.001, 0]]),
    { color: PLATE },
  ).add('bright', flat(f, 0.0015, 0.0015, false), { color: PLATE, shade: 0.7 })
  k.add(
    'bright',
    wall(f, [
      [l1 - 0.001, 0],
      [h - 0.006, 0],
      [h - 0.0035, 0.0018],
      [h, 0.0014],
      [h, 0.0014],
      [h, -0.0022],
    ]),
    { color: PLATE },
  )
  if (open) {
    const deep = [h, h * 0.72, h * 0.4, 0.004]
    for (let i = 0; i < 3; i++)
      k.add(
        'bright',
        wall(
          f,
          [
            [deep[i + 1], -0.0022],
            [deep[i], -0.0022],
          ],
          undefined,
          true,
        ),
        { color: PLATE, shade: [0.8, 0.5, 0.3][i] },
      )
    k.add('bright', flat(f, 0.004, 0.0024), { color: PLATE, shade: 0.28 })
  }
  if (id === 'ironbelly') {
    // Two ears, a wire that hangs in them and a wooden grip on it.
    const y = 0.127,
      w = 0.0535,
      c = Math.cos(bail),
      s = Math.sin(bail),
      at = (x: number, u: number): V3 => [x, y + u * c, -u * s],
      wire: V3[] = []
    for (const q of [-1, 1])
      k.add(
        'steel',
        lathe(
          [
            [0, 0.0035],
            [0.0055, 0.003],
            [0.007, 0],
          ],
          12,
        ),
        { at: [q * 0.05, y, 0], rot: [0, 0, (-q * Math.PI) / 2] },
      )
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI
      wire.push(at(Math.cos(a) * w * (1 - 0.16 * Math.sin(a) ** 6), 0.072 * Math.sin(a) ** 0.72))
    }
    k.add('steel', pipe(wire, 0.0017, 6, 40)).add(
      'wood',
      lathe(
        [
          [0, -0.021],
          [0.0045, -0.021],
          [0.0062, -0.012],
          [0.0066, 0],
          [0.0062, 0.012],
          [0.0045, 0.021],
          [0, 0.021],
        ],
        10,
      ),
      { at: at(0, 0.0725), rot: [0, 0, Math.PI / 2], color: 0xb98d5c },
    )
  }
  return k
}
/** What a screw cap looks like, its foot at the origin. */
function cap(): Kit {
  const k = new Kit()
  k.add(
    'bright',
    lathe(
      [
        [0.0165, 0],
        [0.018, 0.0015],
        [0.018, 0.0125],
        [0.0165, 0.0145],
        [0.0165, 0.0145],
        [0.012, 0.0152],
        [0, 0.0152],
      ],
      24,
    ),
    { color: 0xcfc9ff },
  )
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    k.box('bright', 0.0016, 0.0105, 0.0018, {
      at: [Math.cos(a) * 0.018, 0.007, Math.sin(a) * 0.018],
      rot: [0, -a, 0],
      color: 0xcfc9ff,
      bevel: 0.0004,
    })
  }
  return k
}
/** The key that opens it: a wire with a loop, along x, its slot at the origin. */
function winder(): Kit {
  const k = new Kit()
  k.rod('bright', 0.0022, 0.115, { at: [0.008, 0, 0], rot: [0, 0, Math.PI / 2], seg: 8 }).add(
    'bright',
    pipe(
      [
        [0.066, 0, 0],
        [0.074, 0.013, 0],
        [0.09, 0.013, 0],
        [0.098, 0, 0],
        [0.09, -0.013, 0],
        [0.074, -0.013, 0],
      ],
      0.0022,
      6,
      30,
      true,
    ),
    {},
  )
  return k
}
/** The food: a flat surface with what swims in it, its middle at the origin. It sinks while it is eaten. */
function food(id: PerkId): Kit {
  const k = new Kit(),
    f = FORM[id],
    g = flat({ ...f, slim: 1 }, 0, 0.0024),
    s = id === 'sealegs' ? 0.85 : id === 'quickhands' ? 1.02 : 1,
    [soup, bits] = (
      {
        ironbelly: [0x54240e, 0xa9834a],
        quickhands: [0xb07a10, 0xc3cdd0],
        sealegs: [0x4c5a2a, 0x1d2620],
        secondwind: [0x3a2208, 0x3a2208],
      } as const
    )[id]
  if (id === 'secondwind') return k
  k.add('plain', g, { color: soup, rough: 0.12, scale: [s, 1, s] })
  if (id === 'ironbelly')
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        d = 0.042 * Math.sqrt(noise(i + 3)),
        big = i % 4 === 0
      k.add(
        'plain',
        lathe(
          [
            [0.0085, -0.004],
            [0.0078, 0.002],
            [0.004, 0.0052],
            [0, 0.006],
          ],
          7,
        ),
        {
          at: [Math.cos(a) * d, 0, Math.sin(a) * d],
          rot: [noise(i) * 0.4, i, 0],
          scale: big ? [1.15, 1.1, 0.95] : [0.5, 0.7, 0.36],
          color: big ? 0x3d1a10 : i % 3 ? bits : 0xd9782e,
          rough: 0.25,
        },
      )
    }
  // Sprats lie side by side, heads and tails in turn.
  if (id === 'quickhands')
    for (let i = 0; i < 5; i++) {
      const w = i % 2 ? -1 : 1,
        z = (i - 2) * 0.0135,
        half = 0.054 * Math.sqrt(1 - (Math.abs(z) / 0.05) ** 2)
      k.add(
        'bright',
        lathe(
          [
            [0, -half],
            [0.0045, -half * 0.93],
            [0.0068, -half * 0.6],
            [0.0062, 0],
            [0.004, half * 0.55],
            [0.0018, half * 0.82],
            [0, half * 0.84],
          ],
          10,
        ),
        { at: [0, 0.001, z], rot: [0, noise(i) * 0.1 - 0.05, (w * Math.PI) / 2], scale: [0.8, 1, 1], color: bits },
      ).add(
        'plain',
        lathe(
          [
            [0.0044, 0],
            [0, 0.002],
          ],
          8,
        ),
        { at: [half * 0.86 * w, 0.0052, z + 0.0015], scale: [0.35, 1, 0.35], color: 0x101010, rough: 0.1 },
      )
      k.box('bright', 0.012, 0.0016, 0.01, { at: [-half * 0.84 * w, 0.002, z], color: bits, bevel: 0.0004 })
    }
  // One eel, laid to and fro.
  if (id === 'sealegs') {
    const way: V3[] = [
      [-0.034, 0.001, -0.014],
      [0.006, 0.003, -0.016],
      [0.031, 0.002, -0.012],
      [0.032, 0.002, -0.001],
      [0, 0.004, 0.001],
      [-0.031, 0.002, 0.001],
      [-0.033, 0.002, 0.012],
      [-0.004, 0.003, 0.0155],
      [0.03, 0.001, 0.014],
    ]
    k.add('plain', pipe(way, 0.0062, 9, 60), { color: bits, rough: 0.12 }).add(
      'plain',
      pipe(
        way.map(([x, y, z]) => [x, y + 0.0022, z + 0.0015] as V3),
        0.0046,
        8,
        60,
      ),
      { color: 0x8f9a6a, rough: 0.12 },
    )
  }
  return k
}

/** How many pictures of its lid a tin has, from shut to open. */
export const LIDS = 18
export interface OpenTin {
  body: THREE.BufferGeometry
  food: Kit
  lids: THREE.BufferGeometry[]
  key: Kit | null
  /** For each picture of the lid: where its loose edge is, and the middle of the roll. */ edge: V3[]
  roll: V3[]
  /** Points on its outside when it is empty, to know how it lies. */ hull: THREE.Vector3[]
}
/** The tin as it stands in the locker. */
export function shut(look: Look, id: PerkId): Kit {
  const k = body(look, id, false, 0),
    f = FORM[id]
  if (id === 'secondwind') return k.join(cap(), { at: [0, 0.0815, 0] })
  const l = lid(f, 0, label(look, id).lid)
  k.add('sign', l.top)
  if (id === 'quickhands') k.join(winder(), { at: [0, f.h + 0.002, f.b * 0.72] })
  if (id === 'ironbelly') tab(k, [0, f.h - 0.0005, 0.03], 0)
  return k
}
/** The ring that one pulls. */
function tab(k: Kit, at: V3, tilt: number) {
  k.add(
    'bright',
    pipe(
      Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2
        return [Math.cos(a) * 0.0085, 0.0022, Math.sin(a) * 0.0105 + 0.006] as V3
      }),
      0.0016,
      6,
      24,
      true,
    ),
    { at, rot: [tilt, 0, 0], color: PLATE },
  )
}
/** The same tin in pieces, for the hands. */
export function pieces(look: Look, id: PerkId, lamp: Lamp): OpenTin {
  const f = FORM[id],
    print = label(look, id).lid,
    lids: THREE.BufferGeometry[] = [],
    edge: V3[] = [],
    roll: V3[] = [],
    all = body(look, id, true, 1.15).geometry(lamp),
    hull: THREE.Vector3[] = []
  if (id === 'secondwind') {
    lids.push(cap().geometry(lamp))
    for (let i = 0; i < LIDS; i++) {
      edge.push([0, 0.0915, 0])
      roll.push([0, 0.0815, 0])
    }
  } else
    for (let i = 0; i < LIDS; i++) {
      const off = (i / (LIDS - 1)) * (f.b * f.slim * 2 - 0.0075),
        l = lid(f, off, print),
        k = new Kit()
      k.add('sign', l.top).add('bright', l.under, { color: 0xf0eee6, shade: 0.85 })
      if (id === 'ironbelly')
        tab(k, [0, l.edge[1] + 0.0006, l.edge[2] - (i ? 0 : 0.014)], i ? -Math.min(2.6, off / 0.02) : 0)
      lids.push(k.geometry(lamp))
      edge.push(l.edge)
      roll.push(l.roll)
    }
  // The outermost points in many directions.
  const seen = new Set<string>(),
    v = new THREE.Vector3(),
    d = new THREE.Vector3(),
    p = all.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < 240; i++) {
    const y = 1 - (i + 0.5) / 120,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996
    d.set(Math.cos(a) * r, y, Math.sin(a) * r)
    let far = -1
    const best = new THREE.Vector3()
    for (let j = 0; j < p.count; j++)
      if (v.fromBufferAttribute(p, j).dot(d) > far) {
        far = v.dot(d)
        best.copy(v)
      }
    const key = best
      .toArray()
      .map(x => x.toFixed(4))
      .join()
    if (!seen.has(key)) {
      seen.add(key)
      hull.push(best)
    }
  }
  return {
    body: all,
    food: food(id),
    lids,
    key: id === 'quickhands' || id === 'sealegs' ? winder() : null,
    edge,
    roll,
    hull,
  }
}

// ---------------------------------------------------------------- how it is held
/**
 * x to the right, y up and z towards the player, with the foot of the tin at the origin. A hand that goes round it is made
 * wider or flatter to fit, one that lies flat carries it.
 */
export const HELD: Record<PerkId, { hand: ShapeName; put: Put; scale: number }> = {
  ironbelly: { hand: 'hug', put: { at: [-0.002, 0.07, 0], rot: [0, Math.PI, 0] }, scale: 1 },
  quickhands: { hand: 'palm', put: { at: [-0.004, -0.001, 0.02], rot: [Math.PI, 0, Math.PI / 2] }, scale: 1.12 },
  sealegs: { hand: 'hold', put: { at: [0.001, 0.046, 0.002], rot: [0, Math.PI, 0], scale: [1.21, 1, 1.02] }, scale: 1 },
  secondwind: { hand: 'hold', put: { at: [0, 0.036, 0], rot: [0, Math.PI, 0], scale: [1.075, 0.96, 1.075] }, scale: 1 },
}
