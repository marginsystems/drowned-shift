// What tools/weapons/build.py made: every part and mark that the code moves or looks for, the maps, and the budget.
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

describe('the modelled guns', () => {
  const hands = read('hands')
  for (const id of Object.keys(GUNS)) it(`${id} has its parts, its marks, three maps of 1024 and fits the budget`, () => {
    const g = read(id)
    for (const name of ['gun', 'body', 'sight', 'muzzle', ...(GUNS[id].feel.flight ? [] : ['eject']), ...MOVING[id]]) expect(g.names, name).toContain(name)
    expect(g.json.materials).toHaveLength(1)
    const m = g.json.materials[0]; expect(m.normalTexture && m.occlusionTexture && m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture).toBeTruthy()
    expect(g.sizes).toEqual([[1024, 1024], [1024, 1024], [1024, 1024]])
    expect(hands.names).toContain(`${id}_left`); expect(hands.names).toContain(`${id}_right`)
    expect(g.faces + hands.of(`${id}_left`) + hands.of(`${id}_right`)).toBeLessThan(id === 'lmg' ? 30000 : 25000) // the heavy gun has its belt, cooling fins and box
  })
  it('all files together stay small, and none is missing', () => {
    let all = 0; for (const id of [...Object.keys(GUNS), 'knife', 'hands']) { expect(existsSync(path(id)), id).toBe(true); all += statSync(path(id)).size }
    expect(all / 1e6).toBeLessThan(14)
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
