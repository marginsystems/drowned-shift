// The light guns for the boards and the crane: node tools/weapons/boards.ts [--budget 3900]. Run it again when a gun in public/weapons/ has changed.
// Each finished gun becomes one mesh of at most 4,000 triangles, in its own axes and metres, with its own UVs: src/weapons/models.ts gives it the maps of the
// whole gun. Its points are points of the whole gun, and what slips on the maps counts when they are chosen. Not in it: what the game takes off a gun that hangs, and what nobody sees
// from outside, the inside of a barrel or a magazine in its well.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptDecoder as D, MeshoptEncoder as M } from 'meshoptimizer'
import { Matrix4, Quaternion, Vector3 } from 'three'
await Promise.all([D.ready, M.ready])

type Row = readonly number[]
type V3 = [number, number, number]
/** As much of a gun file as is read here. */
interface Glb {
  accessors: { bufferView: number; componentType: number; count: number; normalized?: boolean }[]
  bufferViews: {
    extensions: {
      EXT_meshopt_compression: {
        byteOffset: number
        byteLength: number
        byteStride: number
        count: number
        mode: string
        filter?: string
      }
    }
  }[]
  meshes: { primitives: { attributes: { POSITION: number; NORMAL: number; TEXCOORD_0: number }; indices: number }[] }[]
  nodes: {
    name: string
    mesh?: number
    children?: number[]
    translation?: V3
    rotation?: [number, number, number, number]
    scale?: V3
  }[]
}
interface Numbers {
  new (from: ArrayBuffer): Float32Array | Int8Array | Uint16Array | Uint32Array
  readonly BYTES_PER_ELEMENT: number
}
type Gun = ReturnType<typeof read>
type Cloud = ReturnType<typeof points>
/** One end of an edge, the end that it goes to, and how old the offer is. */
type Offer = [v: number, u: number, age: number]

const IDS = ['sidearm', 'smg', 'lever', 'harpoon', 'flare', 'pump', 'carbine', 'lmg', 'machete', 'saw', 'cleaver'],
  MOST = 4000
const at = process.argv.indexOf('--budget'),
  BUDGET = at > 0 ? Number(process.argv[at + 1]) : 3900
/** The round that a hand brings, see add() in src/weapons/index.ts. In the flare gun it lies in the barrel and stays. The one link of the saw that all others are copies of lies where the first palm is, see chain.ts. */
const OFF = (id: string): string[] => (id === 'flare' ? [] : id === 'saw' ? ['tie', 'cut'] : ['shell'])

/** A gun as triangles, three points each: place, normal and UV of every point, in the space of `gun`. */
function read(id: string) {
  const file = readFileSync(`public/weapons/${id}.glb`),
    long = file.readUInt32LE(12),
    json = JSON.parse(file.subarray(20, 20 + long).toString()) as Glb,
    bin = file.subarray(28 + long)
  const open = (i: number) => {
    const a = json.accessors[i],
      v = json.bufferViews[a.bufferView],
      e = v.extensions.EXT_meshopt_compression,
      out = new Uint8Array(e.count * e.byteStride)
    D.decodeGltfBuffer(
      out,
      e.count,
      e.byteStride,
      bin.subarray(e.byteOffset, e.byteOffset + e.byteLength),
      e.mode,
      e.filter,
    )
    const [Kind, unit] = (
        {
          5126: [Float32Array, 1],
          5120: [Int8Array, 127],
          5123: [Uint16Array, 65535],
          5125: [Uint32Array, 1],
        } as Record<number, [Numbers, number]>
      )[a.componentType],
      all = new Kind(out.buffer),
      step = e.byteStride / Kind.BYTES_PER_ELEMENT
    return { count: a.count, get: (n: number, k: number) => all[n * step + k] / (a.normalized ? unit : 1) }
  }
  const p: number[] = [],
    n: number[] = [],
    uv: number[] = [],
    v = new Vector3()
  const walk = (i: number, up: Matrix4) => {
    const node = json.nodes[i]
    if (OFF(id).includes(node.name)) return
    const m = up
      .clone()
      .multiply(
        new Matrix4().compose(
          new Vector3(...(node.translation ?? ([0, 0, 0] as const))),
          new Quaternion(...(node.rotation ?? ([0, 0, 0, 1] as const))),
          new Vector3(...(node.scale ?? ([1, 1, 1] as const))),
        ),
      )
    if (node.mesh !== undefined)
      for (const { attributes: a, indices } of json.meshes[node.mesh].primitives) {
        const P = open(a.POSITION),
          N = open(a.NORMAL),
          T = open(a.TEXCOORD_0),
          I = open(indices)
        for (let k = 0; k < I.count; k++) {
          const j = I.get(k, 0)
          v.set(P.get(j, 0), P.get(j, 1), P.get(j, 2)).applyMatrix4(m)
          p.push(v.x, v.y, v.z)
          v.set(N.get(j, 0), N.get(j, 1), N.get(j, 2)).transformDirection(m)
          n.push(v.x, v.y, v.z)
          uv.push(T.get(j, 0), T.get(j, 1))
        }
      }
    for (const c of node.children ?? []) walk(c, m)
  }
  const root = json.nodes.findIndex(o => o.name === 'gun')
  for (const c of json.nodes[root].children!) walk(c, new Matrix4())
  return { p, n, uv, count: p.length / 9 }
}

/** Which triangles somebody sees from outside: the gun is drawn from many sides, and each picture says who is in front. */
function seen(g: Gun, sides = 72, px = 900) {
  const out = new Uint8Array(g.count),
    P = Float64Array.from(g.p),
    points = P.length / 3,
    X = new Float64Array(points),
    Y = new Float64Array(points),
    Z = new Float64Array(points),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < P.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], P[i])
    hi[i % 3] = Math.max(hi[i % 3], P[i])
  }
  const wide = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.01,
    deep = new Float64Array(px * px),
    who = new Int32Array(px * px),
    a = new Vector3(),
    b = new Vector3(),
    look = new Vector3()
  for (let s = 0; s < sides; s++) {
    // Evenly over a sphere.
    const h = 1 - (2 * (s + 0.5)) / sides,
      r = Math.sqrt(1 - h * h),
      w = s * 2.399963
    look.set(r * Math.cos(w), h, r * Math.sin(w))
    a.set(0, 1, 0).cross(look).normalize()
    b.copy(look).cross(a)
    deep.fill(-1e9)
    who.fill(-1)
    for (let i = 0; i < points; i++) {
      const x = P[i * 3] - (lo[0] + hi[0]) / 2,
        y = P[i * 3 + 1] - (lo[1] + hi[1]) / 2,
        z = P[i * 3 + 2] - (lo[2] + hi[2]) / 2
      X[i] = ((x * a.x + y * a.y + z * a.z) / wide + 0.5) * px
      Y[i] = ((x * b.x + y * b.y + z * b.z) / wide + 0.5) * px
      Z[i] = x * look.x + y * look.y + z * look.z
    }
    for (let t = 0; t < g.count; t++) {
      const i = t * 3,
        j = i + 1,
        k = i + 2,
        area = (X[j] - X[i]) * (Y[k] - Y[i]) - (X[k] - X[i]) * (Y[j] - Y[i])
      if (Math.abs(area) < 1e-9) continue
      const x0 = Math.ceil(Math.min(X[i], X[j], X[k])),
        x1 = Math.floor(Math.max(X[i], X[j], X[k])),
        y0 = Math.ceil(Math.min(Y[i], Y[j], Y[k])),
        y1 = Math.floor(Math.max(Y[i], Y[j], Y[k]))
      for (let v = y0; v <= y1; v++)
        for (let u = x0; u <= x1; u++) {
          const e = ((X[j] - u) * (Y[k] - v) - (X[k] - u) * (Y[j] - v)) / area,
            f = ((X[k] - u) * (Y[i] - v) - (X[i] - u) * (Y[k] - v)) / area
          if (e < 0 || f < 0 || e + f > 1) continue
          const z = e * Z[i] + f * Z[j] + (1 - e - f) * Z[k],
            q = v * px + u
          if (z > deep[q]) {
            deep[q] = z
            who[q] = area > 0 ? t : -1
          }
        }
    }
    for (let q = 0; q < who.length; q++) if (who[q] >= 0) out[who[q]] = 1
  }
  // And what lies next to it: a bevel can be narrower than a pixel, and must not leave a slit.
  const near = new Set<string>(),
    key = (i: number) =>
      `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`
  for (let i = 0; i < points; i++) if (out[Math.floor(i / 3)]) near.add(key(i))
  for (let t = 0; t < g.count; t++) if (!out[t] && [0, 1, 2].every(k => near.has(key(t * 3 + k)))) out[t] = 1
  return out
}

/** A heap: the cheapest first. */
class Heap {
  cost: number[] = []
  what: Offer[] = []
  push(c: number, w: Offer) {
    const { cost, what } = this
    let i = cost.length
    cost.push(c)
    what.push(w)
    while (i) {
      const up = (i - 1) >> 1
      if (cost[up] <= c) break
      cost[i] = cost[up]
      what[i] = what[up]
      i = up
    }
    cost[i] = c
    what[i] = w
  }
  pop() {
    const { cost, what } = this,
      top: [number, Offer] = [cost[0], what[0]],
      c = cost.pop()!,
      w = what.pop()!,
      n = cost.length
    if (!n) return top
    let i = 0
    for (;;) {
      let k = 2 * i + 1
      if (k >= n) break
      if (k + 1 < n && cost[k + 1] < cost[k]) k++
      if (cost[k] >= c) break
      cost[i] = cost[k]
      what[i] = what[k]
      i = k
    }
    cost[i] = c
    what[i] = w
    return top
  }
}
/** Square metres. By surface alone a front sight costs next to nothing and would go first. So how far something moves counts as well, as if that much of the gun moved. */
const SMALL = 5e-4
/** Metres. A part that lies closer above another one than this keeps its shape as much better: half a millimetre is nothing on a butt, but an emblem sinks into it. */
const CLEAR = 0.004,
  LEAST = 0.001
/** Draws one end of an edge after the other to the other end, always where the shape changes least (Garland and Heckbert), until `budget` triangles are left.
 *  An edge may be a seam of the maps: these guns are made of many small parts, and nearly every edge of them is one. So the UVs belong to the triangles. One that
 *  gets a corner in its own piece of the map takes the UV from there, and one at a seam goes on as it was, a little over the rim of its piece, which costs. */
function lighten(g: Gun, keep: Uint8Array, budget: number) {
  const ids = new Map<string, number>(),
    P: number[] = [],
    T: number[] = [],
    U: number[] = [],
    of: Set<number>[] = [],
    from: number[] = []
  for (let t = 0; t < g.count; t++)
    if (keep[t]) {
      const c = [0, 1, 2].map(k => {
        const i = t * 3 + k,
          q = [0, 1, 2].map(k => Math.round(g.p[i * 3 + k] * 1e5)),
          key = q.join()
        let j = ids.get(key)
        if (j === undefined) {
          ids.set(key, (j = of.length))
          P.push(...q.map(c => c / 1e5))
          of.push(new Set())
        }
        return j
      })
      if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue
      for (const j of c) of[j].add(T.length / 3)
      T.push(...c)
      from.push(t)
      for (let k = 0; k < 6; k++) U.push(g.uv[t * 6 + k])
    }
  const many = T.length / 3,
    count = of.length,
    corner = (t: number, v: number) => (T[t * 3] === v ? 0 : T[t * 3 + 1] === v ? 1 : 2)
  // The pieces of the map: triangles that share an edge there.
  const up = Int32Array.from({ length: many }, (_, i) => i),
    head = (i: number) => {
      while (up[i] !== i) i = up[i] = up[up[i]]
      return i
    },
    sides = new Map<string, number>(),
    rims = new Map<string, number>()
  for (let t = 0; t < many; t++)
    for (let k = 0; k < 3; k++) {
      const m = (k + 1) % 3,
        a = T[t * 3 + k],
        b = T[t * 3 + m],
        end = (k: number, v: number) =>
          `${v}:${Math.round(U[t * 6 + k * 2] * 16384)},${Math.round(U[t * 6 + k * 2 + 1] * 16384)}`,
        key = [end(k, a), end(m, b)].sort().join('|'),
        o = sides.get(key)
      if (o === undefined) sides.set(key, t)
      else up[head(t)] = head(o)
      const rim = a < b ? `${a},${b}` : `${b},${a}`
      rims.set(rim, rims.has(rim) ? -1 : t)
    }
  const piece = Int32Array.from({ length: many }, (_, i) => head(i)),
    Q = new Float64Array(count * 10),
    W = new Float64Array(count),
    at = (v: number): V3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]
  const plane = (v: number, n: Row, d: number, w: number) => {
    const i = v * 10,
      [a, b, c] = n
    W[v] += w
    Q[i] += w * a * a
    Q[i + 1] += w * a * b
    Q[i + 2] += w * a * c
    Q[i + 3] += w * a * d
    Q[i + 4] += w * b * b
    Q[i + 5] += w * b * c
    Q[i + 6] += w * b * d
    Q[i + 7] += w * c * c
    Q[i + 8] += w * c * d
    Q[i + 9] += w * d * d
  }
  const off = (v: number, x: number, y: number, z: number) => {
    const i = v * 10
    return (
      Q[i] * x * x +
      2 * Q[i + 1] * x * y +
      2 * Q[i + 2] * x * z +
      2 * Q[i + 3] * x +
      Q[i + 4] * y * y +
      2 * Q[i + 5] * y * z +
      2 * Q[i + 6] * y +
      Q[i + 7] * z * z +
      2 * Q[i + 8] * z +
      Q[i + 9]
    )
  }
  for (let t = 0; t < many; t++) {
    const [a, b, c] = [0, 1, 2].map(k => at(T[t * 3 + k])),
      n = cross(sub(b, a), sub(c, a)),
      l = Math.hypot(...n)
    if (l < 1e-14) continue
    for (let k = 0; k < 3; k++) n[k] /= l
    for (let k = 0; k < 3; k++) plane(T[t * 3 + k], n, -dot(n, a), l / 6)
    // An open rim, where what nobody sees has been taken away, stays where it is.
    for (let k = 0; k < 3; k++) {
      const v = T[t * 3 + k],
        w = T[t * 3 + ((k + 1) % 3)]
      if (rims.get(v < w ? `${v},${w}` : `${w},${v}`) !== t) continue
      const e = sub(at(w), at(v)),
        s = Math.hypot(...e),
        m = cross(e, n).map(c => c / s)
      for (const p of [v, w]) plane(p, m, -dot(m, at(v)), s * s)
    }
  }
  // The parts, triangles that hang together, and how far each lies above the next one: the height that a quarter of its places keep below, for its rim has nothing under it.
  const home = Int32Array.from({ length: count }, (_, i) => i),
    whose = (i: number) => {
      while (home[i] !== i) i = home[i] = home[home[i]]
      return i
    },
    part = new Int32Array(g.count),
    firm = new Float64Array(count).fill(1),
    above = new Map<number, number[] & { done?: number }>()
  for (let t = 0; t < many; t++) {
    home[whose(T[t * 3 + 1])] = whose(T[t * 3])
    home[whose(T[t * 3 + 2])] = whose(T[t * 3])
  }
  for (let t = 0; t < many; t++) part[from[t]] = whose(T[t * 3])
  const cloud = points(g, keep, part),
    { S, boxes, near: boxAt } = cloud
  for (let s = 0; s < S.length; s += 10 * 3) {
    const p = S.slice(s, s + 3),
      n = S.slice(s + 3, s + 6),
      mine = S[s + 9]
    let low = Infinity
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++)
          for (const o of boxes.get(boxAt(p[0] + x * BOX, p[1] + y * BOX, p[2] + z * BOX)) ?? []) {
            if (S[o + 9] === mine || S[o + 3] * n[0] + S[o + 4] * n[1] + S[o + 5] * n[2] < 0.8) continue
            const d = [p[0] - S[o], p[1] - S[o + 1], p[2] - S[o + 2]],
              h = dot(d, n)
            if (h > 0 && h < low && dot(d, d) - h * h < 2.5e-6) low = h
          }
    if (!above.has(mine)) above.set(mine, [])
    above.get(mine)!.push(low)
  }
  for (let v = 0; v < count; v++) {
    const l = above.get(whose(v))
    if (!l) continue
    if (!l.done) {
      l.sort((a, b) => a - b)
      l.done = Math.max(1, (CLEAR / Math.max(l[Math.floor(l.length / 4)], LEAST)) ** 2)
    }
    firm[v] = l.done
  }
  const dead = new Uint8Array(many),
    age = new Uint32Array(count),
    heap = new Heap(),
    next = (v: number) => {
      const s = new Set<number>()
      for (const t of of[v]) for (let k = 0; k < 3; k++) s.add(T[t * 3 + k])
      s.delete(v)
      return s
    }
  /** What it costs to draw v to u, and the UVs that the triangles of v get there. Null: a triangle would turn over, or leave the sheet. */
  function draw(v: number, u: number) {
    const p = at(u),
      old = at(v),
      uv: [t: number, at: number[]][] = []
    const moved = Math.max(0, off(v, ...p)) + Math.max(0, off(u, ...p))
    let cost = firm[v] * (moved + (SMALL * moved) / (W[v] + W[u] || 1))
    for (const t of of[v]) {
      const k = corner(t, v),
        b = T[t * 3 + ((k + 1) % 3)],
        c = T[t * 3 + ((k + 2) % 3)]
      if (b === u || c === u) continue
      const B = at(b),
        C = at(c),
        n0 = cross(sub(B, old), sub(C, old)),
        n1 = cross(sub(B, p), sub(C, p)),
        l0 = Math.hypot(...n0),
        l1 = Math.hypot(...n1)
      if (l1 < 1e-12 || dot(n0, n1) < 0.25 * l0 * l1) return null
      // Where u lies on the map if this triangle goes on in its plane.
      const e = sub(B, old),
        f = sub(C, old),
        d = sub(p, old),
        ee = dot(e, e),
        ef = dot(e, f),
        ff = dot(f, f),
        de = dot(d, e),
        df = dot(d, f),
        det = ee * ff - ef * ef || 1e-20,
        x = (de * ff - df * ef) / det,
        y = (df * ee - de * ef) / det,
        o = t * 6,
        i = k * 2,
        j = ((k + 1) % 3) * 2,
        m = ((k + 2) % 3) * 2
      const go = [0, 1].map(q => U[o + i + q] + x * (U[o + j + q] - U[o + i + q]) + y * (U[o + m + q] - U[o + i + q])),
        span = Math.abs(
          (U[o + j] - U[o + i]) * (U[o + m + 1] - U[o + i + 1]) - (U[o + m] - U[o + i]) * (U[o + j + 1] - U[o + i + 1]),
        ),
        scale = Math.sqrt(l0 / Math.max(span, 1e-12))
      let best: number[] | null = null,
        far = Infinity
      for (const s of of[u])
        if (piece[s] === piece[t]) {
          const q = s * 6 + corner(s, u) * 2,
            w = Math.hypot(U[q] - go[0], U[q + 1] - go[1])
          if (w < far) {
            far = w
            best = [U[q], U[q + 1]]
          }
        }
      // Nothing lies outside the sheet.
      if (!best && go.some(c => c < 0 || c > 1)) return null
      // Metres by which the map slips, or by which it is left.
      const slip = best ? far * scale : Math.sqrt(Math.max(0, x * de + y * df))
      cost += ((l0 + l1) / 4) * (best ? 0.2 : 0.5) * slip * slip
      uv.push([t, best ?? go])
    }
    return { cost, uv }
  }
  const offer = (v: number) => {
    let best: ReturnType<typeof draw> = null,
      to = -1
    for (const u of next(v)) {
      const d = draw(v, u)
      if (d && (!best || d.cost < best.cost)) {
        best = d
        to = u
      }
    }
    age[v]++
    if (best) heap.push(best.cost, [v, to, age[v]])
  }
  for (let v = 0; v < count; v++) offer(v)
  let left = many,
    worst = 0
  while (left > budget && heap.cost.length) {
    const [cost, [v, u, a]] = heap.pop()
    if (a !== age[v] || !of[v].size) continue
    // Only along an edge that is still there.
    const d = next(v).has(u) ? draw(v, u) : null
    if (!d) {
      offer(v)
      continue
    }
    const near = next(v)
    worst = cost
    for (const [t, w] of d.uv) {
      const k = corner(t, v)
      U[t * 6 + k * 2] = w[0]
      U[t * 6 + k * 2 + 1] = w[1]
    }
    for (const t of [...of[v]]) {
      const c = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]
      if (c.includes(u)) {
        dead[t] = 1
        left--
        for (const j of c) of[j].delete(t)
        continue
      }
      T[t * 3 + corner(t, v)] = u
      of[u].add(t)
      of[v].delete(t)
      // Two that lie back to back are a leaf without thickness: nothing is left of that part.
      const mine = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]
      for (const s of of[u])
        if (s !== t && mine.every(j => T[s * 3] === j || T[s * 3 + 1] === j || T[s * 3 + 2] === j)) {
          for (const x of [s, t]) {
            dead[x] = 1
            left--
            for (const j of mine) of[j].delete(x)
          }
          break
        }
    }
    W[u] += W[v]
    for (let k = 0; k < 10; k++) Q[u * 10 + k] += Q[v * 10 + k]
    // What lay beside v as well: at an open rim it may not touch u.
    for (const w of next(u)) near.add(w)
    near.add(u)
    near.delete(v)
    for (const w of near) offer(w)
  }
  // The triangles that are left, and at each corner the normal that shades it like the whole gun.
  const rest: number[] = []
  for (let t = 0; t < many; t++) if (!dead[t]) rest.push(t)
  const N = shade(
      cloud,
      rest.map(t => [0, 1, 2].map(k => at(T[t * 3 + k]))),
      rest.map(t => [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]),
    ),
    out = { p: [] as number[], n: [] as number[], uv: [] as number[], index: [] as number[], left, worst },
    made = new Map<string, number>()
  rest.forEach((t, r) => {
    for (let k = 0; k < 3; k++) {
      const j = T[t * 3 + k],
        n = N[r * 3 + k],
        u = U[t * 6 + k * 2],
        v = U[t * 6 + k * 2 + 1],
        key = [j, ...n.map(c => Math.round(c * 127)), Math.round(u * 65535), Math.round(v * 65535)].join()
      let i = made.get(key)
      if (i === undefined) {
        made.set(key, (i = out.p.length / 3))
        out.p.push(...at(j))
        out.n.push(...n)
        out.uv.push(u, v)
      }
      out.index.push(i)
    }
  })
  return out
}
/** So many places spread evenly over a triangle, as shares of its corners. */
const spread = (m: number) =>
  Array.from({ length: m }, (_, i) => {
    let a = (0.5 + i * 0.7548776662) % 1,
      b = (0.5 + i * 0.569840291) % 1
    if (a + b > 1) {
      a = 1 - a
      b = 1 - b
    }
    return [a, b, 1 - a - b]
  })
const sub = (a: Row, b: Row): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a: Row, b: Row) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a: Row, b: Row): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Row) => {
    const l = Math.hypot(...a) || 1
    return a.map(c => c / l)
  },
  mix = (q: readonly Row[], w: Row) => [0, 1, 2].map(k => q[0][k] * w[0] + q[1][k] * w[1] + q[2][k] * w[2]) as V3,
  BOX = 0.003
/** The whole gun as points, about a millimetre apart, in boxes of three. Ten numbers each: place, the side that its triangle faces, normal, part. */
function points(g: Gun, keep: Uint8Array, part: Int32Array) {
  const boxes = new Map<number, number[]>(),
    near = (x: number, y: number, z: number) =>
      (Math.floor(x / BOX) + 2048) * 16777216 + (Math.floor(y / BOX) + 2048) * 4096 + Math.floor(z / BOX) + 2048,
    S: number[] = []
  for (let t = 0; t < g.count; t++)
    if (keep[t]) {
      const p = [0, 1, 2].map(k => g.p.slice(t * 9 + k * 3, t * 9 + k * 3 + 3)),
        n = [0, 1, 2].map(k => g.n.slice(t * 9 + k * 3, t * 9 + k * 3 + 3)),
        c = cross(sub(p[1], p[0]), sub(p[2], p[0])),
        f = unit(c),
        m = Math.ceil(
          Math.max(Math.hypot(...c) / 2e-6, ...[0, 1, 2].map(k => Math.hypot(...sub(p[k], p[(k + 1) % 3])) / 0.001)),
        )
      for (const w of spread(m)) {
        const q = mix(p, w),
          key = near(...q)
        if (!boxes.has(key)) boxes.set(key, [])
        boxes.get(key)!.push(S.length)
        S.push(...q, ...f, ...unit(mix(n, w)), part[t])
      }
    }
  return { S, boxes, near }
}
/** Metres that count as much as the other side of a sheet, when the place on the whole gun is looked for. */
const SIDE = 0.004
/** Corners of one point whose normals lie closer together than this are one, so the light runs over the edge between them. */
const SOFT = Math.cos((25 * Math.PI) / 180)
/** The normals. A point that lay in the middle of a rounded edge now belongs to large flat sides as well, and with its old normal they would shine like the edge.
 *  So each triangle asks at fifteen places what normal the whole gun has there, and its three corners get those that come closest to all of them. */
function shade(cloud: Cloud, tris: readonly Row[][], ids: number[][]) {
  const { S, boxes, near } = cloud
  const ask = (q: Row, f: Row) => {
    let best = -1,
      far = Infinity
    for (let r = 1; r < 6 && best < 0; r += 2)
      for (let x = -r; x <= r; x++)
        for (let y = -r; y <= r; y++)
          for (let z = -r; z <= r; z++)
            for (const s of boxes.get(near(q[0] + x * BOX, q[1] + y * BOX, q[2] + z * BOX)) ?? []) {
              const d =
                (S[s] - q[0]) ** 2 +
                (S[s + 1] - q[1]) ** 2 +
                (S[s + 2] - q[2]) ** 2 +
                SIDE * SIDE * ((S[s + 3] - f[0]) ** 2 + (S[s + 4] - f[1]) ** 2 + (S[s + 5] - f[2]) ** 2)
              if (d < far) {
                far = d
                best = s
              }
            }
    return best < 0 ? f : S.slice(best + 6, best + 9)
  }
  const places = spread(15),
    out: number[][] = [],
    area: number[] = []
  tris.forEach(p => {
    const c = cross(sub(p[1], p[0]), sub(p[2], p[0])),
      f = unit(c),
      got = places.map(w => ask(mix(p, w), f)),
      all = unit(got.reduce<Row>((a, n) => a.map((c, k) => c + n[k]), [0, 0, 0]))
    area.push(Math.hypot(...c))
    // Least squares, held a little by the mean, so that a sliver does not swing.
    const A = [
        [0.3, 0, 0],
        [0, 0.3, 0],
        [0, 0, 0.3],
      ],
      b = [0, 1, 2].map(() => all.map(c => c * 0.3))
    places.forEach((w, i) => {
      for (let r = 0; r < 3; r++) {
        for (let s = 0; s < 3; s++) A[r][s] += w[r] * w[s]
        for (let s = 0; s < 3; s++) b[r][s] += w[r] * got[i][s]
      }
    })
    for (let r = 0; r < 3; r++)
      for (let q = 0; q < 3; q++)
        if (q !== r) {
          const m = A[q][r] / A[r][r]
          for (let s = 0; s < 3; s++) {
            A[q][s] -= m * A[r][s]
            b[q][s] -= m * b[r][s]
          }
        }
    for (let r = 0; r < 3; r++) out.push(unit(b[r].map(c => c / A[r][r])))
  })
  // One normal for the corners of a point that nearly agree, the large sides first.
  const at = new Map<number, number[]>()
  ids.forEach((c, t) =>
    c.forEach((j, k) => {
      if (!at.has(j)) at.set(j, [])
      at.get(j)!.push(t * 3 + k)
    }),
  )
  for (const corners of at.values()) {
    corners.sort((a, b) => area[Math.floor(b / 3)] - area[Math.floor(a / 3)] || a - b)
    const groups: { all: number[]; sum: number[] }[] = []
    for (const c of corners) {
      const n = out[c],
        w = area[Math.floor(c / 3)] + 1e-12,
        o = groups.find(o => {
          const m = unit(o.sum)
          return m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > SOFT
        })
      if (o) {
        o.all.push(c)
        for (let k = 0; k < 3; k++) o.sum[k] += n[k] * w
      } else groups.push({ all: [c], sum: n.map(c => c * w) })
    }
    for (const o of groups) {
      const n = unit(o.sum)
      for (const c of o.all) out[c] = n
    }
  }
  return out
}

const chunks: Buffer[] = [],
  views: object[] = [],
  accessors: object[] = [],
  meshes: object[] = [],
  nodes: object[] = []
let size = 0,
  open = 0
function stream(data: Uint8Array, count: number, stride: number, mode: string, filter: string, target: number) {
  const packed = M.encodeGltfBuffer(data, count, stride, mode),
    long = count * stride
  views.push({
    buffer: 1,
    byteOffset: open,
    byteLength: long,
    ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
    target,
    extensions: {
      EXT_meshopt_compression: {
        buffer: 0,
        byteOffset: size,
        byteLength: packed.length,
        byteStride: stride,
        count,
        mode,
        ...(filter ? { filter } : {}),
      },
    },
  })
  open += long + (-long & 3)
  chunks.push(Buffer.from(packed), Buffer.alloc(-packed.length & 3))
  size += packed.length + (-packed.length & 3)
  return views.length - 1
}
for (const id of IDS) {
  const g = read(id),
    keep = seen(g),
    light = lighten(g, keep, BUDGET),
    index = new Uint32Array(light.index),
    [remap, points] = M.reorderMesh(index, true, true),
    pos = new Float32Array(points * 3),
    nor = new Float32Array(points * 4),
    uv = new Uint16Array(points * 2)
  for (let i = 0; i < remap.length; i++) {
    const j = remap[i]
    if (j === 0xffffffff) continue
    for (let k = 0; k < 3; k++) {
      pos[j * 3 + k] = light.p[i * 3 + k]
      nor[j * 4 + k] = light.n[i * 3 + k]
    }
    for (let k = 0; k < 2; k++) uv[j * 2 + k] = Math.round(light.uv[i * 2 + k] * 65535)
  }
  if (light.uv.some(c => !(c >= 0 && c <= 1))) throw new Error(`${id}: a point lies outside the sheet of its maps`)
  const near = M.encodeFilterExp(pos, points, 12, 15),
    bits = new Int32Array(near.buffer, near.byteOffset, points * 3),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9],
    a = accessors.length
  for (let i = 0; i < points * 3; i++) {
    const v = ((bits[i] << 8) >> 8) * 2 ** (bits[i] >> 24)
    lo[i % 3] = Math.min(lo[i % 3], v)
    hi[i % 3] = Math.max(hi[i % 3], v)
  }
  accessors.push(
    {
      bufferView: stream(near, points, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962),
      componentType: 5126,
      count: points,
      type: 'VEC3',
      min: lo.map(Math.fround),
      max: hi.map(Math.fround),
    },
    {
      bufferView: stream(M.encodeFilterOct(nor, points, 4, 8), points, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962),
      componentType: 5120,
      normalized: true,
      count: points,
      type: 'VEC3',
    },
    {
      bufferView: stream(new Uint8Array(uv.buffer), points, 4, 'ATTRIBUTES', '', 34962),
      componentType: 5123,
      normalized: true,
      count: points,
      type: 'VEC2',
    },
    {
      bufferView: stream(new Uint8Array(Uint16Array.from(index).buffer), index.length, 2, 'TRIANGLES', '', 34963),
      componentType: 5123,
      count: index.length,
      type: 'SCALAR',
    },
  )
  meshes.push({
    name: id,
    primitives: [{ attributes: { POSITION: a, NORMAL: a + 1, TEXCOORD_0: a + 2 }, indices: a + 3 }],
  })
  nodes.push({ name: id, mesh: meshes.length - 1 })
  console.log(
    `${id.padEnd(8)} ${g.count} triangles, ${keep.reduce((s, k) => s + k, 0)} seen from outside, ${index.length / 3} left, ${points} points`,
  )
  if (index.length / 3 > MOST) {
    console.error(`${id}: more than ${MOST}`)
    process.exitCode = 1
  }
}
const file = {
  asset: { version: '2.0', generator: 'Drowned Shift, tools/weapons/boards.ts' },
  extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  scene: 0,
  scenes: [{ name: 'Scene', nodes: nodes.map((_, i) => i) }],
  nodes,
  meshes,
  accessors,
  bufferViews: views,
  buffers: [{ byteLength: size }, { byteLength: open, extensions: { EXT_meshopt_compression: { fallback: true } } }],
}
let text = Buffer.from(JSON.stringify(file))
text = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)])
const head = Buffer.alloc(20),
  mid = Buffer.alloc(8)
head.write('glTF', 0)
head.writeUInt32LE(2, 4)
head.writeUInt32LE(28 + text.length + size, 8)
head.writeUInt32LE(text.length, 12)
head.write('JSON', 16)
mid.writeUInt32LE(size, 0)
mid.write('BIN\0', 4)
if (!process.exitCode) {
  writeFileSync('public/weapons/boards.glb', Buffer.concat([head, text, mid, ...chunks]))
  console.log(`public/weapons/boards.glb: ${Math.round((28 + text.length + size) / 1000)} kB`)
}
