import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BONES } from '../../src/zombies/motion.ts'
import { LOOKS, OUTFITS, PIECE, PIECES } from '../../src/zombies/outfits.ts'
import { COVERED } from '../../src/zombies/view.ts'
import { files, stage } from './stage.ts'

interface Gltf {
  meshes: { name: string; primitives: { attributes: { NORMAL: number; _PART: number }; indices: number }[] }[]
  accessors: { bufferView: number; count: number; componentType: number; type: string }[]
  bufferViews: { byteOffset: number; byteStride?: number }[]
}
const file = readFileSync(new URL('../../public/zombies/bodies.glb', import.meta.url)),
  n = file.readUInt32LE(12),
  g = JSON.parse(file.toString('utf8', 20, 20 + n)) as Gltf,
  start = 28 + n
const names = Object.keys(PIECE) as (keyof typeof PIECE)[]
/** How many triangles each piece of a mesh has, and how many hang between two pieces. */
function count(name: string) {
  const p = g.meshes.find(m => m.name === name)!.primitives[0],
    a = g.accessors[p.attributes._PART],
    I = g.accessors[p.indices],
    from = start + g.bufferViews[a.bufferView].byteOffset,
    at = start + g.bufferViews[I.bufferView].byteOffset,
    all = new Array<number>(PIECES).fill(0)
  let between = 0
  expect(a.componentType).toBe(5120)
  expect(a.type).toBe('VEC4')
  expect(a.bufferView).toBe(g.accessors[p.attributes.NORMAL].bufferView) // the same bytes, not one more to download
  const of = (i: number) => file.readInt8(from + file.readUInt16LE(at + i * 2) * 4 + 3)
  for (let i = 0; i < I.count; i += 3) {
    const q = of(i)
    if (q < 0 || q >= PIECES) throw new Error(`piece ${q}`)
    all[q]++
    if (of(i + 1) !== q || of(i + 2) !== q) between++
  }
  return { all, between }
}

describe('the clothes of the copies', () => {
  it.each(files().rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: every piece that is dyed or missing is there at every distance, and comes off whole',
    (_n, b) => {
      for (let l = 0; l < 3; l++) {
        const { all, between } = count(`body${b}_${l}`)
        expect(between).toBe(0)
        for (const [k, o] of OUTFITS[b].entries())
          for (const p of names) {
            const c = o.texels.subarray(PIECE[p] * 4, PIECE[p] * 4 + 4)
            if (p !== 'rest' && (c[3] > 0 || o.off.includes(p)))
              expect(all[PIECE[p]], `outfit ${k}, ${p}, level ${l}`).toBeGreaterThan(0)
            expect(c[3] < 0).toBe(o.off.includes(p))
          }
      }
    },
  )

  it('no two outfits of a body are alike, and nobody is built so that a joint shows', () => {
    for (const list of OUTFITS) {
      expect(list.length).toBe(LOOKS)
      expect(new Set(list.map(o => o.texels.join())).size).toBe(LOOKS)
      for (const o of list) {
        expect(o.build.length).toBe(BONES)
        for (const k of o.build) {
          expect(k).toBeGreaterThan(0.85)
          expect(k).toBeLessThan(1.15)
        }
        expect(o.off).not.toContain('rest')
        expect(o.off).not.toContain('main')
      }
    }
  })

  it('of 24 at once no two of the same body wear the same, stand the same or are as tall', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = stage({ seed }),
        at = s.ctx.world.windows
      for (let i = 0; i < 24; i++)
        expect(s.sim.spawn(at[i % at.length], { health: 100, gait: 'walk', damage: 1 })).not.toBeNull()
      for (let b = 0; b < 6; b++) {
        const same = s.sim.list.filter(z => z.body === b)
        expect(same.length).toBe(4)
        expect(new Set(same.map(z => z.outfit)).size).toBe(4)
        expect(new Set(same.map(z => z.wrong)).size).toBe(4)
        expect(new Set(same.map(z => z.size)).size).toBe(4)
      }
    }
  })

  it('three still has the line that gives way where a hat is gone', () => {
    expect(THREE.ShaderChunk.aomap_fragment.split(COVERED).length).toBe(2)
  })
})
