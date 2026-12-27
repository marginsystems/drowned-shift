// What tools/weapons/build.py and the workshop in tools/weapons/models/ made: every part and mark that the code moves or looks for, the maps, and the budget. See docs/GUNS.md.
import { existsSync, readFileSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { loadModels } from '../../src/weapons/models.ts'
import { GUNS } from '../../src/weapons/table.ts'

interface Gltf {
  nodes: { name: string; mesh?: number; children?: number[]; translation?: number[] }[]
  meshes: { primitives: { indices: number; material: number; attributes: Record<string, number> }[] }[]
  accessors: { count: number }[]; bufferViews: { byteOffset?: number; byteLength: number }[]; images: { bufferView: number; mimeType: string }[]
  materials: { normalTexture?: object; occlusionTexture?: object; pbrMetallicRoughness: { baseColorTexture?: object; metallicRoughnessTexture?: object } }[]
}
const path = (id: string) => `public/weapons/${id}.glb`
function read(id: string) {
  const b = readFileSync(path(id)), long = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + long)) as Gltf, bin = b.subarray(20 + long + 8)
  const faces = (mesh: number) => json.meshes[mesh].primitives.reduce((n, p) => n + json.accessors[p.indices].count / 3, 0)
  /** Width and height out of the header of a WebP picture. */
  const sizes = json.images.map(i => {
    const v = json.bufferViews[i.bufferView], w = bin.subarray(v.byteOffset ?? 0), kind = w.toString('latin1', 12, 16)
    if (kind === 'VP8X') return [w.readUIntLE(24, 3) + 1, w.readUIntLE(27, 3) + 1]
    if (kind === 'VP8 ') return [w.readUInt16LE(26) & 0x3fff, w.readUInt16LE(28) & 0x3fff]
    const n = w.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]
  })
  return { json, sizes, names: json.nodes.map(n => n.name), faces: json.nodes.reduce((n, o) => n + (o.mesh === undefined ? 0 : faces(o.mesh)), 0), of: (name: string) => { const n = json.nodes.find(o => o.name === name)!; return n.mesh === undefined ? (n.children ?? []).reduce((s, c) => s + faces(json.nodes[c].mesh!), 0) : faces(n.mesh) } }
}
const MOVING: Record<string, string[]> = { sidearm: ['bolt', 'mag'], pump: ['pump', 'shell'], carbine: ['bolt', 'mag'], smg: ['bolt', 'mag'], lever: ['lever', 'hammer', 'shell'], lmg: ['bolt', 'mag', 'cover'], harpoon: ['round', 'bolt'], flare: ['barrel', 'shell', 'hammer'] }
/** These come from the workshop: maps of 2048 and a budget of their own. */
const REAL = ['sidearm', 'smg', 'lever', 'harpoon', 'flare', 'pump', 'carbine', 'lmg']

describe('the modelled guns', () => {
  const hands = read('hands')
  for (const id of Object.keys(GUNS)) it(`${id} has its parts, its marks, three maps and fits the budget`, () => {
    const g = read(id)
    for (const name of ['gun', 'body', 'sight', 'muzzle', ...(GUNS[id].feel.flight ? [] : ['eject']), ...MOVING[id]]) expect(g.names, name).toContain(name)
    expect(g.json.materials).toHaveLength(1)
    const m = g.json.materials[0]; expect(m.normalTexture && m.occlusionTexture && m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture).toBeTruthy()
    const wide = REAL.includes(id) ? 2048 : 1024; expect(g.sizes).toEqual([[wide, wide], [wide, wide], [wide, wide]])
    if (wide === 2048) { expect(g.faces).toBeLessThan(45000); expect(statSync(path(id)).size / 1e6).toBeLessThan(2) }
    expect(hands.names).toContain(`${id}_left`); expect(hands.names).toContain(`${id}_right`)
    expect(g.faces + hands.of(`${id}_left`) + hands.of(`${id}_right`), 'the gun and both hands').toBeLessThan(wide === 2048 ? 60000 : 25000)
  })
  it('the hands leave the sights free, and light falls on them the right way round', () => {
    const file = readFileSync(path('hands')), g = hands.json as Gltf & { accessors: { count: number; bufferView: number; componentType: number }[]; bufferViews: { byteStride?: number }[]; extensionsRequired: string[] }, start = 28 + file.readUInt32LE(12)
    expect(file.length / 1e6).toBeLessThan(6); expect(g.extensionsRequired).toContain('KHR_mesh_quantization')
    for (const n of g.nodes) {
      if (n.mesh === undefined) continue
      const [id, grip] = n.name.split('_'), gun = id === 'knife' ? null : read(id).json, sight = gun?.nodes.find(o => o.name === 'sight')!.translation, [x0, y0, z0] = n.translation ?? [0, 0, 0]
      const glove = g.meshes[n.mesh].primitives[0], P = g.accessors[glove.attributes.POSITION], N = g.accessors[glove.attributes.NORMAL], I = g.accessors[glove.indices], from = (a: { bufferView: number }) => start + (g.bufferViews[a.bufferView].byteOffset ?? 0)
      const at = (i: number) => new THREE.Vector3(...[0, 4, 8].map(o => file.readFloatLE(from(P) + i * 12 + o)) as [number, number, number]), out = (i: number) => new THREE.Vector3(...[0, 1, 2].map(o => file.readInt8(from(N) + i * 4 + o) / 127) as [number, number, number])
      expect(N.componentType, n.name).toBe(5120); let inTheWay = 0, wrong = 0, dull = 0
      for (let i = 0; i < P.count; i++) { const p = at(i); if (Math.abs(out(i).length() - 1) > 0.02) dull++; if (sight && grip !== 'pinch' && Math.abs(p.x + x0) < 0.006 && p.y + y0 > sight[1] - 0.001 && p.z + z0 < 0.25) inTheWay++ }
      for (let i = 0; i < I.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => file.readUInt16LE(from(I) + (i + k) * 2)), p = at(a), face = at(b).sub(p).cross(at(c).sub(p)); if (face.dot(out(a).add(out(b)).add(out(c))) < 0) wrong++ }
      expect(inTheWay, `${n.name} in front of the sights`).toBe(0); expect(dull, `${n.name} without a direction`).toBe(0); expect(wrong / (I.count / 3), `${n.name} inside out`).toBeLessThan(0.01)
    }
  })
  it('all files together stay small, and none is missing', () => {
    const size = (id: string) => { expect(existsSync(path(id)), id).toBe(true); return statSync(path(id)).size / 1e6 }
    const guns = Object.keys(GUNS).reduce((n, id) => n + size(id), 0), rest = size('knife') + size('hands')
    expect(guns, 'the guns').toBeLessThan(14.5); expect(rest, 'knife and hands').toBeLessThan(6.5); expect(guns + rest, 'all ten together').toBeLessThan(19.5)
  })
  it('a file that does not come leaves the stand-in, and the others are used', async () => {
    const scene = new THREE.Group(), gun = new THREE.Group(), grips = new THREE.Group(); gun.name = 'gun'; gun.userData.made = true; scene.add(gun)
    for (const n of ['pump_left', 'pump_right']) { const h = new THREE.Group(); h.name = n; grips.add(h) }
    const ctx = { renderer: { capabilities: {} }, assets: { gltf: async (p: string) => { if (p.includes('pump')) return { scene, animations: [] }; if (p.includes('hands')) return { scene: grips, animations: [] }; throw new Error('404') } } } as unknown as Ctx
    const warn = console.warn; console.warn = () => {}
    const made = await loadModels(ctx, ['pump', 'smg']); console.warn = warn
    expect(made.gun('pump').userData.made).toBe(true); expect(made.gun('pump').getObjectByName('left')).toBeDefined(); expect(made.gun('smg').getObjectByName('mag')).toBeDefined(); expect(made.knife().name).toBe('knife')
  })
})
