// The light guns for the boards and the crane, from the real files. tools/weapons/boards.ts makes them.
import { existsSync, readFileSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Ctx, WeaponId } from '../../src/contract.ts'
import { loadModels, type Models } from '../../src/weapons/models.ts'
import { createPictures } from '../../src/weapons/pictures.ts'
import { GUNS } from '../../src/weapons/table.ts'

const IDS = [...Object.keys(GUNS), 'cleaver'] as WeaponId[]
const meshes = (o: THREE.Object3D) => {
  const all: THREE.Mesh[] = []
  o.traverse(m => {
    if (m instanceof THREE.Mesh) all.push(m)
  })
  return all
}
const triangles = (o: THREE.Object3D) =>
  meshes(o).reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0)
/** The files as the game reads them, without a card to send pictures to. */
function load(without?: string): Promise<Models> {
  const binary = (path: string) => {
    if (path.endsWith(`/${without}.glb`) || !existsSync(`public/${path}`)) return Promise.reject(new Error('404'))
    const b = readFileSync(`public/${path}`)
    return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  }
  const pictures = createPictures({
    assets: { binary },
    renderer: { capabilities: {} },
    bus: { on: () => () => {} },
  } as unknown as Ctx)
  return loadModels({ assets: { gltf: pictures.gltf } } as unknown as Ctx, IDS)
}
/** What hangs there when there is no light one, see add() in src/weapons/index.ts. */
function bare(made: Models, id: WeaponId) {
  const g = made.gun(id)
  for (const n of ['left', 'right', 'pinch', ...(id === 'flare' ? [] : ['shell'])])
    g.getObjectByName(n)?.removeFromParent()
  return g
}

describe('the guns on the boards and in the crane', () => {
  let made: Models
  beforeAll(async () => {
    made = await load()
  }, 60000)
  it('are one mesh of at most 4,000 triangles each', () => {
    for (const id of IDS) {
      const g = made.board(id)!
      expect(g, id).not.toBeNull()
      expect(meshes(g), id).toHaveLength(1)
      expect(triangles(g), id).toBeGreaterThan(1000)
      expect(triangles(g), id).toBeLessThanOrEqual(4000)
    }
  })
  it('are as large as the whole gun, in the same place, and have its muzzle', () => {
    for (const id of IDS) {
      const light = made.board(id)!,
        full = bare(made, id),
        a = new THREE.Box3().setFromObject(light),
        b = new THREE.Box3().setFromObject(full)
      expect(a.min.distanceTo(b.min), id).toBeLessThan(0.003)
      expect(a.max.distanceTo(b.max), id).toBeLessThan(0.003)
      expect(light.getObjectByName('muzzle')!.position.distanceTo(full.getObjectByName('muzzle')!.position), id).toBe(0)
    }
  })
  it('have the maps of the whole gun and none of their own, in one file well under 1 MB', () => {
    for (const id of IDS) {
      const light = meshes(made.board(id)!)[0].material as THREE.MeshStandardMaterial
      expect(light.map, id).toBeTruthy()
      expect(light, id).toBe(meshes(bare(made, id))[0].material)
    }
    const file = readFileSync('public/weapons/boards.glb'),
      json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as Record<string, unknown>
    expect(json.images).toBeUndefined()
    expect(json.materials).toBeUndefined()
    expect(statSync('public/weapons/boards.glb').size).toBeLessThan(600_000 + 36_000) // One additional mesh, without its maps.
  })
  it('are the whole guns when the file did not come', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}),
      less = await load('boards')
    expect(less.board('pump')).toBeNull()
    expect(triangles(less.gun('pump'))).toBeGreaterThan(20000)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  }, 60000)
})
