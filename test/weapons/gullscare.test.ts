import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { expect, it } from 'vitest'
import { TWIN } from '../../src/weapons/gullscare.ts'
import { gltf } from './files.ts'

const { axis, half, hinge, breech, shellZ, muzzleZ, swing, lever, turn } = TWIN

async function shotgun() {
  const gun = (await gltf('weapons/pump.glb')).scene.getObjectByName('gun')!.clone()
  const part = (name: string) => gun.getObjectByName(name) as THREE.Mesh
  return { barrels: part('pump'), release: part('lever'), shell: part('shell'), body: part('body'),
    sight: part('sight').position, muzzle: part('muzzle').position, eject: part('eject').position }
}

function tree(mesh: THREE.Mesh) {
  const geometry = mesh.geometry.clone(), bvh = new MeshBVH(geometry)
  return { bvh, shape: Object.assign(geometry, { boundsTree: bvh }) }
}

it('keeps the bead clear above the rib, between the two hollow muzzles', async () => {
  const { barrels, sight, muzzle, eject } = await shotgun()
  expect(barrels.position.toArray()).toEqual(hinge)
  expect(muzzle.toArray()).toEqual([0, axis, muzzleZ])
  expect(eject.toArray()).toEqual([0, axis, breech])
  const positions = barrels.geometry.getAttribute('position')
  const bead = new THREE.Box3(), point = new THREE.Vector3()
  let high = -Infinity
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).add(barrels.position)
    if (point.z < -0.62 && point.y > 0.048) bead.expandByPoint(point)
    else if (point.z < sight.z) high = Math.max(high, point.y)
  }
  expect(bead.isEmpty()).toBe(false)
  expect(Math.abs(bead.getCenter(point).x - sight.x)).toBeLessThan(0.0001)
  expect(bead.max.y - high).toBeGreaterThan(0.003)
  expect(Math.abs(sight.y - bead.max.y)).toBeLessThan(0.001)

  const { bvh } = tree(barrels)
  for (const x of [-half, half]) {
    // Parallel rays test the opening all the way through. A second ring
    // must meet the muzzle itself, even when viewed perfectly end on.
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12
      const along = (r: number) => bvh.raycastFirst(new THREE.Ray(
        new THREE.Vector3(x + r * Math.cos(a), axis + r * Math.sin(a), muzzleZ - 0.01).sub(barrels.position),
        new THREE.Vector3(0, 0, 1)), THREE.DoubleSide)
      expect(along(0.0092)).toBeNull()
      expect(along(0.0108)?.distance).toBeCloseTo(0.01, 4)
    }
  }
})

it('turns the thumb pad clear of the grip, with just its spindle inside the action', async () => {
  const { release, body } = await shotgun()
  expect(release.position.toArray()).toEqual(lever)
  const { bvh } = tree(body)
  const pad = release.geometry.clone(), pos = pad.getAttribute('position'), idx = pad.getIndex()!, outside = []
  for (let i = 0; i < idx.count; i += 3) {
    const triangle = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]
    if (triangle.every(n => pos.getY(n) >= 0)) outside.push(...triangle)
  }
  pad.setIndex(outside)
  const handle = tree(new THREE.Mesh(pad)), pose = new THREE.Matrix4()
  const press = handle.bvh.raycastFirst(new THREE.Ray(new THREE.Vector3(0, 0.02, 0.053), new THREE.Vector3(0, -1, 0)))
  expect(press?.point.y).toBeCloseTo(0.005, 3)
  for (let i = 0; i <= 24; i++) {
    pose.makeRotationY(turn * i / 24).setPosition(release.position)
    expect(bvh.intersectsGeometry(handle.shape, pose), 'release step ' + i).toBe(false)
  }
})

it('opens around the pin without crossing the standing breech and seats both rims flush', async () => {
  const { barrels, body, shell } = await shotgun()
  const moving = tree(barrels), fixed = tree(body), round = tree(shell)
  round.shape.computeBoundingBox()
  expect(shellZ + round.shape.boundingBox!.max.z).toBeCloseTo(breech, 5)
  const action = new THREE.Matrix4(), cartridge = new THREE.Matrix4()
  for (let i = 0; i <= 48; i++) {
    const fraction = i / 48
    action.makeRotationX(swing * fraction).setPosition(barrels.position)
    expect(fixed.bvh.intersectsGeometry(moving.shape, action), 'hinge step ' + i).toBe(false)
    for (const x of [-half, half]) {
      // Closed to open with a round already seated, then along the actual
      // insertion path from just outside the barrels to the rebate.
      const fit = (travel: number) => cartridge.makeTranslation(x, axis, shellZ + travel - hinge[2])
      expect(fixed.bvh.intersectsGeometry(round.shape, fit(0).premultiply(action)), 'breech step ' + i).toBe(false)
      expect(moving.bvh.intersectsGeometry(round.shape, fit(fraction * 0.06)), 'chamber step ' + i).toBe(false)
    }
  }
})
