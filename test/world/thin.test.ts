import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { describe, expect, it } from 'vitest'

const open = (path: string) => {
  const raw = readFileSync(path),
    file = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
    head = new Uint32Array(file, 0, 1)[0]!
  return { raw, file, info: JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))), base: 4 + head }
}
const whole = open('public/world/cannery.bin'),
  thin = open('public/world/rooms-thin.bin')
interface Room {
  name: string
  props: boolean
  vertices: number
  triangles: number
  short: boolean
  index: number
  p: number
  d: number
}
const rooms = (whole.info.meshes as Room[])
  .filter(m => !/door|glass/.test(m.name))
  .map(m => ({
    m,
    name: m.name + (m.props ? ' scans' : ''),
    places: new Float32Array(whole.file.slice(whole.base + m.p, whole.base + m.p + m.vertices * 12)),
    data: new Uint8Array(whole.file, whole.base + m.d, m.vertices * 4),
    list: m.short
      ? new Uint16Array(whole.file.slice(whole.base + m.index, whole.base + m.index + m.triangles * 6))
      : new Uint32Array(whole.file.slice(whole.base + m.index, whole.base + m.index + m.triangles * 12)),
    less:
      (thin.info.meshes as { name: string; props: boolean; levels: [number, number][] }[])
        .find(q => q.name === m.name && q.props === m.props)
        ?.levels.map(([at, n]) => new Uint32Array(thin.file, thin.base + at * 4, n * 3)) ?? [],
  }))

describe('the thinned rooms', () => {
  it('were made from the building that is there: after a bake run tools/world/thin.ts', () => {
    expect(thin.info.of).toBe(createHash('sha256').update(whole.raw).digest('hex').slice(0, 16))
    expect(rooms.filter(r => r.less.length !== 2).map(r => r.name)).toEqual([])
  })
  it('use only corners of their room, and have far fewer triangles', () => {
    const sum = [0, 0, 0]
    for (const r of rooms) {
      sum[0]! += r.list.length
      r.less.forEach((l, i) => {
        sum[i + 1]! += l.length
        expect(l.length % 3).toBe(0)
        expect(
          l.reduce((a, v) => Math.max(a, v), 0),
          r.name,
        ).toBeLessThan(r.m.vertices)
        expect(l.length, r.name).toBeLessThanOrEqual(r.list.length)
      })
    }
    expect(sum[1]! / sum[0]!).toBeLessThan(0.6)
    expect(sum[2]! / sum[0]!).toBeLessThan(0.28)
  })
  it('have every triangle that glows', () => {
    const key = (l: ArrayLike<number>, i: number) => [l[i]!, l[i + 1]!, l[i + 2]!].sort((a, b) => a - b).join(' ')
    let many = 0
    for (const r of rooms) {
      const glows: string[] = []
      for (let i = 0; i < r.list.length; i += 3)
        if ([0, 1, 2].some(c => r.data[r.list[i + c]! * 4 + 3]! > 0)) glows.push(key(r.list, i))
      many += glows.length
      for (const l of r.less) {
        const has = new Set<string>()
        for (let i = 0; i < l.length; i += 3) has.add(key(l, i))
        expect(
          glows.filter(g => !has.has(g)),
          r.name,
        ).toEqual([])
      }
    }
    expect(many).toBeGreaterThan(1000)
  })
  it('stay where the whole ones are', () => {
    const p = new THREE.Vector3(),
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      told: string[] = [] // in millimetres: half of all places, 90 and 99 of 100, and the furthest
    for (const r of rooms)
      r.less.forEach((l, i) => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(r.places, 3))
        g.setIndex(new THREE.BufferAttribute(l.slice(), 1))
        const tree = new MeshBVH(g),
          off: number[] = []
        for (let t = 0; t < r.list.length; t += 3 * 29) {
          p.fromArray(r.places, r.list[t]! * 3)
            .add(a.fromArray(r.places, r.list[t + 1]! * 3))
            .add(b.fromArray(r.places, r.list[t + 2]! * 3))
            .divideScalar(3)
          off.push(tree.closestPointToPoint(p)!.distance)
        }
        off.sort((x, y) => x - y)
        const at = (k: number) => off[Math.min(off.length - 1, Math.floor(off.length * k))]! * 1000
        // Far away nothing moves by two centimetres. In a puddle thin rods, cords and papers are gone, so the furthest says nothing there.
        if (i ? at(0.5) > 10 || at(0.9) > 50 : at(0.99) > 15 || at(1) > 20)
          told.push(`${r.name} ${i}: ${[0.5, 0.9, 0.99, 1].map(k => at(k).toFixed(1)).join(' ')}`)
      })
    expect(told).toEqual([])
  })
})
