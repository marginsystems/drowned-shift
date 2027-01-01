// Magazines that show their cartridges only while they have some.
import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Ctx, WeaponId } from '../../src/contract.ts'
import { ammo } from '../../src/weapons/ammo.ts'
import { blocks } from '../../src/weapons/blocks.ts'
import { loadModels, type Models } from '../../src/weapons/models.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { gltf } from './files.ts'

let made: Models
beforeAll(async () => {
  made = await loadModels(
    { renderer: { capabilities: {} }, assets: { gltf } } as unknown as Ctx,
    Object.keys(GUNS) as WeaponId[],
  )
})
/** The box around the triangles from one place in the list to another, in millimetres. */
function around(m: THREE.Mesh, from: number, to: number) {
  const b = new THREE.Box3(),
    p = m.geometry.getAttribute('position'),
    n = m.geometry.getIndex()!,
    v = new THREE.Vector3()
  for (let i = from; i < to; i++) b.expandByPoint(v.fromBufferAttribute(p, n.getX(i)))
  return b
}
const mags = ['sidearm', 'carbine', 'smg', 'lmg'] as const

describe('the cartridges on a magazine', () => {
  it('are the last triangles of it, and nothing of the magazine is among them', () => {
    for (const id of mags) {
      const mag = made.gun(id).getObjectByName('mag')!
      let before = 0
      mag.traverse(o => {
        if (o instanceof THREE.Mesh) before += o.geometry.getIndex()!.count
      })
      const a = ammo(mag)!
      expect(a, id).not.toBeNull()
      const all = a.mesh.geometry.getIndex()!.count
      expect(all, id).toBe(before)
      const top = around(a.mesh, a.bare, all),
        rest = around(a.mesh, 0, a.bare),
        size = top.getSize(new THREE.Vector3())
      // One cartridge is about a centimetre thick, a belt of six lies over the edge of its box. The Tallyman's has holes at its side that show the next two as well.
      if (id !== 'lmg') {
        expect(size.x, id).toBeLessThan(0.0105)
        expect(size.y, id).toBeLessThan(id === 'sidearm' ? 0.036 : 0.0105)
      } else expect(size.x).toBeLessThan(0.052)
      expect(top.max.y, id).toBeGreaterThan(rest.max.y)
      expect(rest.getSize(size).y, id).toBeGreaterThan(0.08)
    }
  })
  it('are drawn or not, and the gun on the wall keeps its own', () => {
    for (const id of mags) {
      const one = made.gun(id),
        other = made.gun(id),
        of = (g: THREE.Object3D) => {
          let m!: THREE.Mesh
          g.getObjectByName('mag')!.traverse(o => {
            if (o instanceof THREE.Mesh) m = o
          })
          return m
        }
      const a = ammo(one.getObjectByName('mag'))!
      a.show(false)
      expect(of(one).geometry.drawRange.count, id).toBe(a.bare)
      expect(of(other).geometry.drawRange.count, id).toBe(Infinity)
      a.show(true)
      expect(of(one).geometry.drawRange.count, id).toBe(Infinity)
    }
  })
  it('a gun without any is left alone', () => {
    for (const id of ['pump', 'harpoon', 'flare'] as const)
      expect(ammo(made.gun(id).getObjectByName('mag')), id).toBeNull()
    for (const id of mags) expect(() => ammo(blocks(id).getObjectByName('mag'))).not.toThrow()
  })
})
