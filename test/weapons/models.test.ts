// What tools/weapons/build.py and the workshop in tools/weapons/models/ made: every part and mark that the code moves or looks for, the maps, and the budget. See docs/GUNS.md.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { loadModels } from '../../src/weapons/models.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { FROM, only, TO } from '../../tools/weapons/knife-hand.ts'
import { budgets } from '../../tools/size.ts'
import { gltf } from './files.ts'

interface Gltf {
  nodes: { name: string; mesh?: number; children?: number[]; translation?: number[] }[]
  meshes: { primitives: { indices: number; material: number; attributes: Record<string, number> }[] }[]
  accessors: { count: number }[]
  bufferViews: { byteOffset?: number; byteLength: number }[]
  images: { bufferView: number; mimeType: string }[]
  materials: {
    normalTexture?: object
    occlusionTexture?: object
    pbrMetallicRoughness: { baseColorTexture?: object; metallicRoughnessTexture?: object }
  }[]
}
const path = (id: string) => `public/weapons/${id}.glb`
function read(id: string, from = path(id)) {
  const b = readFileSync(from),
    long = b.readUInt32LE(12),
    json = JSON.parse(b.toString('utf8', 20, 20 + long)) as Gltf,
    bin = b.subarray(20 + long + 8)
  const faces = (mesh: number) =>
    json.meshes[mesh].primitives.reduce((n, p) => n + json.accessors[p.indices].count / 3, 0)
  /** Width and height out of the header of a WebP picture. */
  const sizes = json.images.map(i => {
    const v = json.bufferViews[i.bufferView],
      w = bin.subarray(v.byteOffset ?? 0),
      kind = w.toString('latin1', 12, 16)
    if (kind === 'VP8X') return [w.readUIntLE(24, 3) + 1, w.readUIntLE(27, 3) + 1]
    if (kind === 'VP8 ') return [w.readUInt16LE(26) & 0x3fff, w.readUInt16LE(28) & 0x3fff]
    const n = w.readUInt32LE(21)
    return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]
  })
  return {
    json,
    sizes,
    names: json.nodes.map(n => n.name),
    faces: json.nodes.reduce((n, o) => n + (o.mesh === undefined ? 0 : faces(o.mesh)), 0),
    of: (name: string) => {
      const n = json.nodes.find(o => o.name === name)!
      return n.mesh === undefined
        ? (n.children ?? []).reduce((s, c) => s + faces(json.nodes[c].mesh!), 0)
        : faces(n.mesh)
    },
  }
}
const MOVING: Record<string, string[]> = {
  sidearm: ['bolt', 'mag'],
  pump: ['pump', 'lever', 'shell'],
  carbine: ['bolt', 'mag'],
  smg: ['bolt', 'mag'],
  lever: ['lever', 'hammer', 'shell'],
  lmg: ['bolt', 'mag', 'cover'],
  harpoon: ['round', 'bolt'],
  flare: ['barrel', 'shell', 'hammer'],
}
/** These come from the workshop: maps of 2048 and a budget of their own. */
const REAL = ['sidearm', 'smg', 'lever', 'harpoon', 'flare', 'pump', 'carbine', 'lmg']

describe('the modelled guns', () => {
  const hands = read('hands', FROM)
  for (const id of Object.keys(GUNS))
    it(`${id} has its parts, its marks, three maps and fits the budget`, () => {
      const g = read(id)
      for (const name of ['gun', 'body', 'sight', 'muzzle', ...(GUNS[id].feel.flight ? [] : ['eject']), ...MOVING[id]])
        expect(g.names, name).toContain(name)
      expect(g.json.materials).toHaveLength(1)
      const m = g.json.materials[0]
      expect(
        m.normalTexture &&
          m.occlusionTexture &&
          m.pbrMetallicRoughness.baseColorTexture &&
          m.pbrMetallicRoughness.metallicRoughnessTexture,
      ).toBeTruthy()
      const wide = REAL.includes(id) ? 2048 : 1024
      expect(g.sizes).toEqual([
        [wide, wide],
        [wide, wide],
        [wide, wide],
      ])
      if (wide === 2048) {
        expect(g.faces).toBeLessThan(45000)
        expect(statSync(path(id)).size / 1e6).toBeLessThan(2)
      }
      expect(hands.names).toContain(`${id}_left`)
      expect(hands.names).toContain(`${id}_right`)
      expect(g.faces + hands.of(`${id}_left`) + hands.of(`${id}_right`), 'the gun and both hands').toBeLessThan(
        wide === 2048 ? 60000 : 25000,
      )
    })
  for (const [id, parts] of [
    ['machete', []],
    ['cleaver', []],
    ['saw', ['lever', 'chain', 'tie', 'cut']],
  ] as const)
    it(`${id} has its parts, its marks, three maps and fits the budget`, () => {
      const g = read(id)
      for (const name of ['gun', 'body', 'sight', 'muzzle', 'eject', ...parts]) expect(g.names, name).toContain(name)
      expect(g.json.materials).toHaveLength(1)
      expect(g.sizes).toEqual([
        [2048, 2048],
        [2048, 2048],
        [2048, 2048],
      ])
      expect(g.faces).toBeLessThan(45000)
      expect(statSync(path(id)).size / 1e6).toBeLessThan(id === 'cleaver' ? 12.1 : 2)
    })
  it('the hands leave the sights free, and light falls on them the right way round', () => {
    const file = readFileSync(FROM),
      g = hands.json as Gltf & {
        accessors: { count: number; bufferView: number; componentType: number }[]
        bufferViews: { byteStride?: number }[]
        extensionsRequired: string[]
      },
      start = 28 + file.readUInt32LE(12)
    expect(file.length / 1e6).toBeLessThan(6)
    expect(g.extensionsRequired).toContain('KHR_mesh_quantization')
    for (const n of g.nodes) {
      if (n.mesh === undefined) continue
      const [id, grip] = n.name.split('_'),
        gun = id === 'knife' ? null : read(id).json,
        sight = gun?.nodes.find(o => o.name === 'sight')!.translation,
        [x0, y0, z0] = n.translation ?? [0, 0, 0]
      const glove = g.meshes[n.mesh].primitives[0],
        P = g.accessors[glove.attributes.POSITION],
        N = g.accessors[glove.attributes.NORMAL],
        I = g.accessors[glove.indices],
        from = (a: { bufferView: number }) => start + (g.bufferViews[a.bufferView].byteOffset ?? 0)
      const at = (i: number) =>
          new THREE.Vector3(
            ...([0, 4, 8].map(o => file.readFloatLE(from(P) + i * 12 + o)) as [number, number, number]),
          ),
        out = (i: number) =>
          new THREE.Vector3(
            ...([0, 1, 2].map(o => file.readInt8(from(N) + i * 4 + o) / 127) as [number, number, number]),
          )
      expect(N.componentType, n.name).toBe(5120)
      let inTheWay = 0,
        wrong = 0,
        dull = 0
      for (let i = 0; i < P.count; i++) {
        const p = at(i)
        if (Math.abs(out(i).length() - 1) > 0.02) dull++
        if (sight && grip !== 'pinch' && Math.abs(p.x + x0) < 0.006 && p.y + y0 > sight[1] - 0.001 && p.z + z0 < 0.25)
          inTheWay++
      }
      for (let i = 0; i < I.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => file.readUInt16LE(from(I) + (i + k) * 2)),
          p = at(a),
          face = at(b).sub(p).cross(at(c).sub(p))
        if (face.dot(out(a).add(out(b)).add(out(c))) < 0) wrong++
      }
      expect(inTheWay, `${n.name} in front of the sights`).toBe(0)
      expect(dull, `${n.name} without a direction`).toBe(0)
      expect(wrong / (I.count / 3), `${n.name} inside out`).toBeLessThan(0.01)
    }
  })
  it('only the hand with the knife is shipped, with every byte it had, since the arms hold every gun', () => {
    for (const id of Object.keys(GUNS)) expect(id in HELDS, `${id} is held by the arms`).toBe(true)
    const all = readFileSync(FROM),
      one = readFileSync(TO)
    expect(TO).toBe(path('hands'))
    expect(one.equals(only(all, 'knife_hand')), 'run node tools/weapons/knife-hand.ts').toBe(true)
    interface File {
      nodes: { name: string; mesh: number; extras: object }[]
      meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]
      accessors: { bufferView: number; count: number }[]
      bufferViews: { byteOffset?: number; byteLength: number }[]
      images: { bufferView: number; name: string }[]
      materials: object[]
      textures: object[]
    }
    const open = (b: Buffer) => {
      const long = b.readUInt32LE(12),
        g = JSON.parse(b.toString('utf8', 20, 20 + long)) as File,
        bin = b.subarray(28 + long)
      return {
        g,
        bytes: (v: number) => {
          const { byteOffset = 0, byteLength } = g.bufferViews[v]
          return bin.subarray(byteOffset, byteOffset + byteLength)
        },
      }
    }
    const a = open(all),
      b = open(one),
      was = a.g.nodes.find(n => n.name === 'knife_hand')!,
      is = b.g.nodes[0]
    expect(b.g.nodes).toHaveLength(1)
    expect(is.name).toBe('knife_hand')
    expect(is.extras).toEqual(was.extras)
    expect(b.g.materials).toEqual(a.g.materials)
    expect(b.g.textures).toEqual(a.g.textures)
    expect(b.g.images.map(i => i.name)).toEqual(a.g.images.map(i => i.name))
    b.g.images.forEach((i, k) =>
      expect(b.bytes(i.bufferView).equals(a.bytes(a.g.images[k].bufferView)), i.name).toBe(true),
    )
    b.g.meshes[is.mesh].primitives.forEach((p, k) => {
      const q = a.g.meshes[was.mesh].primitives[k],
        same = (x: number, y: number, what: string) =>
          expect(b.bytes(b.g.accessors[x].bufferView).equals(a.bytes(a.g.accessors[y].bufferView)), what).toBe(true)
      expect(p.material).toBe(q.material)
      same(p.indices, q.indices, 'faces')
      expect(Object.keys(p.attributes)).toEqual(Object.keys(q.attributes))
      for (const name in p.attributes) same(p.attributes[name], q.attributes[name], name)
    })
  })
  it('keeps the original eight guns, knife and knife hand within their raw file limits', () => {
    const size = (id: string) => {
      expect(existsSync(path(id)), id).toBe(true)
      return statSync(path(id)).size / 1e6
    }
    const guns = Object.keys(GUNS).reduce((n, id) => n + size(id), 0),
      rest = size('knife') + size('hands')
    expect(guns, 'the guns').toBeLessThan(14.5)
    expect(rest, 'knife and hands').toBeLessThan(1.5)
    expect(guns + rest, 'all ten together').toBeLessThan(15)
  })
  it('fits the knife, original blades and all boards in the base budget', () => {
    const allowed = budgets(readFileSync('docs/DESIGN.md', 'utf8')) as Map<string, number>
    const limit = allowed.get('Knife and the rest of the weapons')!
    // Match the production packer in vite.config.ts, including its 10% threshold.
    const packed = ['knife', 'machete', 'saw', 'boards'].reduce((sum, id) => {
      const file = readFileSync(path(id)),
        small = gzipSync(file, { level: 9 })
      return sum + (small.length > file.length * 0.9 ? file.length : small.length)
    }, 0)
    expect(packed).toBeLessThanOrEqual(limit * 1e6)
  })
  it('a file that does not come leaves the stand-in, and the others are used', async () => {
    const scene = new THREE.Group(),
      gun = new THREE.Group()
    gun.name = 'gun'
    gun.userData.made = true
    scene.add(gun)
    const ctx = {
      assets: {
        gltf: async (p: string) => {
          if (p === 'weapons/pump.glb') return { scene, animations: [] }
          if (p === 'weapons/smg.glb') throw new Error('404')
          return gltf(p)
        },
      },
    } as unknown as Ctx
    const made = await loadModels(ctx, ['pump', 'smg']),
      pump = made.gun('pump')
    expect(pump.userData.made).toBe(true)
    for (const name of ['left', 'right', 'pinch']) expect(pump.getObjectByName(name)).toBeUndefined()
    expect(made.gun('smg').getObjectByName('mag')).toBeDefined()
    expect(made.knife().getObjectByName('hand')).toBeDefined()
  })
})
