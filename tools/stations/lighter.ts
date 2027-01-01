import { readFileSync, writeFileSync } from 'node:fs'
import { isRecord } from '../../src/stations/packed.ts'

interface Slack {
  far: number
  bend: number
  tint: number
}

interface Surface {
  p: number[]
  n: number[]
  c: number[]
  k: number[]
  i: Uint16Array
}
type Ints = Int16Array | Int8Array | Uint8Array | Uint16Array
interface Shape {
  name: string
  points: number
  corners: number
  scale?: number
  light?: number
  runs?: { points: number }[]
}

interface Head {
  scale: number
  parts?: Shape[]
  shapes?: Shape[]
}

const isMaybeNumber = (x: unknown): x is number | undefined => x === undefined || typeof x === 'number',
  isRun = (x: unknown): x is { points: number } => isRecord(x) && typeof x.points === 'number',
  isShape = (x: unknown): x is Shape =>
    isRecord(x) &&
    typeof x.name === 'string' &&
    typeof x.points === 'number' &&
    typeof x.corners === 'number' &&
    isMaybeNumber(x.scale) &&
    isMaybeNumber(x.light) &&
    (x.runs === undefined || (Array.isArray(x.runs) && x.runs.every(isRun)))

function headOf(x: unknown): Head {
  const isHead = (h: unknown): h is Head => {
    if (!isRecord(h) || typeof h.scale !== 'number') return false
    const all = h.parts ?? h.shapes
    return Array.isArray(all) && all.every(isShape)
  }
  if (!isHead(x)) throw new Error('this is no file of shapes or solids')
  return x
}

const HIGH = { far: 0.0025, bend: 1, tint: 0.5 }

const own = { far: 0.0008, bend: 0.5, tint: 0.15 },
  bare = { far: 0.003, bend: 1, tint: 0.5 },
  link = { far: 0.0025, bend: 1.2, tint: 0.7 },
  up = { far: 0.0035, bend: 1.1, tint: 0.6 }
const SLACK: Record<string, Slack> = {
  grip: own,
  palm: own,
  hold: own,
  hug: own,
  pinch: own,
  claw: bare,
  reach: bare,
  forearm: { far: 0.007, bend: 1.3, tint: 0.8 },
  'glove-left': { far: 0.002, bend: 0.9, tint: 0.45 },
  'glove-right': { far: 0.002, bend: 0.9, tint: 0.45 },
  boot: { far: 0.002, bend: 0.8, tint: 0.4 },
  drowned: { far: 0.0045, bend: 1.1, tint: 0.6 },
  'link-inner': link,
  'link-outer': { far: 0.0025, bend: 1, tint: 0.7 },
  box: { far: 0.002, bend: 0.9, tint: 0.45 },
  contactor: { far: 0.0015, bend: 0.7, tint: 0.3 },
  bar: { far: 0.002, bend: 0.8, tint: 0.5 },

  gearbox: up,
  motor: up,
  cheek: up,
  drum: up,
  bracket: up,
  'brake-drum': up,
  'brake-arm': up,
  'brake-coil': up,
  'sprocket-big': up,
  'sprocket-small': up,
}

const ROUNDS = [0.03, 0.15, 0.5, 1, 1],
  MANY = 28

function simpler(g: Surface, s: Slack) {
  const { p, n, c, k } = g,
    points = p.length / 3,
    tri = Int32Array.from(g.i),
    count = tri.length / 3

  const spot = new Int32Array(points),
    first = new Map<string, number>()
  for (let v = 0; v < points; v++) {
    const key = `${Math.round(p[v * 3] * 2e5)},${Math.round(p[v * 3 + 1] * 2e5)},${Math.round(p[v * 3 + 2] * 2e5)}`,
      f = first.get(key)
    if (f === undefined) {
      first.set(key, v)
      spot[v] = v
    } else spot[v] = f
  }
  const round = Array.from({ length: points }, (): number[] => []),
    gone = new Uint8Array(count),
    off = new Float32Array(points)
  for (let t = 0; t < count; t++) {
    const a = spot[tri[t * 3]],
      b = spot[tri[t * 3 + 1]],
      d = spot[tri[t * 3 + 2]]
    if (a === b || b === d || a === d) {
      gone[t] = 1
      continue
    }
    round[a].push(t)
    round[b].push(t)
    round[d].push(t)
  }
  const from: number[] = [],
    to: number[] = [],
    next: number[] = [],
    near = { d: 0, u: 0, v: 0 }

  function nearest(q: number, a: number, b: number, d: number) {
    const ax = p[a * 3],
      ay = p[a * 3 + 1],
      az = p[a * 3 + 2],
      ex = p[b * 3] - ax,
      ey = p[b * 3 + 1] - ay,
      ez = p[b * 3 + 2] - az,
      fx = p[d * 3] - ax,
      fy = p[d * 3 + 1] - ay,
      fz = p[d * 3 + 2] - az
    const x = p[q * 3] - ax,
      y = p[q * 3 + 1] - ay,
      z = p[q * 3 + 2] - az,
      ee = ex * ex + ey * ey + ez * ez,
      ef = ex * fx + ey * fy + ez * fz,
      ff = fx * fx + fy * fy + fz * fz,
      xe = x * ex + y * ey + z * ez,
      xf = x * fx + y * fy + z * fz,
      det = ee * ff - ef * ef
    let u = det > 1e-18 ? (xe * ff - xf * ef) / det : -1,
      v = det > 1e-18 ? (xf * ee - xe * ef) / det : -1
    if (u < 0 || v < 0 || u + v > 1) {
      let best = Infinity
      const on = (s: number, t: number) => {
        const i = x - ex * s - fx * t,
          j = y - ey * s - fy * t,
          l = z - ez * s - fz * t,
          r = i * i + j * j + l * l
        if (r < best) {
          best = r
          u = s
          v = t
        }
      }
      on(Math.min(1, Math.max(0, xe / (ee || 1))), 0)
      on(0, Math.min(1, Math.max(0, xf / (ff || 1))))
      const hh = ee - 2 * ef + ff,
        h = Math.min(1, Math.max(0, (xf - xe + ee - ef) / (hh || 1)))
      on(1 - h, h)
      near.d = Math.sqrt(best)
    } else near.d = Math.hypot(x - ex * u - fx * v, y - ey * u - fy * v, z - ez * u - fz * v)
    near.u = u
    near.v = v
  }

  function cost(u: number, v: number, limit: number) {
    from.length = to.length = 0
    let left = 0
    for (const t of round[u]) {
      let mine = -1,
        other = -1
      for (let j = 0; j < 3; j++) {
        const q = tri[t * 3 + j]
        if (spot[q] === u) mine = q
        else if (spot[q] === v) other = q
      }
      if (other < 0) {
        left++
        continue
      }
      const at = from.indexOf(mine)
      if (at < 0) {
        from.push(mine)
        to.push(other)
      } else if (to[at] !== other) return 2
    }
    if (left + round[v].length > MANY) return 2
    let worst = off[u]
    for (let w = 0; w < round[u].length; w++) {
      const t = round[u][w]
      let mine = -1
      for (let j = 0; j < 3; j++) if (spot[tri[t * 3 + j]] === u) mine = tri[t * 3 + j]
      if (!from.includes(mine)) return 2
    }
    for (let w = 0; w < from.length; w++) {
      const q = from[w],
        r = to[w]
      if (k[q] !== k[r]) return 2
      let d = Infinity,
        bend = 0,
        tint = 0
      for (const t of round[u]) {
        const i = tri[t * 3],
          j = tri[t * 3 + 1],
          l = tri[t * 3 + 2]
        if ((i !== q && j !== q && l !== q) || spot[i] === v || spot[j] === v || spot[l] === v) continue
        const a = i === q ? r : i,
          b = j === q ? r : j,
          e = l === q ? r : l

        const x1 = p[b * 3] - p[a * 3],
          y1 = p[b * 3 + 1] - p[a * 3 + 1],
          z1 = p[b * 3 + 2] - p[a * 3 + 2],
          x2 = p[e * 3] - p[a * 3],
          y2 = p[e * 3 + 1] - p[a * 3 + 1],
          z2 = p[e * 3 + 2] - p[a * 3 + 2]
        const nx = y1 * z2 - z1 * y2,
          ny = z1 * x2 - x1 * z2,
          nz = x1 * y2 - y1 * x2,
          size = Math.hypot(nx, ny, nz)
        if (size < 1e-10) return 2
        const X1 = p[j * 3] - p[i * 3],
          Y1 = p[j * 3 + 1] - p[i * 3 + 1],
          Z1 = p[j * 3 + 2] - p[i * 3 + 2],
          X2 = p[l * 3] - p[i * 3],
          Y2 = p[l * 3 + 1] - p[i * 3 + 1],
          Z2 = p[l * 3 + 2] - p[i * 3 + 2]
        const ox = Y1 * Z2 - Z1 * Y2,
          oy = Z1 * X2 - X1 * Z2,
          oz = X1 * Y2 - Y1 * X2
        if (nx * ox + ny * oy + nz * oz < 0.5 * size * Math.hypot(ox, oy, oz)) return 2

        if (
          nx * (n[a * 3] + n[b * 3] + n[e * 3]) +
            ny * (n[a * 3 + 1] + n[b * 3 + 1] + n[e * 3 + 1]) +
            nz * (n[a * 3 + 2] + n[b * 3 + 2] + n[e * 3 + 2]) <
          0.4 * size
        )
          return 2
        nearest(q, a, b, e)
        if (near.d > d + 1e-7) continue
        const f = near.u,
          h = near.v,
          o = 1 - f - h
        let m = 0
        const mx = n[a * 3] * o + n[b * 3] * f + n[e * 3] * h,
          my = n[a * 3 + 1] * o + n[b * 3 + 1] * f + n[e * 3 + 1] * h,
          mz = n[a * 3 + 2] * o + n[b * 3 + 2] * f + n[e * 3 + 2] * h,
          ml = Math.hypot(mx, my, mz) || 1
        const bends = Math.hypot(mx / ml - n[q * 3], my / ml - n[q * 3 + 1], mz / ml - n[q * 3 + 2])
        if (near.d > d - 1e-7 && bends > bend) continue
        d = near.d
        bend = bends
        for (let y = 0; y < 4; y++)
          m = Math.max(m, Math.abs(c[a * 4 + y] * o + c[b * 4 + y] * f + c[e * 4 + y] * h - c[q * 4 + y]))
        tint = m
      }

      if (d === Infinity) d = Math.hypot(p[q * 3] - p[r * 3], p[q * 3 + 1] - p[r * 3 + 1], p[q * 3 + 2] - p[r * 3 + 2])
      worst = Math.max(worst, off[u] + Math.max(d / s.far, bend / s.bend, tint / s.tint))
      if (worst > limit) return 2
    }
    return worst
  }
  for (const limit of ROUNDS)
    for (let u = 0; u < points; u++) {
      if (spot[u] !== u || !round[u].length) continue
      let best = 2,
        into = -1
      next.length = 0
      for (const t of round[u])
        for (let j = 0; j < 3; j++) {
          const v = spot[tri[t * 3 + j]]
          if (v !== u && !next.includes(v)) next.push(v)
        }
      for (const v of next) {
        const x = cost(u, v, Math.min(limit, best))
        if (x < best) {
          best = x
          into = v
          if (x < 0.01) break
        }
      }
      if (best > limit) continue
      cost(u, into, limit)
      for (const t of round[u]) {
        const i = t * 3
        if (spot[tri[i]] === into || spot[tri[i + 1]] === into || spot[tri[i + 2]] === into) {
          gone[t] = 1
          for (let j = 0; j < 3; j++) {
            const v = spot[tri[i + j]]
            if (v !== u) round[v] = round[v].filter(x => x !== t)
          }
          continue
        }
        for (let j = 0; j < 3; j++) if (spot[tri[i + j]] === u) tri[i + j] = to[from.indexOf(tri[i + j])]
        round[into].push(t)
      }
      round[u] = []
      off[into] = Math.max(off[into], best)
    }
  const left: number[] = []
  for (let t = 0; t < count; t++) if (!gone[t]) left.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2])
  return left
}

for (const file of process.argv.slice(2).filter(a => !a.startsWith('--'))) {
  const raw = readFileSync(file),
    size = raw.readUInt32LE(0),
    head = headOf(JSON.parse(raw.toString('utf8', 4, 4 + size))),
    shapes = head.parts ?? head.shapes!,
    colours = head.parts ? 1 : 4,
    body: Buffer[] = []
  let at = 4 + size,
    before = 0,
    after = 0
  const take = <T extends Ints>(
    Kind: { new (from: ArrayBuffer): T; readonly BYTES_PER_ELEMENT: number },
    n: number,
  ) => {
    const long = n * Kind.BYTES_PER_ELEMENT
    if (!(long >= 0 && at + long <= raw.length)) throw new Error(`${file} ends before its shapes do`)
    const a = new Kind(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + long))
    at += Math.ceil(a.byteLength / 4) * 4
    return a
  }
  for (const s of shapes) {
    const pos = take(Int16Array, s.points * 3),
      nor = take(Int8Array, s.points * 3),
      col = take(Uint8Array, s.points * colours),
      i = take(Uint16Array, s.corners),
      kind: number[] = []

    if (s.runs)
      s.runs.forEach((r, j) => {
        for (let n = 0; n < r.points; n++) kind.push(j)
      })
    else for (let n = 0; n < s.points; n++) kind.push(0)
    const slack = SLACK[s.name] ?? HIGH,
      scale = s.scale ?? head.scale,
      c: number[] = []
    for (let v = 0; v < s.points; v++)
      for (let j = 0; j < 4; j++) c.push(colours === 4 ? col[v * 4 + j] / 255 : col[v] / 255)
    const left = s.light
        ? [...i]
        : simpler({ p: Array.from(pos, x => x * scale), n: Array.from(nor, x => x / 127), c, k: kind, i }, slack),
      used = [...new Set(left)].sort((a, b) => a - b),
      now = new Map<number, number>(used.map((v, j) => [v, j]))
    console.log(`${s.name.padEnd(18)}${String(s.corners / 3).padStart(6)} -> ${left.length / 3}`)
    before += s.corners / 3
    after += left.length / 3
    const pick = (a: Ints, n: number) => {
      const out = new (a.constructor as new (n: number) => Ints)(used.length * n)
      used.forEach((v, j) => {
        for (let x = 0; x < n; x++) out[j * n + x] = a[v * n + x]
      })
      return out
    }
    if (s.runs) {
      s.runs.forEach((r, j) => {
        r.points = used.filter(v => kind[v] === j).length
      })
      s.runs = s.runs.filter(r => r.points)
    }
    s.points = used.length
    s.corners = left.length
    s.light = 1
    for (const a of [pick(pos, 3), pick(nor, 3), pick(col, colours), Uint16Array.from(left, v => now.get(v)!)])
      body.push(Buffer.from(a.buffer), Buffer.alloc((4 - (a.byteLength % 4)) % 4))
  }
  let json = JSON.stringify(head)
  json += ' '.repeat((4 - (Buffer.byteLength(json) % 4)) % 4)
  const length = Buffer.alloc(4)
  length.writeUInt32LE(Buffer.byteLength(json))
  const out = Buffer.concat([length, Buffer.from(json), ...body])
  console.log(`${file}: ${before} -> ${after} triangles, ${raw.length} -> ${out.length} bytes`)
  if (!process.argv.includes('--try')) writeFileSync(file, out)
}
