import * as THREE from 'three'
import { expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { createReach } from '../../src/weapons/reach.ts'
import { assemble } from '../../src/weapons/rig.ts'
import { gltf, skinned } from './files.ts'

async function pump() {
  const gun = (await gltf('weapons/pump.glb')).scene.getObjectByName('gun')!.clone()
  gun.name = 'pump'
  return assemble(gun, HOLDS.pump)
}

it('leaves the bead proud of the rib and the muzzle effect in line with the bore', async () => {
  const model = await pump(), position = (model.parts.get('body')!.node as THREE.Mesh).geometry.getAttribute('position')
  const bead = new THREE.Box3(), lip = new THREE.Box3(), point = new THREE.Vector3()
  let high = -Infinity
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    if (point.z < -0.643) lip.expandByPoint(point)
    if (point.z < -0.62 && point.y > 0.045) bead.expandByPoint(point)
    else if (point.z < model.sight.z) high = Math.max(high, point.y)
  }
  const axis = lip.getCenter(point)
  expect(lip.isEmpty()).toBe(false)
  expect(Math.abs(axis.x - model.muzzle.position.x)).toBeLessThan(0.0001)
  expect(Math.abs(axis.y - model.muzzle.position.y)).toBeLessThan(0.0001)
  expect(model.muzzle.position.z).toBeLessThan(lip.min.z)
  expect(Math.abs(bead.getCenter(point).x - model.sight.x)).toBeLessThan(0.0001)
  expect(bead.max.y - high).toBeGreaterThan(0.003)
  expect(Math.abs(model.sight.y - bead.max.y)).toBeLessThan(0.001)
})

it('keeps the wide jacket ahead of the support hand and the rib between its fingers', async () => {
  const model = await pump(), rig = (await createReach({ assets: { gltf: skinned } } as unknown as Ctx, () => {}))!
  rig.add('pump', model)
  rig.frame(0, 'pump', model, new THREE.Group(), true)
  rig.root.updateMatrixWorld(true)
  const body = (model.parts.get('body')!.node as THREE.Mesh).geometry.getAttribute('position')
  const point = new THREE.Vector3(), jacket = new THREE.Box3(), rib = new THREE.Box3()
  for (let i = 0; i < body.count; i++) {
    point.fromBufferAttribute(body, i)
    if (point.z < -0.184 && Math.abs(point.x) > 0.016) jacket.expandByPoint(point)
    if (point.z < -0.184 && point.z > -0.465 && point.y > 0.0445) rib.expandByPoint(point)
  }
  expect(jacket.getSize(point).x).toBeGreaterThan(0.04)
  expect(rib.isEmpty()).toBe(false)
  const hand = rig.arms.left.mesh
  hand.skeleton.update()
  // The fingers travel with the slide towards the grip, along +Z. In their
  // frame of reference each fixed part sweeps its box towards the muzzle.
  jacket.min.z -= 0.088; rib.min.z -= 0.088
  let forward = Infinity, gap = Infinity
  for (let i = 0; i < hand.geometry.getAttribute('position').count; i++) {
    hand.getVertexPosition(i, point).applyMatrix4(hand.matrixWorld)
    forward = Math.min(forward, jacket.distanceToPoint(point))
    gap = Math.min(gap, rib.distanceToPoint(point))
  }
  if (process.env.TELL) console.log('jacket and rib clearance (mm)', forward * 1000, gap * 1000)
  expect(forward).toBeGreaterThan(0.002)
  expect(gap).toBeGreaterThan(0.001)
})
