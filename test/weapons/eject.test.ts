import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { expect, it } from 'vitest'
import { EJECT } from '../../src/weapons/eject.ts'
import { TWIN } from '../../src/weapons/gullscare.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { differ, type Frame, type Own, SAME } from '../../src/weapons/moves.ts'
import { assemble, GUN_FOV } from '../../src/weapons/rig.ts'
import { breakOpen } from '../../src/weapons/twinload.ts'
import { gltf } from './files.ts'

const { half, axis, shellZ, hinge, breech } = TWIN

async function action() {
  const gun = (await gltf('weapons/pump.glb')).scene.getObjectByName('gun')!.clone()
  gun.name = 'pump'
  // Match the packed normal storage omitted by the geometry-only loader.
  const shell = gun.getObjectByName('shell') as THREE.Mesh
  const shape = (shell.geometry = shell.geometry.clone())
  shape.setAttribute(
    'normal',
    new THREE.Int8BufferAttribute(new Int8Array(shape.getAttribute('position').count * 3), 3, true),
  )
  const model = assemble(gun, HOLDS.pump)
  const frame: Frame = {
    model,
    gun: { ...HOLDS.pump.hip },
    part(name, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const p = model.parts.get(name)
      if (!p) return
      const { node, home, turn } = p
      node.position.set(home.x + x, home.y + y, home.z + z)
      node.rotation.set(turn.x + rx, turn.y + ry, turn.z + rz)
      node.updateMatrix()
    },
    hide() {},
    hold() {},
    open() {},
    spin() {},
    swap() {},
  }
  const at = (name: string) => model.parts.get(name)!.node as THREE.Mesh
  function open(part: number, own = SAME, calm = false, spent = 3) {
    frame.gun = { ...HOLDS.pump.hip }
    breakOpen(
      {
        stage: 'open',
        part,
        spent,
        mag: spent === 3 ? 0 : 1,
        empty: true,
        since: 9,
        interval: 0.8,
        cycle: 0.27,
        own,
        calm,
      },
      frame,
    )
    return frame.gun
  }
  return {
    open,
    barrels: at('pump'),
    body: gun.getObjectByName('body') as THREE.Mesh,
    left: at('port'),
    right: at('starboard'),
  }
}

it('lifts both rims, kicks one first and guides each mouth straight past the lip before it tumbles', async () => {
  const { open, barrels, body, left, right } = await action()
  const live = left.geometry
  open(0)
  expect(left.geometry).not.toBe(live)
  expect(left.geometry).toBe(right.geometry)
  const normals = left.geometry.getAttribute('normal')
  let lit = 0
  for (let i = 0; i < normals.count; i++) {
    if (new THREE.Vector3().fromBufferAttribute(normals, i).length() > 0.99) lit++
  }
  expect(lit).toBeGreaterThan(normals.count * 0.99)
  // The eight creases on the 40-sided rim can miss their peak by 0.09 mm.
  expect(left.geometry.boundingBox!.min.z).toBeGreaterThanOrEqual(-0.027001)
  expect(left.geometry.boundingBox!.min.z).toBeLessThan(-0.0269)
  body.updateMatrix()
  const steel = [barrels, body].map(mesh => ({ mesh, tree: new MeshBVH(mesh.geometry.clone()) }))
  const hull = left.geometry.clone(),
    other = new MeshBVH(hull)
  Object.assign(hull, { boundsTree: other })
  hull.computeBoundingBox()
  const along = (node: THREE.Mesh) =>
    node.position
      .clone()
      .applyMatrix4(barrels.matrix.clone().invert())
      .add(new THREE.Vector3(...hinge))
  const from = new THREE.Matrix4()
  for (let i = 0; i <= 200; i++) {
    const t = i / 200
    open(t)
    for (const [shell, sign] of [
      [left, -1],
      [right, 1],
    ] as const) {
      const p = along(shell)
      if (t <= 0.58 || t === EJECT) expect(p.z - shellZ).toBeCloseTo(t === EJECT ? 0.009 : 0, 6)
      if (p.z + hull.boundingBox!.min.z <= breech) {
        expect(p.x).toBeCloseTo(sign * half, 6)
        expect(p.y).toBeCloseTo(axis, 6)
        expect(shell.rotation.x).toBeCloseTo(barrels.rotation.x, 6)
        expect(shell.rotation.y).toBeCloseTo(0, 6)
      }
      for (const { mesh, tree } of steel)
        expect(
          tree.intersectsGeometry(hull, from.copy(mesh.matrix).invert().multiply(shell.matrix)),
          shell.name + ' at ' + t,
        ).toBe(false)
    }
    expect(
      other.intersectsGeometry(hull, from.copy(left.matrix).invert().multiply(right.matrix)),
      'spent pair at ' + t,
    ).toBe(false)
  }
  open(EJECT + 0.02)
  expect(along(left).z - along(right).z).toBeGreaterThan(0.02)
  open(EJECT + 0.16)
  expect(left.rotation.x).toBeLessThan(barrels.rotation.x)
  expect(right.rotation.x).toBeGreaterThan(barrels.rotation.x)
  open(0.9, SAME, false, 1)
  expect(left.geometry).not.toBe(live)
  expect(right.geometry).toBe(live)
  open(0, SAME, false, 0)
  expect(left.geometry).toBe(live)
})

it('varies the two arcs between reloads and clears the gameplay view before changing stages', async () => {
  const { open, left, right } = await action()
  const camera = new THREE.PerspectiveCamera(GUN_FOV, 21 / 9, 0.001, 5)
  const view = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix)
  const flight = (own: Own, calm: boolean) => {
    const g = open(1, own, calm)
    const rotation = new THREE.Euler(g.rx, g.ry, g.rz)
    return [left, right].map(node => {
      const center = node.position
        .clone()
        .applyEuler(rotation)
        .add(new THREE.Vector3(g.x, g.y, g.z))
      expect(view.intersectsSphere(new THREE.Sphere(center, 0.039)), `${node.name} at ${center.toArray()}`).toBe(false)
      return node.matrix.toArray()
    })
  }
  const first = flight(SAME, false)
  for (let i = 0; i < 32; i++) {
    const own = differ(i, { ...SAME })
    flight(own, true)
    flight(own, false).forEach((m, side) => expect(m).not.toEqual(first[side]))
  }
  expect(flight(SAME, false)).toEqual(first)
})
