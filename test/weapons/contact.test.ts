// A joint can be very close to the right place while the pad hangs clear. Measure the drawn skin.
import * as THREE from 'three'
import { MeshBVH, StaticGeometryGenerator } from 'three-mesh-bvh'
import { expect, it } from 'vitest'
import type { Ctx, WeaponId } from '../../src/contract.ts'
import { handShadows } from '../../src/weapons/contact.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { createReach } from '../../src/weapons/reach.ts'
import { assemble } from '../../src/weapons/rig.ts'
import { gltf, skinned } from './files.ts'

function surface(...roots: THREE.Object3D[]) {
  const source = new StaticGeometryGenerator(roots)
  source.attributes = ['position']
  return new MeshBVH(source.generate())
}

const fingers = ['index', 'middle', 'ring', 'little', 'thumb']
function gaps(mesh: THREE.SkinnedMesh, solid: MeshBVH, trigger?: THREE.Vector3, wood = false) {
  const index = mesh.geometry.getAttribute('skinIndex'),
    weight = mesh.geometry.getAttribute('skinWeight')
  const at = new THREE.Vector3(),
    names = mesh.skeleton.bones.map(b => b.name)
  const tips = fingers.map(() => Infinity),
    twine = [Infinity, Infinity, Infinity]
  let palm = Infinity,
    pad = Infinity
  mesh.skeleton.update()
  for (let i = 0; i < index.count; i++) {
    let j = 0
    for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, j)) j = k
    const bone = names[index.getComponent(i, j)],
      f = fingers.indexOf(bone.split('3_')[0])
    if (f < 0 && !/^(hand|cup)_/.test(bone)) continue
    mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld)
    const hit = solid.closestPointToPoint(at, undefined, 0, 0.005),
      d = hit?.distance ?? Infinity
    // Exclude the broad steel face. A finger lying flat on the blade can
    // otherwise pass the distance check without closing around the handle.
    if (wood && hit && (hit.point.z < -0.044 || hit.point.z > 0.056)) continue
    if (f < 0) palm = Math.min(palm, d)
    else {
      tips[f] = Math.min(tips[f], d)
      // In Netmender's local coordinates, look across the grip at the far side of
      // the twine, clear of the narrow steel guard and above the foot ring.
      if (
        hit &&
        f >= 1 &&
        f <= 3 &&
        hit.point.x < -0.006 &&
        hit.point.z > -0.011 &&
        hit.point.y > -0.0945 &&
        hit.point.y < -0.012
      )
        twine[f - 1] = Math.min(twine[f - 1], d)
      if (trigger && !f && !bone.includes('half')) pad = Math.min(pad, at.distanceTo(trigger))
    }
  }
  return { tips, palm, pad, twine }
}

it('seats the palms and individual fingertips on each shipped weapon, with the forefinger free to pull', async () => {
  const r = (await createReach({ assets: { gltf: skinned } } as unknown as Ctx, () => {}))!
  const parent = new THREE.Group(),
    shadows = handShadows(),
    eye = new THREE.Matrix4()
  shadows.bind(r.arms)
  for (const id of Object.keys(HELDS) as WeaponId[]) {
    const h = HELDS[id],
      root = (await gltf('weapons/' + id + '.glb')).scene.getObjectByName('gun')!.clone()
    root.name = id
    for (const piece of ['tie', 'cut']) root.getObjectByName(piece)?.removeFromParent()
    const m = assemble(root, HOLDS[id])
    r.add(id, m)
    const draw = (pull: number) => {
      r.pull = pull
      r.frame(0, id, m, parent, true)
      r.root.updateMatrixWorld(true)
      m.root.updateMatrixWorld(true)
      shadows.frame(eye, true)
    }
    draw(0)
    const gun = surface(m.metal),
      right = r.arms.right.mesh,
      mark = h.right.gun.trigger
    const trigger = mark && new THREE.Vector3(...mark)
    const held = gaps(right, gun, trigger, id === 'cleaver')
    for (const side of ['right', 'left'] as const) {
      if (h[side].gun.eye) continue // The machete is held one-handed.
      const skin =
        side === 'right'
          ? held
          : gaps(r.arms.left.mesh, h.left.gun.solid?.includes('hand') ? surface(m.metal, right) : gun)
      expect(skin.palm, id + ' ' + side + ' palm').toBeLessThan(0.001)
      skin.tips.forEach((d, f) => expect(d, id + ' ' + side + ' ' + fingers[f]).toBeLessThan(0.001))
      if (process.env.TELL) console.log(id, side, [skin.palm, ...skin.tips].map(d => (d * 1000).toFixed(2)).join(' '))
    }
    if (id === 'smg') held.twine.forEach((d, i) => expect(d, 'twine ' + fingers[i + 1]).toBeLessThan(0.001))
    if (trigger) {
      expect(held.pad, id).toBeGreaterThan(0.008)
      const before = shadows.uniform.value.slice()
      draw(1)
      const pressed = gaps(right, gun, trigger)
      expect(pressed.tips[0], id).toBeLessThan(0.001)
      expect(pressed.pad, id).toBeLessThan(0.003)
      expect(shadows.uniform.value).not.toEqual(before)
    }
    if (id === 'saw') {
      const throttle = m.parts.get('lever')!.node
      for (const a of [0, 0.12, 0.24]) {
        throttle.rotation.x = a
        draw(0)
        const d = gaps(right, surface(throttle)).tips[0]
        if (process.env.TELL) console.log('saw throttle', a, d * 1000)
        expect(d, 'throttle ' + a).toBeLessThan(0.001)
      }
    }
  }
  shadows.frame(eye, false)
  expect(shadows.uniform.value.every(x => !x)).toBe(true)
}, 30000)
