// Moulds what is made of thick rubber and stands on the lockers: a pair of long gloves and a sea boot. Made here, from nothing but numbers, as sculpt.py does it
// for the hands, and put into the same file. The game only reads them.
//   node tools/stations/rubber.ts public/stations/sculpt.bin && node tools/stations/lighter.ts public/stations/sculpt.bin
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { clamp, mix, smooth, type Geo, type V3 } from '../../src/stations/build.ts'

// ---------------------------------------------------------------- a skin round a distance function
/** Metres to the surface, less than nothing inside. */
type Field = (x: number, y: number, z: number) => number
/** Math.hypot takes several times as long, and this is asked for a million times. */
const span = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)
/** The smaller of two distances, with a fillet k wide where they meet. */
const melt = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k)
  return mix(b, a, h) - k * h * (1 - h)
}
/** A round bar from a to b, that is as thick as ra at one end and rb at the other. */
function bar(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb = ra): number {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))
  return span(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - mix(ra, rb, t)
}
/** Its skin, with a point about every cell metres. Hollows and folds come out darker. */
function mould(f: Field, lo: V3, hi: V3, cell: number): Geo {
  const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1),
    d = new Float32Array(nx * ny * nz),
    at = (i: number, j: number, k: number) => i + nx * (j + ny * k),
    up = nx * ny,
    B = 4
  // First coarse, and then fine only where the skin can be.
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const mid = f(lo[0] + (i + B / 2) * cell, lo[1] + (j + B / 2) * cell, lo[2] + (k + B / 2) * cell),
          far = Math.abs(mid) > cell * B
        for (let c = k; c < Math.min(nz, k + B); c++)
          for (let b = j; b < Math.min(ny, j + B); b++)
            for (let a = i; a < Math.min(nx, i + B); a++)
              d[at(a, b, c)] = far ? mid : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell)
      }
  const g: Geo = { p: [], n: [], uv: [], i: [], c: [] },
    id = new Int32Array(d.length).fill(-1),
    e = cell * 0.12,
    n = [0, 0, 0]
  /** The way out at a point, into n, and how far the skin is. */
  const slope = (x: number, y: number, z: number) => {
    const o = f(x, y, z)
    n[0] = f(x + e, y, z) - o
    n[1] = f(x, y + e, z) - o
    n[2] = f(x, y, z + e) - o
    const l = span(n[0], n[1], n[2]) || 1
    n[0] /= l
    n[1] /= l
    n[2] /= l
    return o
  }
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        // Most cells are all inside or all outside.
        const o = at(i, j, k),
          side = d[o] < 0
        if (
          side === d[o + 1] < 0 &&
          side === d[o + nx] < 0 &&
          side === d[o + nx + 1] < 0 &&
          side === d[o + up] < 0 &&
          side === d[o + up + 1] < 0 &&
          side === d[o + up + nx] < 0 &&
          side === d[o + up + nx + 1] < 0
        )
          continue
        let cuts = 0,
          px = 0,
          py = 0,
          pz = 0
        const edge = (a: number, b: number, c: number, x: number, y: number, z: number) => {
          const u = d[at(i + a, j + b, k + c)],
            v = d[at(i + x, j + y, k + z)]
          if (u < 0 === v < 0) return
          const t = u / (u - v)
          cuts++
          px += a + (x - a) * t
          py += b + (y - b) * t
          pz += c + (z - c) * t
        }
        for (const [a, b] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          edge(0, a, b, 1, a, b)
          edge(a, 0, b, a, 1, b)
          edge(a, b, 0, a, b, 1)
        }
        let x = lo[0] + (i + px / cuts) * cell,
          y = lo[1] + (j + py / cuts) * cell,
          z = lo[2] + (k + pz / cuts) * cell
        for (let s = 0; s < 2; s++) {
          const far = clamp(slope(x, y, z), -cell / 2, cell / 2)
          x -= n[0] * far
          y -= n[1] * far
          z -= n[2] * far
        }
        let open = 1
        for (const [h, w] of [
          [0.008, 0.3],
          [0.025, 0.4],
          [0.07, 0.3],
        ])
          open -= w * (1 - clamp(f(x + n[0] * h, y + n[1] * h, z + n[2] * h) / h))
        id[at(i, j, k)] = g.p.length / 3
        g.p.push(x, y, z)
        g.n.push(n[0], n[1], n[2])
        g.uv.push(x, y)
        const c = 0.25 + 0.75 * open
        g.c!.push(c, c, c)
      }
  const quad = (a: number, b: number, c: number, e: number, turn: boolean) => {
    if (a < 0 || b < 0 || c < 0 || e < 0) return
    if (turn) g.i.push(a, c, b, a, e, c)
    else g.i.push(a, b, c, a, c, e)
  }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = d[at(i, j, k)] < 0
        if (s !== d[at(i + 1, j, k)] < 0)
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s)
        if (s !== d[at(i, j + 1, k)] < 0)
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s)
        if (s !== d[at(i, j, k + 1)] < 0)
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s)
      }
  return g
}

// ---------------------------------------------------------------- dirt
/** Paints a shape by place: the function gives a colour for every point, and dirt and folds stay as they are. */
function tint(g: Geo, f: (x: number, y: number, z: number) => THREE.Color): Geo {
  for (let i = 0; i < g.p.length; i += 3) {
    const c = f(g.p[i], g.p[i + 1], g.p[i + 2])
    g.c![i] *= c.r
    g.c![i + 1] *= c.g
    g.c![i + 2] *= c.b
  }
  return g
}
const C = (n: number) => new THREE.Color(n)
/** Smooth noise, -1..1. */
const cloud = (x: number, y: number, z: number, f: number) =>
  (Math.sin(x * f + 1.3 * Math.sin(y * f * 0.7)) +
    Math.sin(y * f * 1.1 + 2 + Math.sin(z * f)) +
    Math.sin(z * f * 1.3 + x * f * 0.6 + 4)) /
  3

/** How dirty a place is: blotches, and what has run down from them. more adds to it. */
const soiled = (x: number, y: number, z: number, more: number) =>
  clamp(
    0.12 +
      more +
      0.4 * clamp(cloud(x, y, z, 26) + 0.15) +
      0.5 * clamp(cloud(x * 3.5, y * 0.5, z * 3.5 + 1, 24) - 0.25) * (0.5 + 0.5 * cloud(x, y, z, 11)),
  )

// ---------------------------------------------------------------- Quick Hands
/** A long rubber glove that dries on its peg, all five fingers up and nobody in it: flat, dented and folded at the joints. Its hem is at the origin and its palm looks along +z. One finger has fallen over: the ring finger where which is less than 0, and else the little one. Never the first one, which would make a sign with the thumb. */
function glove(which: number): Geo {
  // Root, joint and tip of each finger, and how thick it is.
  const fingers: [V3, V3, V3, number, number][] = [
    [[-0.044, 0.565, 0], [-0.077, 0.643, 0.004], [-0.1, 0.7, 0.012], 0.0205, 0.017],
    [[-0.017, 0.585, 0], [-0.03, 0.68, 0.003], [-0.037, 0.755, -0.006], 0.0215, 0.018],
    [[0.014, 0.58, 0], [0.024, 0.672, 0.002], [0.029, 0.745, 0.01], 0.021, 0.0175],
    [[0.043, 0.555, 0], [0.071, 0.626, 0.006], [0.092, 0.68, 0.018], 0.0185, 0.0155],
  ]
  const fallen = fingers[which < 0 ? 2 : 3]
  fallen[2] = [fallen[1][0] + 0.008, fallen[1][1] + 0.03, fallen[1][2] + 0.05]
  const f = (x: number, y: number, z: number) => {
    // Empty rubber is wider than it is deep. Hand and sleeve are asked only where they can be nearest, which halves the work.
    const flat = z * mix(1.05, 1.32, smooth(y, 0.36, 0.5))
    let d = 1
    if (y > 0.4) {
      for (const [a, b, c, ra, rc] of fingers) {
        const m = (ra + rc) / 2
        d = melt(d, melt(bar(x, y, flat, a, b, ra, m * 0.93), bar(x, y, flat, b, c, m * 0.95, rc), 0.004), 0.011)
      }
      d = melt(
        d,
        melt(
          bar(x, y, flat, [-0.03, 0.47, 0], [-0.088, 0.53, 0.018], 0.03, 0.021),
          bar(x, y, flat, [-0.088, 0.53, 0.018], [-0.143, 0.602, 0.026], 0.0205, 0.0165),
          0.006,
        ),
        0.02,
      )
      d = melt(
        d,
        Math.max(span(x / 1.45, flat) - 0.036 - 0.004 * Math.cos(y * 40), Math.abs(y - 0.51) - 0.062) * 0.9,
        0.03,
      )
    }
    if (y < 0.56) {
      const sleeve = span(x, flat * 1.22) - mix(0.088, 0.037, clamp(y / 0.46) ** 0.85)
      const fold =
        Math.abs(sleeve) > 0.03
          ? 0
          : 0.008 *
              (Math.abs(Math.sin(y * 37 + 1.6 * Math.sin(x * 22 + which))) - 0.5) *
              Math.exp(-(((y - 0.4) / 0.08) ** 2)) +
            0.009 * (Math.abs(Math.sin(y * 26 - x * 14 + which)) - 0.6) * Math.exp(-(((y - 0.2) / 0.09) ** 2))
      d = melt(d, Math.max((sleeve - fold) * 0.9, y - 0.47, -y), 0.03)
    }
    // Dents where the air has gone out of it, least at the hem that stands on the locker.
    if (Math.abs(d) < 0.025)
      d +=
        0.0042 * cloud(x + which, y, z, 34) * smooth(y, 0.05, 0.2) +
        0.003 * cloud(x, y + which, z, 71) * smooth(y, 0.3, 0.45)
    return Math.min(d, span(span(x, z * 1.22) - 0.089, y - 0.012) - 0.009)
  }
  const rubber = C(0xc98f08),
    dirt = C(0x3a2f1a),
    cuff = C(0x2c3a3c),
    out = C(0)
  return tint(mould(f, [-0.18, -0.012, -0.1], [0.13, 0.79, 0.12], 0.0098), (x, y, z) =>
    out
      .copy(y < 0.055 ? cuff : rubber)
      .lerp(dirt, soiled(x, y, z, smooth(y, 0.2, 0.06) * 0.5 + smooth(y, 0.66, 0.74) * 0.25)),
  )
}

// ---------------------------------------------------------------- Sea Legs
/** A thigh boot for deep water with its top turned down, toe to the right. It stands on the origin. */
function boot(): Geo {
  const H = 0.76,
    f = (x: number, y: number, z: number) => {
      const t = clamp((y - 0.1) / 0.6),
        cuff = 0.013 * smooth(y, 0.522, 0.545),
        lean = 0.018 * Math.sin(y * 5),
        q = x + 0.012 - lean,
        fold =
          0.007 * Math.sin(y * 62 + 2.2 * Math.sin(x * 14) + z * 9) * Math.exp(-(((y - 0.2) / 0.075) ** 2)) +
          0.0035 * Math.sin(y * 34 + x * 16) * smooth(y, 0.25, 0.4)
      let d = (span(q * 0.94, z * 1.06) - mix(0.063, 0.092, t) - cuff + fold) * 0.9
      d = Math.max(d, y - H, 0.07 - y)
      // It is open at the top.
      d = Math.max(d, -Math.max(span(q, z) - mix(0.06, 0.078, t), 0.62 - y))
      const foot = melt(
        bar(x, y, z * 0.95, [-0.028, 0.062, 0], [0.13, 0.058, 0], 0.062, 0.057),
        bar(x, y, z * 0.9, [0.13, 0.055, 0], [0.225, 0.05, 0], 0.057, 0.052),
        0.03,
      )
      d = melt(d, Math.max(foot, 0.016 - y), 0.045)
      // The sole, with a heel.
      const line = span(Math.max(0, Math.abs(x - 0.098) - 0.13), z) - 0.064,
        arch = Math.max(Math.abs(x - 0.05) - 0.02, y - 0.013)
      return Math.min(d, Math.max(line, Math.abs(y - 0.017) - 0.017, -arch))
    }
  // White rubber as in a fish hall, cold enough not to look like skin under a warm lamp, with a cuff in the colour of the tin.
  const rubber = C(0x9db4b8),
    lining = C(0x1f8f8a),
    sole = C(0x22231f),
    mud = C(0x453b27),
    out = C(0)
  return tint(mould(f, [-0.16, -0.012, -0.125], [0.3, 0.785, 0.125], 0.0135), (x, y, z) =>
    y < 0.075 + 0.035 * smooth(x, 0.12, 0.2)
      ? out.copy(sole)
      : out.copy(y > 0.535 ? lining : rubber).lerp(mud, soiled(x, y, z, 0.6 * smooth(y, 0.3, 0.09))),
  )
}

// ---------------------------------------------------------------- the file
/** Its last colour byte is how wrinkled the rubber is. Pips and ribs come with it from a half on, so the boots have none. */
const made: [string, Geo, number][] = [
  ['glove-left', glove(-1), 1],
  ['glove-right', glove(1), 1],
  ['boot', boot(), 0.25],
]
const out = process.argv[2],
  raw = readFileSync(out),
  size = raw.readUInt32LE(0),
  head = JSON.parse(raw.toString('utf8', 4, 4 + size)) as {
    scale: number
    shapes: { name: string; points: number; corners: number }[]
  },
  bodies: Buffer[] = [],
  full = (n: number) => Math.ceil(n / 4) * 4
const pack = (a: ArrayBufferView) =>
  Buffer.concat([Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.alloc(full(a.byteLength) - a.byteLength)])
let at = 4 + size
const kept = head.shapes.filter(s => {
  const long = full(s.points * 6) + full(s.points * 3) + s.points * 4 + full(s.corners * 2),
    mine = made.some(m => m[0] === s.name)
  if (!mine) bodies.push(raw.subarray(at, at + long))
  at += long
  return !mine
})
for (const [name, g, wrinkled] of made) {
  const points = g.p.length / 3,
    c = new THREE.Color(),
    rgba = new Uint8Array(points * 4)
  kept.push({ name, points, corners: g.i.length })
  for (let j = 0; j < points; j++) {
    c.setRGB(g.c![j * 3], g.c![j * 3 + 1], g.c![j * 3 + 2]).convertLinearToSRGB()
    rgba.set(
      [c.r, c.g, c.b, wrinkled].map(x => Math.round(clamp(x) * 255)),
      j * 4,
    )
  }
  bodies.push(
    pack(Int16Array.from(g.p, x => Math.round(x / head.scale))),
    pack(Int8Array.from(g.n, x => Math.round(x * 127))),
    pack(rgba),
    pack(Uint16Array.from(g.i)),
  )
  console.log(name, points, 'points', g.i.length / 3, 'triangles')
}
let json = JSON.stringify({ ...head, shapes: kept })
json += ' '.repeat(full(json.length) - json.length)
const long = Buffer.alloc(4)
long.writeUInt32LE(json.length)
writeFileSync(out, Buffer.concat([long, Buffer.from(json), ...bodies]))
