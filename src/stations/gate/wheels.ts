import { mix, type Geo, type V3 } from '../build.ts'
import { GATE, wheel } from '../machine.ts'

export const HUB = { x: 1.473, r: 0.166, rim: 0.142, thick: 0.007, parts: 10 }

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

export function cog(teeth: number, thick: number): Geo {
  const r = wheel(teeth),
    out: [number, number][] = []
  for (let i = 0; i < teeth; i++)
    for (const [f, k] of [
      [-0.5, r - GATE.chain.roller],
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
