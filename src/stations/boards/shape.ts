import * as THREE from 'three'
import { jitter, lathe, mix, noise, plankU, type Geo } from '../build.ts'
import { KIND } from '../kinds.ts'
import { BOARDS, type Cut } from './plank.ts'

const TINT = [0xffffff, 0xc3d2cf, 0xece4d2, 0xf6f4ee, 0xd2c0b0, 0xb8c6cc]

const RAW = [2.9, 2.35, 1.6] as const

const BEVEL = 0.004,
  C = 8,
  PLAIN = [0, C - 1, C, C + 1, C + 2, 2 * C + 1, 2 * C + 2, 2 * C + 3],
  WHOLE = Array.from({ length: 2 * C + 4 }, (_, j) => j)

export interface Timber {
  p: number[]
  n: number[]
  uv: number[]
  c: number[]
  k: number[]
  i: number[]
  far: number[]
}

export const timber = (): Timber => ({ p: [], n: [], uv: [], c: [], k: [], i: [], far: [] })

interface Section {
  points: readonly number[]
  at: (j: number) => number
}

interface Placed {
  points: readonly number[]
  base: number
}

const v = new THREE.Vector3(),
  n = new THREE.Vector3()

function row({ points, base }: Placed, m: number): number[] {
  const from = points.indexOf(PLAIN[m]),
    end = points.indexOf(PLAIN[(m + 1) % 8]),
    many = (end - from + points.length) % points.length
  return Array.from({ length: many + 1 }, (_, i) => base + ((from + i) % points.length))
}

function join(a: Placed, b: Placed, to: number[]): void {
  for (let m = 0; m < 8; m++) {
    const p = row(a, m),
      q = row(b, m)
    let i = 0,
      k = 0
    while (i < p.length - 1 || k < q.length - 1)
      if (k === q.length - 1 || (i < p.length - 1 && (i + 1) / p.length <= (k + 1) / q.length))
        to.push(p[i], q[k], p[++i])
      else to.push(p[i], q[k], q[++k])
  }
}

function nailShape(): Geo & { foot: number } {
  const pin = lathe(
      [
        [0, -0.064],
        [0.0032, -0.056],
        [0.0032, 0],
      ],
      3,
    ),
    cap = lathe(
      [
        [0, 0],
        [0.0098, 0.0015],
        [0.0098, 0.0015],
        [0, 0.0055],
      ],
      5,
    ),
    foot = pin.p.length
  return {
    foot,
    p: [...pin.p, ...cap.p],
    n: [...pin.n, ...cap.n],
    uv: [...pin.uv, ...cap.uv],
    i: [...pin.i, ...cap.i.map(i => i + foot / 3)],
  }
}

class Carver {
  private readonly cut: Cut
  private readonly out: Timber
  private readonly h: number
  private readonly u0: number
  private readonly u1: number
  private readonly shift: number
  private readonly ring: number[][]
  private readonly front: number[]
  private readonly back: number[]
  private readonly tint: THREE.Color
  private readonly dull: THREE.Color
  readonly torn: Section
  readonly most: number

  constructor(cut: Cut, out: Timber) {
    this.cut = cut
    this.out = out
    const { long, high, seed: k, end, crack } = cut,
      h = high / 2,
      t = BOARDS.thick / 2
    this.h = h
    ;[this.u0, this.u1] = plankU(k * 4 + 1)
    this.shift = noise(k + 3)
    const ring: number[][] = [],
      acrossFace = (c: number) => 0.027 + (0.946 * (this.across(c) + h - BEVEL)) / (high - 2 * BEVEL)
    for (let c = 0; c < C; c++) ring.push([this.across(c), t, 0, 1, acrossFace(c), c])
    ring.push([h, t - BEVEL, 1, 0, 1, C - 1], [h, -t + BEVEL, 1, 0, 0.92, C - 1])
    for (let c = C - 1; c >= 0; c--) ring.push([this.across(c), -t, 0, -1, acrossFace(c), c])
    ring.push([-h, -t + BEVEL, -1, 0, 0.08, 0], [-h, t - BEVEL, -1, 0, 0, 0])
    this.ring = ring
    this.tint = new THREE.Color(TINT[k % TINT.length]).multiplyScalar(0.82 + noise(k * 3 + 1) * 0.3)
    this.dull = new THREE.Color(this.tint.r * 0.75, this.tint.g * 0.7, this.tint.b * 0.6)

    const lean = jitter(k * 2.3) * 0.03,
      stump = Math.abs(crack + (end * long) / 2),
      most = 0.185 - stump,
      front = Array.from(
        { length: C },
        (_, c) =>
          crack +
          end *
            Math.min(
              most - 0.012,
              lean * (c / (C - 1) - 0.5) +
                (c % 2 ? 0.004 + 0.04 * noise(k * 3 + c) ** 2.2 : -0.004 - 0.034 * noise(k * 5 + c) ** 2),
            ),
      ),
      back = front.map((x, c) => x + end * Math.min(most - (x - crack) * end, 0.005 + 0.024 * noise(k * 7 + c * 3)))
    this.most = most
    this.front = front
    this.back = back
    this.torn = { points: WHOLE, at: j => (ring[j][1] > 0 ? front[ring[j][5]] : back[ring[j][5]]) }
  }

  rag(side: number): Section {
    const { long, seed: k, end } = this.cut,
      { ring, h } = this
    return {
      points: PLAIN,
      at: j =>
        side *
        (long / 2 +
          (ring[j][0] / h) * jitter(k * 13 + side * 3) * (side === end && k % 3 === 0 ? 0.04 : 0.008) +
          jitter(k * 19 + side * 7 + ring[j][5] * 3) * 0.004),
    }
  }

  inner(s: number): Section {
    const { long, end, crack } = this.cut
    return { points: PLAIN, at: () => mix(crack + end * 0.06, (end * long) / 2, s / (BOARDS.rings - 1)) }
  }

  piece(sections: readonly Section[], cap: number): void {
    const { out, ring, u0, u1, shift } = this
    const sets = sections.map(({ points, at }): Placed => {
      const base = out.p.length / 3
      for (const j of points) {
        const [y, z, ny, nz, u] = ring[j],
          px = at(j)
        this.put(px, y + this.wave(px), z, 0, ny, nz, this.tint, 1, KIND.wood, mix(u0, u1, u), px / 2 + shift)
      }
      return { points, base }
    })
    for (let s = 1; s < sets.length; s++) join(sets[s - 1], sets[s], out.i)
    const mid = sets.length >> 1
    if (sets.length > 2) {
      join(sets[0], sets[mid], out.far)
      join(sets[mid], sets.at(-1)!, out.far)
    } else join(sets[0], sets[1], out.far)
    const { base } = cap < 0 ? sets[0] : sets.at(-1)!,
      first = out.p.length / 3
    PLAIN.forEach((j, m) =>
      this.put(
        out.p[(base + m) * 3],
        out.p[(base + m) * 3 + 1],
        out.p[(base + m) * 3 + 2],
        cap,
        0,
        0,
        this.dull,
        1,
        KIND.wood,
        mix(u0, u1, ring[j][4]),
        shift + ring[j][1] * 2,
      ),
    )
    for (let m = 1; m < 7; m++) {
      const t = [first, first + (cap > 0 ? m + 1 : m), first + (cap > 0 ? m : m + 1)]
      out.i.push(...t)
      out.far.push(...t)
    }
  }

  tear(side: number, many: number, reach: number): void {
    const { front, back, h } = this,
      { seed: k, crack } = this.cut,
      t = BOARDS.thick / 2
    for (let c = 0; c < C - 1; c++) {
      const ya = c ? this.across(c) : -h,
        yb = c < C - 2 ? this.across(c + 1) : h
      this.face(
        side,
        [
          [front[c], ya + this.wave(front[c]), t],
          [front[c + 1], yb + this.wave(front[c + 1]), t],
          [back[c + 1], yb + this.wave(back[c + 1]), -t],
          [back[c], ya + this.wave(back[c]), -t],
        ],
        0.7 + noise(k + c * 3 + side) * 0.4,
        true,
      )
    }
    for (let s = 0; s < many; s++) {
      const y = mix(-h, h, (s + 0.25 + noise(k * 11 + s + side) * 0.5) / many),
        z = jitter(k * 9 + s) * 0.004,
        tip = [crack + side * reach * (0.6 + 0.4 * noise(k + s * 7 + side)), y + jitter(k + s * 5) * 0.012, z],
        from = crack - side * 0.03,
        w = 0.008 + noise(s + k) * 0.004
      const foot = [
        [from, y - w, z - 0.004],
        [from, y + w, z - 0.003],
        [from, y, z + 0.006],
      ]
      for (let i = 0; i < 3; i++) {
        const a = foot[i],
          b = foot[(i + 1) % 3]
        this.face(side, [a, b, tip], 0.75 + 0.25 * noise(k + s + i), false)
      }
    }
  }

  nails(done: () => void): void {
    const { out } = this,
      { seed: k, nails } = this.cut,
      t = BOARDS.thick / 2,
      nail = nailShape(),
      head = new THREE.Color(0.9, 0.88, 0.85),
      shaft = new THREE.Color(0.5, 0.5, 0.48)
    for (const [x, y] of nails) {
      const at = out.p.length / 3
      for (let j = 0; j < nail.p.length; j += 3)
        this.put(
          x + nail.p[j],
          y + nail.p[j + 2],
          t + nail.p[j + 1],
          nail.n[j],
          nail.n[j + 2],
          nail.n[j + 1],
          j < nail.foot ? shaft : head,
          j < nail.foot ? 0.4 : 1,
          j < nail.foot ? KIND.plain : KIND.steel,
          k * 0.1 + nail.uv[(j / 3) * 2],
          nail.uv[(j / 3) * 2 + 1],
        )
      for (let j = 0; j < nail.i.length; j += 3) out.i.push(at + nail.i[j], at + nail.i[j + 2], at + nail.i[j + 1])
      done()
    }
  }

  private across(c: number): number {
    const { h } = this
    return mix(-h + BEVEL, h - BEVEL, (c + (c > 0 && c < C - 1 ? jitter(this.cut.seed * 17 + c) * 0.36 : 0)) / (C - 1))
  }

  private wave(x: number): number {
    return Math.sin(x * 5 + this.cut.seed) * 0.003
  }

  private face(side: number, P: number[][], shade: number, far: boolean): void {
    const { out, u0, u1, shift } = this,
      a = v.set(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]),
      b = n.set(P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]),
      m = a.cross(b).normalize(),
      turned = m.x * side < 0
    if (turned) m.negate()
    const c = new THREE.Color(RAW[0] * shade, RAW[1] * shade, RAW[2] * shade),
      id = P.map(p =>
        this.put(
          p[0],
          p[1],
          p[2],
          m.x,
          m.y,
          m.z,
          c,
          1,
          KIND.wood,
          mix(u0, u1, 0.2 + 0.6 * (p[1] / this.cut.high + 0.5)) + p[2] * 0.4,
          p[0] / 2 + shift + 0.3,
        ),
      )
    for (let i = 2; i < id.length; i++) {
      const t = turned ? [id[0], id[i], id[i - 1]] : [id[0], id[i - 1], id[i]]
      out.i.push(...t)
      if (far) out.far.push(...t)
    }
  }

  private put(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: THREE.Color,
    a: number,
    kind: number,
    u: number,
    w: number,
  ): number {
    const { out } = this
    out.p.push(x, y, z)
    out.n.push(nx, ny, nz)
    out.uv.push(u, w)
    out.c.push(c.r, c.g, c.b, a)
    out.k.push(kind)
    return out.p.length / 3 - 1
  }
}

export function plankShape(cut: Cut, out: Timber): number[] {
  const carver = new Carver(cut, out),
    { torn, most } = carver,
    { end } = cut,
    start = out.p.length / 3,
    marks: number[] = [],
    mark = () => {
      marks.push(out.p.length / 3 - start)
    }
  carver.piece(end > 0 ? [carver.rag(-end), torn] : [torn, carver.rag(-end)], -end)
  mark()
  carver.tear(end, 2, most)
  mark()
  const all = [torn, ...Array.from({ length: BOARDS.rings - 2 }, (_, s) => carver.inner(s + 1)), carver.rag(end)]
  carver.piece(end > 0 ? all : all.reverse(), end)
  mark()
  carver.tear(-end, 3, 0.1)
  mark()
  carver.nails(mark)
  return [marks[0], marks[1], marks[2], marks[3], marks[5], marks[7]]
}
