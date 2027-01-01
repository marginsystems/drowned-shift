// Rime on the freezer door: a crust as thick as a thumb at the edges. It breaks into plates when the seal goes, and most of them fall.
import { clamp, mix, noise, smooth, type Geo } from './build.ts'

const DICE = Float32Array.from({ length: 1024 }, (_, i) => noise(i * 1.37 + 5))
const at = (x: number, y: number) => DICE[(x * 73 + y * 179 + ((x * y) & 63) * 31) & 1023]
/** Smooth noise in the plane, 0..1. */
function wave(x: number, y: number): number {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
}
export function cloud(x: number, y: number, octaves = 4): number {
  let s = 0,
    k = 0.5,
    sum = 0
  for (let o = 0; o < octaves; o++) {
    s += k * wave(x + o * 17.3, y + o * 9.1)
    sum += k
    k *= 0.5
    x *= 2.03
    y *= 2.03
  }
  return s / sum
}

/** How much rime wants to sit at a place, 0 and less for none: x from the opening edge, y from the floor, on a door of w by h. */
function wants(x: number, y: number, w: number, h: number): number {
  const edge = Math.max((0.36 - (h - y)) / 0.36, (0.17 - x) / 0.17, (0.13 - (w - x)) / 0.13, (0.26 - y) / 0.26)
  return edge + (cloud(x * 3.1, y * 3.1) - 0.5) * 1.9
}
/** Draws thin hoarfrost, ragged and grown out of the edges. The opening edge of the door is on the left. */
export function hoar(g: CanvasRenderingContext2D, a: number, b: number, w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = a
  c.height = b
  const q = c.getContext('2d')!,
    img = q.createImageData(a, b)
  for (let j = 0, i = 0; j < b; j++)
    for (let k = 0; k < a; k++, i += 4) {
      const x = (k / a) * w,
        y = (1 - j / b) * h,
        fine = cloud(x * 46, y * 46, 3),
        needle = 1 - Math.abs(cloud(x * 17 + fine, y * 17, 3) * 2 - 1)
      const s = smooth(wants(x, y, w, h) * 0.75 + 0.42 + (needle - 0.75) * 1.1 + (fine - 0.5) * 0.7, 0.25, 1.15)
      img.data[i] = 205 + fine * 45
      img.data[i + 1] = 222 + fine * 32
      img.data[i + 2] = 240
      img.data[i + 3] = 235 * s
    }
  q.putImageData(img, 0, 0)
  g.drawImage(c, 0, 0)
}

/** Seconds until the lowest corner of a plate meets the floor. It starts y above it and tumbles by spin, in radians a second. */
function falling(p: readonly number[], y: number, spin: Plate['spin']): number {
  for (let f = 0; ; f += 1 / 120) {
    // The second row of the rotation that Object3D makes of the same three angles.
    const [a, b, c, d, e, g] = spin.flatMap(v => [Math.cos(v * f), Math.sin(v * f)]),
      rx = a * g + b * e * d,
      ry = a * e - b * g * d,
      rz = -b * c
    let low = 0
    for (let i = 0; i < p.length; i += 3) low = Math.min(low, rx * p[i] + ry * p[i + 1] + rz * p[i + 2])
    if (y + low - 4.9 * f * f <= 0) return f
  }
}
/** One plate of the crust. Its shape is around `at`, which is a place on the door, from its middle and from its foot. */
export interface Plate {
  geo: Geo
  at: readonly [number, number]
  loose: number
  lands: number
  spin: readonly [number, number, number]
}
const CELL = 0.06,
  DEEP = 0.03
/**
 * The crust as plates that fit together without a seam. lead is the side of the opening edge, and free says where nothing
 * can sit because something moves there. A plate with loose = Infinity stays on the door.
 */
export function crust(w: number, h: number, lead: 1 | -1, free: (x: number, y: number) => boolean): Plate[] {
  const nx = Math.round(w / CELL),
    ny = Math.round(h / CELL),
    row = nx + 1,
    deep = new Float32Array(row * (ny + 1)),
    X = new Float32Array(deep.length),
    Y = new Float32Array(deep.length)
  const thick = (x: number, y: number) =>
    free(x, y)
      ? 0
      : DEEP * smooth(wants(w / 2 - lead * x, y, w, h), 0.35, 1.1) * (0.55 + 0.45 * cloud(x * 14 + 40, y * 14))
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const n = j * row + i,
        inside = i > 0 && j > 0 && i < nx && j < ny ? 0.55 : 0
      X[n] = (i / nx - 0.5) * w + (noise(n * 3.1) - 0.5) * CELL * inside
      Y[n] = (j / ny) * h + (noise(n * 5.7) - 0.5) * CELL * inside
      const d = thick(X[n], Y[n])
      deep[n] = d < 0.0012 ? 0 : d
    }
  // Where it will break: around seeds, along lines that wander.
  const seeds: [number, number][] = [],
    G = 0.27
  for (let j = 0; j * G < h; j++)
    for (let i = 0; i * G < w; i++) {
      const x = (i + 0.15 + noise(i * 7.1 + j * 3.3) * 0.7) * G - w / 2,
        y = (j + 0.15 + noise(i * 2.9 + j * 11.7) * 0.7) * G
      seeds.push([x, y])
    }
  const parts: number[][] = seeds.map(() => [])
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const n = j * row + i
      for (const t of (i + j) % 2
        ? [
            [n, n + 1, n + row],
            [n + 1, n + row + 1, n + row],
          ]
        : [
            [n, n + 1, n + row + 1],
            [n, n + row + 1, n + row],
          ]) {
        if (deep[t[0]] + deep[t[1]] + deep[t[2]] < 0.004) continue
        const x = (X[t[0]] + X[t[1]] + X[t[2]]) / 3,
          y = (Y[t[0]] + Y[t[1]] + Y[t[2]]) / 3,
          a = x + (cloud(x * 7, y * 7) - 0.5) * 0.16,
          b = y + (cloud(x * 7 + 50, y * 7) - 0.5) * 0.16
        let best = 0,
          near = Infinity
        for (let s = 0; s < seeds.length; s++) {
          const d = Math.hypot(seeds[s][0] - a, seeds[s][1] - b)
          if (d < near) {
            near = d
            best = s
          }
        }
        parts[best].push(...t)
      }
    }
  const out: Plate[] = []
  parts.forEach((tris, s) => {
    if (!tris.length) return
    let cx = 0,
      cy = 0,
      foot = h
    for (const n of tris) {
      cx += X[n]
      cy += Y[n]
      foot = Math.min(foot, Y[n])
    }
    cx /= tris.length
    cy /= tris.length
    // The one that hangs on at the back or low down stays, and so does a crumb.
    const from = w / 2 - lead * cx,
      stays = tris.length < 24 || (cy < h - 0.4 && noise(s * 4.3) > (from > w * 0.6 ? 0.45 : 0.8)) || foot < 0.1
    const g: Geo = { p: [], n: [], uv: [], i: [], c: [] },
      known = new Map<number, number>(),
      rim = new Map<string, [number, number]>()
    const put = (n: number, z: number, nor: readonly [number, number, number], tone: number) => {
      g.p.push(X[n] - cx, Y[n] - cy, z)
      g.n.push(...nor)
      g.uv.push(X[n], Y[n])
      g.c!.push(mix(0.42, 0.9, tone), mix(0.55, 0.95, tone), mix(0.64, 1, tone))
      return g.p.length / 3 - 1
    }
    const top = (n: number) => {
      let k = known.get(n)
      if (k !== undefined) return k
      const e = 0.012,
        x = X[n],
        y = Y[n],
        a = (thick(x + e, y) - thick(x - e, y)) / (2 * e),
        b = (thick(x, y + e) - thick(x, y - e)) / (2 * e),
        l = Math.hypot(a, b, 1)
      k = put(n, deep[n], [-a / l, -b / l, 1 / l], clamp((deep[n] / DEEP) * 1.25))
      known.set(n, k)
      return k
    }
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]]
      g.i.push(top(a), top(b), top(c))
      for (const [q, r] of [
        [a, b],
        [b, c],
        [c, a],
      ])
        if (rim.has(`${r} ${q}`)) rim.delete(`${r} ${q}`)
        else rim.set(`${q} ${r}`, [q, r])
    }
    // The broken edge all round, and the side that was on the door.
    for (const [q, r] of rim.values())
      if (deep[q] + deep[r] > 0.002) {
        const dx = X[r] - X[q],
          dy = Y[r] - Y[q],
          l = Math.hypot(dx, dy),
          o = [dy / l, -dx / l, 0] as const,
          a = put(q, 0, o, 0.1),
          b = put(r, 0, o, 0.1),
          c = put(r, deep[r], o, 0.6),
          d = put(q, deep[q], o, 0.6)
        g.i.push(a, b, c, a, c, d)
      }
    if (!stays) {
      const back = new Map<number, number>(),
        low = (n: number) => {
          let k = back.get(n)
          if (k === undefined) back.set(n, (k = put(n, 0, [0, 0, -1], 0.2)))
          return k
        }
      for (let i = 0; i < tris.length; i += 3) g.i.push(low(tris[i]), low(tris[i + 2]), low(tris[i + 1]))
    }
    const loose = stays ? Infinity : 0.3 + from * 0.3 + noise(s * 9.7) * 0.4
    const spin: Plate['spin'] = [0.8 + noise(s * 3.7) * 1.8, (noise(s * 6.1) - 0.5) * 1.4, (noise(s * 8.3) - 0.5) * 2.4]
    out.push({ geo: g, at: [cx, cy], loose, lands: loose + falling(g.p, cy, spin), spin })
  })
  return out
}
