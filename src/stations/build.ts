// Shapes for everything a player uses. Parts are modelled in metres in code, because a door must fit the opening the
// world gives it. One Kit gathers any number of shapes and turns them into one piece, whatever they are made of.
import * as THREE from 'three'
import { KIND, type Look } from './materials.ts'

/** wet is soaked wood, bright is tinplate and clean steel, plain has no texture: skin, cloth, rubber, rope. */
export type Mat =
  | 'wood'
  | 'wet'
  | 'paint'
  | 'steel'
  | 'bright'
  | 'brass'
  | 'plain'
  | 'sign'
  | 'decal'
  | 'glow'
  | 'frost'
  | 'rubber'
  | 'hide'
  | 'pane'
  | 'glove'
export type V3 = readonly [number, number, number]
export interface Put {
  at?: V3
  /** Euler angles, order XYZ. */
  rot?: V3
  scale?: V3
  color?: THREE.ColorRepresentation
  /** A decal that is light itself, not paint. */
  lit?: boolean
  /** Multiplies the colour, for hollows that get little light. */
  shade?: number
  /** Which plank of the wood texture, 0..8. */
  plank?: number
  /** How much of the paint has rusted away, 0..1. */
  rust?: number
  /** For plain: how rough it is, 0..1. For rubber: how wrinkled, 0..1. Pips and ribs come with it: none up to 0.3, and all of them from 0.5 on. */
  rough?: number
}
/** A lamp that belongs to a station. It is not a light of the scene: its light is worked out in the material of what stands near it. */
export interface Lamp {
  at: V3
  color: THREE.ColorRepresentation
  power: number
}

/** One shape: positions, normals and uvs, with an index. */
export interface Geo {
  p: number[]
  n: number[]
  uv: number[]
  i: number[]
  c?: number[]
}

const m4 = new THREE.Matrix4(),
  m3 = new THREE.Matrix3(),
  eul = new THREE.Euler(),
  quat = new THREE.Quaternion()
const a = new THREE.Vector3(),
  b = new THREE.Vector3(),
  col = new THREE.Color()

export function matrix(o: Put, out = new THREE.Matrix4()): THREE.Matrix4 {
  const [x, y, z] = o.at ?? [0, 0, 0],
    [rx, ry, rz] = o.rot ?? [0, 0, 0],
    [sx, sy, sz] = o.scale ?? [1, 1, 1]
  return out.compose(a.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz)), b.set(sx, sy, sz))
}

/** The scanned wood has nine boards side by side. Gives the u range of one. */
const EDGE = 39 / 640,
  BOARD = 71.3 / 640
export const plankU = (plank: number): [number, number] => {
  const i = ((plank % 9) + 9) % 9
  return [EDGE + BOARD * i + 0.006, EDGE + BOARD * (i + 1) - 0.006]
}

/** How far a round thing may be from round, in metres. That is one dot of the screen from a metre away. */
const FLAT = 0.002
/** And one that is held before the eye. */
export const NEAR = 0.0005
/** Into how many parts a circle of this radius has to be cut, if it is worth that many. */
const parts = (r: number, most: number, flat: number) =>
  Math.min(most, r > flat ? Math.max(r > 0.005 ? 5 : 4, Math.ceil(Math.PI / Math.acos(1 - flat / r))) : 3)

/**
 * A box with chamfered edges. Its 24 corners carry the normals of the faces, so the chamfer shades as a soft edge and
 * catches the light. A wide one goes round all edges, for 44 triangles, a narrow one along the long edges, for 28, and one that is
 * too narrow to be seen is left out, which takes 12. UVs are in metres, or along one board of the wood texture.
 */
export function box(w: number, h: number, d: number, bevel = 0.004, plank = -1, seed = 0): Geo {
  const H = [w / 2, h / 2, d / 2],
    soft = Math.min(bevel, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9),
    e = soft < 0.003 ? 0 : soft,
    g: Geo = { p: [], n: [], uv: [], i: [] }
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2,
    few = e > 0 && e < 0.008,
    shift = (seed * 0.37) % 1,
    [u0, u1] = plankU(plank)
  // Corner ids: axis * 8 + octant. A narrow bevel goes along the four long edges only, and then each end has eight corners: the other four come last.
  for (let n = 0; n < (few ? 4 : 3); n++)
    for (let o = 0; o < 8; o++) {
      const ax = n < 3 ? n : long,
        s = [o & 1 ? 1 : -1, o & 2 ? 1 : -1, o & 4 ? 1 : -1],
        p = [0, 1, 2].map(
          k =>
            s[k] *
            (H[k] - (k === ax || (few && (k === long || (ax === long && k !== (long + (n < 3 ? 1 : 2)) % 3))) ? 0 : e)),
        )
      g.p.push(p[0], p[1], p[2])
      g.n.push(...[0, 1, 2].map(k => (k === ax ? s[k] : 0)))
      let [q, r] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1]
      if (plank >= 0) {
        if (r !== long && q === long) [q, r] = [r, q]
        const across = H[q] || 1,
          along = p[r] / 2 + shift + ax * 0.13
        g.uv.push(
          r === long
            ? u0 + (u1 - u0) * ((p[q] / across) * 0.5 + 0.5)
            : u0 + (u1 - u0) * (0.3 + 0.4 * ((p[q] / across) * 0.5 + 0.5)),
          r === long ? along : p[r] * 0.5 + shift,
        )
      } else g.uv.push(p[q] + shift, p[r] + shift * 1.7)
    }
  const id = (ax: number, sx: number, sy: number, sz: number) =>
    ax * 8 + (sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 4 : 0)
  const tri = (i: number, j: number, k: number) => {
    // Wind each triangle so that it faces away from the middle.
    a.fromArray(g.p, i * 3)
    b.fromArray(g.p, j * 3).sub(a)
    const c = new THREE.Vector3().fromArray(g.p, k * 3).sub(a)
    const n = b.cross(c),
      mid = c
        .fromArray(g.n, i * 3)
        .add(a.fromArray(g.n, j * 3))
        .add(a.fromArray(g.n, k * 3))
    if (n.dot(mid) >= 0) g.i.push(i, j, k)
    else g.i.push(i, k, j)
  }
  const quad = (i: number, j: number, k: number, l: number) => {
    tri(i, j, k)
    tri(i, k, l)
  }
  if (few) {
    const u = (long + 1) % 3,
      v = (long + 2) % 3,
      at = (n: number, along: number, su: number, sv: number) =>
        n * 8 + (along > 0 ? 1 << long : 0) + (su > 0 ? 1 << u : 0) + (sv > 0 ? 1 << v : 0)
    for (const s of [-1, 1]) {
      quad(at(u, -1, s, -1), at(u, 1, s, -1), at(u, 1, s, 1), at(u, -1, s, 1))
      quad(at(v, -1, -1, s), at(v, 1, -1, s), at(v, 1, 1, s), at(v, -1, 1, s))
      for (const t of [-1, 1]) quad(at(u, -1, s, t), at(u, 1, s, t), at(v, 1, s, t), at(v, -1, s, t))
      // Round the end: along each of its sides from one bevel to the next.
      const ring = [
        at(long, s, -1, -1),
        at(long, s, 1, -1),
        at(3, s, 1, -1),
        at(3, s, 1, 1),
        at(long, s, 1, 1),
        at(long, s, -1, 1),
        at(3, s, -1, 1),
        at(3, s, -1, -1),
      ]
      for (let i = 2; i < 8; i++) tri(ring[0], ring[i - 1], ring[i])
    }
    return g
  }
  for (const s of [-1, 1]) {
    quad(id(0, s, -1, -1), id(0, s, 1, -1), id(0, s, 1, 1), id(0, s, -1, 1))
    quad(id(1, -1, s, -1), id(1, 1, s, -1), id(1, 1, s, 1), id(1, -1, s, 1))
    quad(id(2, -1, -1, s), id(2, 1, -1, s), id(2, 1, 1, s), id(2, -1, 1, s))
    if (e)
      for (const t of [-1, 1]) {
        quad(id(0, s, t, -1), id(0, s, t, 1), id(1, s, t, 1), id(1, s, t, -1))
        quad(id(0, s, -1, t), id(0, s, 1, t), id(2, s, 1, t), id(2, s, -1, t))
        quad(id(1, -1, s, t), id(1, 1, s, t), id(2, 1, s, t), id(2, -1, s, t))
        for (const r of [-1, 1]) tri(id(0, s, t, r), id(1, s, t, r), id(2, s, t, r))
      }
  }
  return g
}

/** Turns a profile of [radius, y] round the y axis. Two equal points in a row make a hard edge. */
export function lathe(profile: readonly (readonly [number, number])[], most = 16, arc = Math.PI * 2, flat = FLAT): Geo {
  const g: Geo = { p: [], n: [], uv: [], i: [] },
    rows = profile.length,
    full = (most * Math.PI * 2) / arc,
    seg = Math.ceil((parts(Math.max(...profile.map(q => q[0])), full, flat) * arc) / Math.PI / 2 - 1e-6)
  const slope = (i: number, j: number) => {
    const dr = profile[j][0] - profile[i][0],
      dy = profile[j][1] - profile[i][1],
      l = Math.hypot(dr, dy) || 1
    return [dy / l, -dr / l]
  }
  let v = 0
  for (let r = 0; r < rows; r++) {
    const same = (i: number, j: number) => profile[i][0] === profile[j][0] && profile[i][1] === profile[j][1]
    const back = r > 0 && !same(r, r - 1),
      fore = r < rows - 1 && !same(r, r + 1)
    const s0 = back ? slope(r - 1, r) : null,
      s1 = fore ? slope(r, r + 1) : null
    const nr = (s0?.[0] ?? 0) + (s1?.[0] ?? 0),
      ny = (s0?.[1] ?? 0) + (s1?.[1] ?? 0),
      l = Math.hypot(nr, ny) || 1
    if (r) v += Math.hypot(profile[r][0] - profile[r - 1][0], profile[r][1] - profile[r - 1][1])
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) * arc,
        c = Math.cos(t),
        s = Math.sin(t)
      g.p.push(profile[r][0] * c, profile[r][1], profile[r][0] * s)
      g.n.push((nr / l) * c, ny / l, (nr / l) * s)
      g.uv.push(t * Math.max(profile[r][0], 0.02), v)
      if (r && k < seg && !same(r, r - 1)) {
        const q = r * (seg + 1) + k,
          u = q - seg - 1
        if (profile[r - 1][0]) g.i.push(u, q, u + 1)
        if (profile[r][0]) g.i.push(u + 1, q, q + 1)
      }
    }
  }
  return g
}
/** A capped rod along y with softened rims, middle at the origin. */
export function rod(r: number, len: number, seg = 12, bevel = 0.003): Geo {
  const h = len / 2,
    e = Math.min(bevel, r * 0.5, h * 0.5)
  return lathe(
    [
      [0, -h],
      [r - e, -h],
      [r - e, -h],
      [r, -h + e],
      [r, h - e],
      [r - e, h],
      [r - e, h],
      [0, h],
    ],
    seg,
  )
}
export function pipe(points: readonly V3[], r: number, seg = 8, steps = 0, closed = false, flat = FLAT): Geo {
  const curve = new THREE.CatmullRomCurve3(
    points.map(p => new THREE.Vector3(...p)),
    closed,
    'centripetal',
  )
  // As many pieces as its bends need.
  const most = steps || points.length * 4,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    line = new THREE.Line3(a, b)
  let n = closed ? 5 : 1
  for (; n < most; n++) {
    let far = 0
    for (let i = 0; i < n && far < flat; i++) {
      curve.getPointAt(i / n, a)
      curve.getPointAt((i + 1) / n, b)
      for (const t of [0.25, 0.5, 0.75])
        far = Math.max(
          far,
          line
            .closestPointToPoint(curve.getPointAt((i + t) / n, c), true, c.clone())
            .distanceTo(curve.getPointAt((i + t) / n)),
        )
    }
    if (far < flat) break
  }
  return from(new THREE.TubeGeometry(curve, n, r, parts(r, seg, flat), closed), 1)
}
export function from(geometry: THREE.BufferGeometry, uv = 1): Geo {
  const get = (k: string) => Array.from((geometry.getAttribute(k) as THREE.BufferAttribute).array as ArrayLike<number>),
    p = get('position')
  const out: Geo = {
    p,
    n: get('normal'),
    uv: geometry.getAttribute('uv') ? get('uv').map(x => x * uv) : new Array<number>((p.length / 3) * 2).fill(0),
    i: geometry.index ? Array.from(geometry.index.array) : p.slice(0, p.length / 3).map((_, i) => i),
  }
  geometry.dispose()
  return out
}
/** A leaf: a flat strip along points, which lie on a surface that looks towards out. Seen from both sides. */
export function ribbon(points: readonly V3[], wide: number, out: V3): Geo {
  const g: Geo = { p: [], n: [], uv: [], i: [] },
    curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))),
    steps = Math.ceil(points.length * 1.3),
    way = new THREE.Vector3(),
    side = new THREE.Vector3(),
    up = new THREE.Vector3(...out).normalize(),
    at = new THREE.Vector3()
  for (let s = 0; s <= steps; s++) {
    const u = s / steps,
      w = (wide / 2) * Math.min(1, (1 - u) * 5 + 0.12) * (1 + 0.25 * Math.sin(u * 23)),
      curl = Math.sin(u * 17) * 0.5
    curve.getPoint(u, at)
    curve.getTangent(u, way)
    side.crossVectors(way, up).normalize()
    // Its middle stands a little off the surface and its edges curl.
    for (const [x, h, face] of [
      [-1, 0, 1],
      [0, 0.18, 1],
      [1, 0, 1],
      [-1, 0, -1],
      [0, 0.18, -1],
      [1, 0, -1],
    ] as const) {
      g.p.push(
        at.x + side.x * x * w + up.x * h * w,
        at.y + side.y * x * w + up.y * h * w,
        at.z + side.z * x * w + up.z * h * w,
      )
      const lean = x * 0.35 + curl * 0.4
      g.n.push((up.x + side.x * lean) * face, (up.y + side.y * lean) * face, (up.z + side.z * lean) * face)
      g.uv.push(x * w, u)
    }
    if (s)
      for (const [q, r, front] of [
        [0, 1, false],
        [1, 2, false],
        [3, 4, true],
        [4, 5, true],
      ] as const) {
        const i = s * 6,
          j = i - 6
        if (front) g.i.push(j + q, i + q, j + r, j + r, i + q, i + r)
        else g.i.push(j + q, j + r, i + q, j + r, i + r, i + q)
      }
  }
  return g
}
/** A dent: where, how wide and how deep. */
export type Dent = readonly [x: number, y: number, r: number, deep: number]
/** Sheet metal that has been kicked: a plate whose front, at z 0, is pushed in here and there. Its edges reach back by thick. */
export function sheetMetal(w: number, h: number, thick: number, dents: readonly Dent[], seed = 0, cell = 0.065): Geo {
  const g: Geo = { p: [], n: [], uv: [], i: [] },
    nx = Math.max(2, Math.round(w / cell)),
    ny = Math.max(2, Math.round(h / cell)),
    shift = (seed * 0.37) % 1
  const deep = (x: number, y: number) => {
    let d = 0
    for (const [a, b, r, k] of dents) {
      const q = Math.hypot(x - a, (y - b) * 0.75) / r
      if (q < 1) d += k * (1 - q * q) * (1 - q * q)
    }
    return Math.min(d, thick)
  }
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * w,
        y = (j / ny - 0.5) * h,
        e = 0.004,
        a = (deep(x + e, y) - deep(x - e, y)) / (2 * e),
        b = (deep(x, y + e) - deep(x, y - e)) / (2 * e),
        l = Math.hypot(a, b, 1)
      const rim = i === 0 || j === 0 || i === nx || j === ny
      g.p.push(x, y, rim ? 0 : -deep(x, y))
      g.n.push(a / l, b / l, 1 / l)
      g.uv.push(x + shift, y + shift * 1.7)
      if (i && j) {
        const q = g.p.length / 3 - 1,
          r = q - nx - 1
        g.i.push(r - 1, r, q, r - 1, q, q - 1)
      }
    }
  for (const [ax, s] of [
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 1],
  ] as const) {
    const o = g.p.length / 3,
      H = [w / 2, h / 2]
    for (const t of [-1, 1])
      for (const z of [0, -thick]) {
        const p = [0, 0]
        p[ax] = s * H[ax]
        p[1 - ax] = t * H[1 - ax]
        g.p.push(p[0], p[1], z)
        g.n.push(ax ? 0 : s, ax ? s : 0, 0)
        g.uv.push(p[0] + z + shift, p[1] + z + shift * 1.7)
      }
    if ((ax === 0) === s > 0) g.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
    else g.i.push(o, o + 2, o + 1, o + 2, o + 3, o + 1)
  }
  return g
}
/** A flat outline pushed out along z. The outline runs anticlockwise. */
export function plate(
  outline: readonly (readonly [number, number])[],
  depth: number,
  bevel = 0,
  holes: readonly (readonly (readonly [number, number])[])[] = [],
): Geo {
  const path = (o: readonly (readonly [number, number])[], s: THREE.Path) => {
    o.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
    return s
  }
  const s = path(outline, new THREE.Shape()) as THREE.Shape
  for (const h of holes) s.holes.push(path(h, new THREE.Path()))
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 8,
  })
  g.translate(0, 0, -depth / 2)
  return from(g, 1)
}
/** A picture: a rectangle that faces +z and shows a part of the sign texture. */
export function picture(w: number, h: number, r: { u0: number; v0: number; u1: number; v1: number }): Geo {
  return {
    p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0],
    n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    uv: [r.u0, r.v0, r.u1, r.v0, r.u1, r.v1, r.u0, r.v1],
    i: [0, 1, 2, 0, 2, 3],
  }
}

/** Shapes that become one piece: its opaque part in one mesh with everything else, and what is painted on it in another. */
export class Kit {
  private readonly solid: Gathered = { p: [], n: [], uv: [], i: [], c: [], k: [] }
  private readonly decal: Gathered = { p: [], n: [], uv: [], i: [], c: [], k: [] }
  private count = 0
  /** How it looks from afar, where drawing small things together (far.ts) is not good enough. */
  far?: Kit
  add(mat: Mat, g: Geo, o: Put = {}): this {
    return this.take(
      mat === 'decal' ? this.decal : this.solid,
      mat === 'decal' ? (o.lit ? KIND.glow : 0) : KIND[mat],
      g,
      o,
      mat === 'paint' ? (o.rust ?? 0.09) : mat === 'plain' ? (o.rough ?? 0.8) : mat === 'rubber' ? (o.rough ?? 1) : 1,
    )
  }
  private take(to: Gathered, kind: number, g: Geo & { k?: number[] }, o: Put, alpha: number): this {
    matrix(o, m4)
    m3.getNormalMatrix(m4)
    col.set(o.color ?? 0xffffff).multiplyScalar(o.shade ?? 1)
    const base = to.p.length / 3,
      flip = m4.determinant() < 0,
      four = !!g.k
    for (let i = 0; i < g.p.length; i += 3) {
      a.fromArray(g.p, i).applyMatrix4(m4)
      to.p.push(a.x, a.y, a.z)
      a.fromArray(g.n, i).applyMatrix3(m3).normalize()
      to.n.push(a.x, a.y, a.z)
      const j = four ? (i / 3) * 4 : i
      to.k.push(g.k?.[i / 3] ?? kind)
      if (g.c) to.c.push(g.c[j] * col.r, g.c[j + 1] * col.g, g.c[j + 2] * col.b, four ? g.c[j + 3] : alpha)
      else to.c.push(col.r, col.g, col.b, alpha)
    }
    for (let i = 0; i < g.uv.length; i++) to.uv.push(g.uv[i])
    for (let i = 0; i < g.i.length; i += 3)
      to.i.push(base + g.i[i], base + g.i[flip ? i + 2 : i + 1], base + g.i[flip ? i + 1 : i + 2])
    return this
  }
  box(mat: Mat, w: number, h: number, d: number, o: Put & { bevel?: number } = {}): this {
    return this.add(
      mat,
      box(
        w,
        h,
        d,
        o.bevel ?? 0.004,
        mat === 'wood' || mat === 'wet' ? (o.plank ?? this.count * 5 + 2) : -1,
        ++this.count,
      ),
      o,
    )
  }
  /** A capped rod. It stands along y until it is turned. */
  rod(mat: Mat, r: number, len: number, o: Put & { seg?: number } = {}): this {
    return this.add(mat, rod(r, len, o.seg ?? 12), o)
  }
  /** A round-headed bolt that looks along +z. */
  bolt(x: number, y: number, z: number, r = 0.011, o: Put = {}): this {
    return this.add(
      'steel',
      lathe(
        r < 0.009
          ? [
              [r * 1.25, 0],
              [r * 0.9, r * 0.7],
              [0, r],
            ]
          : [
              [r * 1.25, 0],
              [r * 1.2, r * 0.4],
              [r * 0.65, r * 0.85],
              [0, r],
            ],
        7,
      ),
      { shade: 0.8, ...o, at: [x, y, z], rot: o.rot ?? [Math.PI / 2, 0, 0] },
    )
  }
  /** Everything another Kit holds, moved. */
  join(other: Kit, o: Put = {}): this {
    this.take(this.solid, 0, other.solid, o, 1)
    return this.take(this.decal, 0, other.decal, o, 1)
  }
  /** The opaque part. A lamp lights all of it. */
  geometry(lamp?: Lamp): THREE.BufferGeometry {
    return shape(this.solid, lamp)
  }
  /** The whole as one piece of the batch. */
  mesh(look: Look, name = '', lamp?: Lamp): THREE.Object3D {
    return this.meshes(look, name, 1, lamp)[0]
  }
  /** The same piece many times. */
  meshes(look: Look, name: string, many: number, lamp?: Lamp): THREE.Object3D[] {
    const all = Array.from({ length: many }, () => {
      const o = new THREE.Object3D()
      o.name = name
      return o
    })
    for (const [from, to] of [
      [this.solid, look.solid],
      [this.decal, look.decal],
    ] as const)
      if (from.p.length) {
        const g = shape(from, lamp)
        if (from === this.solid && this.far) g.userData.far = this.far.geometry(lamp)
        for (const o of all) to.add(o, g)
      }
    return all
  }
}
type Gathered = Geo & { c: number[]; k: number[] }
function shape(g: Gathered, lamp?: Lamp): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(),
    set = (name: string, a: number[] | Float32Array, n: number) =>
      out.setAttribute(name, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n)),
    n = g.p.length / 3
  set('position', g.p, 3)
  set('normal', g.n, 3)
  set('uv', g.uv, 2)
  set('color', g.c, 4)
  set('kind', g.k, 1)
  set('lamp', new Float32Array(n * 4), 4)
  set('lampColor', new Float32Array(n * 3), 3)
  if (lamp) lightBy(out, lamp)
  out.setIndex(g.i)
  out.computeBoundingSphere()
  out.computeBoundingBox()
  return out
}

/** For every point the way to the lamp, and in w its power. The way is exact between points too, so the light is as well. */
export function lightBy(g: THREE.BufferGeometry, l: Lamp) {
  const p = g.getAttribute('position'),
    out = new Float32Array(p.count * 4),
    tint = new Float32Array(p.count * 3)
  col.set(l.color)
  for (let i = 0; i < p.count; i++) {
    out[i * 4] = l.at[0] - p.getX(i)
    out[i * 4 + 1] = l.at[1] - p.getY(i)
    out[i * 4 + 2] = l.at[2] - p.getZ(i)
    out[i * 4 + 3] = l.power
    col.toArray(tint, i * 3)
  }
  g.setAttribute('lamp', new THREE.BufferAttribute(out, 4))
  g.setAttribute('lampColor', new THREE.BufferAttribute(tint, 3))
}

// ---------------------------------------------------------------- movement
export const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x)
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export const smooth = (x: number, lo = 0, hi = 1) => {
  const t = clamp((x - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}
/** Falls onto its stop at 1 and bounces twice, a little. */
export const thud = (t: number) =>
  t >= 1.45
    ? 1
    : t < 1
      ? t * t
      : 1 -
        0.055 * Math.sin(Math.min((t - 1) / 0.3, 1) * Math.PI) -
        (t > 1.3 ? 0.015 * Math.sin(((t - 1.3) / 0.15) * Math.PI) : 0)
/** The same scatter for the same number, so that nothing here depends on Math.random. */
export const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const jitter = (n: number) => noise(n) * 2 - 1
