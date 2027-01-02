import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { forPhone } from '../src/core/phone.ts'
import { openGlb } from '../tools/gltf.ts'

const copies = ['weapons', 'zombies'].flatMap(part =>
  readdirSync(`public/${part}/phone`).map(name => ({ part, name, path: `${part}/${name}` })),
)

afterEach(() => {
  vi.unstubAllGlobals()
})

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

describe('the models for phones', () => {
  it('are the same models with smaller pictures', () => {
    expect(copies.length).toBeGreaterThan(10)
    for (const { part, name, path } of copies) {
      const whole = readFileSync(`public/${path}`),
        light = readFileSync(`public/${part}/phone/${name}`),
        was = openGlb(whole).g,
        now = openGlb(light).g
      expect(now.nodes, path).toEqual(plain(was.nodes))
      expect(now.meshes, path).toEqual(plain(was.meshes))
      expect(now.accessors, path).toEqual(plain(was.accessors))
      expect(
        now.images?.map(i => i.name),
        path,
      ).toEqual(was.images?.map(i => i.name))
      expect(light.length, path).toBeLessThan(whole.length * 0.8)
    }
  })
  it('keep the shapes to the byte', () => {
    for (const { part, name, path } of copies) {
      const was = openGlb(readFileSync(`public/${path}`)),
        now = openGlb(readFileSync(`public/${part}/phone/${name}`)),
        pictures = new Set(was.g.images?.map(i => i.bufferView))
      for (const [i, view] of was.g.bufferViews.entries()) {
        if (pictures.has(i)) continue
        const packed = view.extensions?.EXT_meshopt_compression,
          other = now.g.bufferViews[i].extensions?.EXT_meshopt_compression
        const cut = (glb: typeof was, from = 0, long = 0) =>
          glb.file.subarray(glb.start + from, glb.start + from + long)
        const same = packed
          ? cut(was, packed.byteOffset, packed.byteLength).equals(cut(now, other?.byteOffset, other?.byteLength))
          : was.bytes(i).equals(now.bytes(i))
        expect(same, `${path} ${i}`).toBe(true)
      }
    }
  })
  it('hold whole pictures', () => {
    for (const { part, name, path } of copies) {
      const { g, bytes } = openGlb(readFileSync(`public/${part}/phone/${name}`))
      for (const { bufferView } of g.images ?? []) {
        const data = bytes(bufferView)
        if (data.toString('latin1', 0, 4) !== 'RIFF') continue
        expect(data.toString('latin1', 8, 12), path).toBe('WEBP')
        expect(data.readUInt32LE(4) + 8, path).toBe(data.length)
      }
    }
  })
  it('are asked for by touch devices only, and only where there is one', () => {
    const files = { 'weapons/smg.glb': 9, 'weapons/phone/smg.glb': 3, 'weapons/knife.glb': 1 }
    expect(forPhone('weapons/smg.glb', files)).toBe('weapons/smg.glb')
    vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q === '(pointer: coarse)' }) })
    expect(forPhone('weapons/smg.glb', files)).toBe('weapons/phone/smg.glb')
    expect(forPhone('weapons/knife.glb', files)).toBe('weapons/knife.glb')
    expect(forPhone('world/cannery.bin', { 'world/phone/cannery.bin': 1 })).toBe('world/cannery.bin')
  })
})
