import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BONES } from '../../src/zombies/bones.ts'
import { OUTFITS, PIECE, PIECES } from '../../src/zombies/outfits.ts'
import { CLOSEST } from '../../src/zombies/view/closest.ts'
import { files } from './stage.ts'

interface Gltf {
  meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number; material?: number }[] }[]
  accessors: { bufferView: number; count: number; componentType: number }[]
  bufferViews: { byteOffset: number }[]
  materials: Record<string, unknown>[]
  images: unknown[]
}

const open = (name: string) => {
  const file = readFileSync(`public/zombies/${name}`),
    n = file.readUInt32LE(12)
  return { file, g: JSON.parse(file.toString('utf8', 20, 20 + n)) as Gltf, start: 28 + n }
}

const whole = open('bodies.glb'),
  close = open('close.glb'),
  names = Object.keys(PIECE) as (keyof typeof PIECE)[]

function mesh({ file, g, start }: typeof close, name: string) {
  const p = g.meshes.find(m => m.name === name)!.primitives[0],
    from = (k: number) => start + g.bufferViews[g.accessors[k].bufferView].byteOffset,
    P = from(p.attributes.POSITION),
    N = from(p.attributes.NORMAL),
    J = from(p.attributes.JOINTS_0),
    K = from(p.attributes.WEIGHTS_0),
    I = from(p.indices)
  return {
    count: g.accessors[p.attributes.POSITION].count,
    material: p.material,
    corners: Array.from({ length: g.accessors[p.indices].count }, (_, i) => file.readUInt16LE(I + i * 2)),
    at: (i: number) => [0, 4, 8].map(o => Math.round(file.readFloatLE(P + i * 12 + o) * 1e5)).join(),
    piece: (i: number) => file.readInt8(N + i * 4 + 3),
    normal: (i: number) => [0, 1, 2].map(o => file.readInt8(N + i * 4 + o)),
    bones: (i: number) => {
      const w = new Array<number>(BONES).fill(0)
      for (let k = 0; k < 4; k++) w[file.readUInt8(J + i * 4 + k)] += file.readUInt8(K + i * 4 + k)
      return w
    },
  }
}

function rim(m: ReturnType<typeof mesh>) {
  const first = new Map<string, number>(),
    edges = new Map<string, number>()
  for (let i = 0; i < m.count; i++) if (!first.has(m.at(i))) first.set(m.at(i), i)
  for (let i = 0; i < m.corners.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const e = [m.at(m.corners[i + k]), m.at(m.corners[i + ((k + 1) % 3)])].sort().join(' ')
      edges.set(e, (edges.get(e) ?? 0) + 1)
    }
  return { first, open: [...edges].filter(e => e[1] === 1).map(e => e[0]) }
}

describe('the close version', () => {
  it('has a head with hands and a rest for every body, is small to load and has its row in ASSETS.md', () => {
    const { bodies } = files().rig
    expect(close.g.meshes.map(m => m.name)).toEqual(bodies.flatMap((_, b) => [`close${b}_near`, `close${b}_far`]))
    expect(close.g.materials).toHaveLength(bodies.length)
    expect(close.g.images).toHaveLength(bodies.length * 3)
    expect(statSync('public/zombies/close.glb').size).toBeLessThan(9e6)
    expect(readFileSync('ASSETS.md', 'utf8')).toContain('public/zombies/close.glb')
    let more = 0
    for (const b of bodies.keys()) {
      const near = mesh(close, `close${b}_near`),
        far = mesh(close, `close${b}_far`)
      expect(near.material).toBe(b)
      expect(far.material).toBeUndefined()
      more = Math.max(more, (near.corners.length + far.corners.length) / 3 - 10000)
    }
    expect(more * CLOSEST.most).toBeLessThan(105000)
  })

  it.each(files().rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: head and hands sit on the rest without a gap, a step in the light or a joint that opens',
    (_n, b) => {
      const near = mesh(close, `close${b}_near`),
        far = mesh(close, `close${b}_far`),
        A = rim(near),
        B = rim(far),
        both = [...A.first.keys()].filter(k => B.first.has(k)),
        cut = new Set(both),
        along = (list: string[]) => list.filter(e => e.split(' ').every(p => cut.has(p))).sort()
      expect(both.length).toBeGreaterThan(80)
      expect(along(B.open).length).toBeGreaterThan(60)
      const alone = along(A.open).filter(e => !B.open.includes(e))
      expect(along(B.open).filter(e => !A.open.includes(e))).toEqual([])
      expect(alone.length).toBeLessThanOrEqual(b === 4 ? 2 : 0)
      for (const k of both) {
        const i = A.first.get(k)!,
          j = B.first.get(k)!,
          v = near.bones(i),
          w = far.bones(j)
        for (let q = 0; q < BONES; q++) expect(Math.abs(v[q] - w[q])).toBeLessThanOrEqual(2)
      }

      const lit = new Map<string, number[][]>()
      for (let i = 0; i < near.count; i++)
        if (cut.has(near.at(i))) lit.set(near.at(i), [...(lit.get(near.at(i)) ?? []), near.normal(i)])
      let off = 0
      for (let j = 0; j < far.count; j++)
        if (cut.has(far.at(j))) {
          const n = far.normal(j)
          if (!lit.get(far.at(j))!.some(m => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.96 * 127 * 127)) off++
        }
      expect(off).toBeLessThan(both.length * 0.1)
    },
  )

  it.each(files().rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: it wears what the others wear, and what an outfit takes away comes off whole',
    (_n, b) => {
      const count = (list: ReturnType<typeof mesh>[]) => {
        const all = new Array<number>(PIECES).fill(0)
        for (const m of list)
          for (let i = 0; i < m.corners.length; i += 3) {
            const q = m.piece(m.corners[i])
            expect(m.piece(m.corners[i + 1])).toBe(q)
            expect(m.piece(m.corners[i + 2])).toBe(q)
            all[q]++
          }
        return all.map(n => n > 0)
      }
      const all = count([mesh(close, `close${b}_near`), mesh(close, `close${b}_far`)])
      expect(all).toEqual(count([mesh(whole, `body${b}_0`)]))
      for (const o of OUTFITS[b]) for (const p of names) if (o.off.includes(p)) expect(all[PIECE[p]]).toBe(true)
    },
  )
})

it('every point of every version has a normal: one without a length is not a number in the shader, and the wet floor spreads that over the picture', () => {
  const { file, g, start } = whole
  expect(g.meshes.length).toBe(18)
  for (const m of g.meshes) {
    const a = g.accessors[m.primitives[0].attributes.NORMAL],
      from = start + g.bufferViews[a.bufferView].byteOffset
    let short = 0
    expect(a.componentType).toBe(5120)
    for (let i = 0; i < a.count; i++)
      if (
        Math.hypot(file.readInt8(from + i * 4), file.readInt8(from + i * 4 + 1), file.readInt8(from + i * 4 + 2)) <
        0.9 * 127
      )
        short++
    expect(short, m.name).toBe(0)
  }
})
