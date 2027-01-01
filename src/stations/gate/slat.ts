import * as THREE from 'three'
import { clamp, Kit, mix, noise, smooth, type Geo } from '../build.ts'
import { GATE } from '../machine.ts'
import type { Look, Rect } from '../materials.ts'

const { slat: SLAT, bar: BAR } = GATE

const MOSS = 0x4f6f63

interface Point {
  y: number
  z: number
  ny: number
  nz: number
  s: number
  shade: number
}

interface Column {
  k: number
  x: number
}

const CUTS = (fine: boolean) => (fine ? ([3, 1, 4] as const) : ([3, 1, 3] as const))

function section(fine: boolean): Point[] {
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

const runs = (i: number, k: number, y: number) =>
  smooth(noise(k * 3.7 + 1) + 0.25 * noise(i * 0.7 + k), 0.7, 1.15) * smooth(y, 2.4, 0.6)
const PLACES = 12,
  widthOf = (i: number) => SLAT.w / 2 - 0.004 * noise(i * 5.1)

function columns(i: number): Column[] {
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

const WORDS = { from: 22, to: 28, w: 2.1 }

function sprayed(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#a89c78'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${Math.round(h * 0.98)}px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif`
  g.fillText('KEEP CLEAR', w / 2, h * 0.54, w * 0.98)
  g.globalCompositeOperation = 'destination-out'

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

const ROW = [1, 4, 5, 7, 8, 10, 11, 12]

export function slat(i: number, fine: boolean, far = false): Geo {
  const all = section(fine || far),
    ring = far ? ROW.map(j => all[j]) : all,
    N = ring.length,
    at = columns(i),
    g: Geo = { p: [], n: [], uv: [], i: [], c: [] },
    c = new THREE.Color(),
    base = new THREE.Color(NEWER[i] ?? MOSS),
    rust = new THREE.Color(0x7a3c1c),
    low = BAR.h + i * SLAT.pitch,
    half = widthOf(i)

  at.splice(1, 0, { k: 0.4, x: -1.33 })
  at.splice(-1, 0, { k: PLACES - 0.4, x: 1.33 })
  for (const [k, { k: place, x }] of at.entries()) {
    for (const q of ring) {
      const y = low + q.y,
        deep = dent(x, y)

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

export function hangSlats(look: Look, group: THREE.Group): THREE.Object3D[] {
  const { fine } = look,
    words = look.sheet.picture('gate:words', 640, 160, sprayed)
  return Array.from({ length: SLAT.count }, (_, i) => {
    const k = new Kit(),
      rust = NEWER[i] ? 0.07 : 0.16
    k.add('paint', slat(i, fine), { rust }).far = new Kit().add('paint', slat(i, fine, true), { rust })
    if (i >= WORDS.from && i <= WORDS.to) for (const side of [1, -1]) k.add('decal', letters(i, side, fine, words))
    const m = k.mesh(look, 'gate-slat')
    group.add(m)
    return m
  })
}
