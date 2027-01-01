import * as THREE from 'three'
import { expect, it } from 'vitest'
import { plainBody, plainRig } from '../../src/zombies/fallback.ts'
import { readRig } from '../../src/zombies/motion.ts'
import { View } from '../../src/zombies/view.ts'

const meshes = (v: View) => v.group.children as THREE.Mesh<THREE.InstancedBufferGeometry>[],
  camera = new THREE.PerspectiveCamera()
const picture = (v: View, shadow: boolean) => {
  for (const m of meshes(v))
    if (m.visible) {
      if (shadow) (m.onAfterShadow as () => void)()
      ;(m.onAfterRender as () => void)()
    }
}
const shown = (v: View) => meshes(v).filter(m => m.visible).length

it('every mesh is in the first picture as a point, so that nothing has to be built when the first of the drowned comes', () => {
  const v = new View(readRig(plainRig), plainBody(), 4),
    all = meshes(v).length
  expect(all).toBeGreaterThan(0)
  expect(shown(v)).toBe(all)
  // The row it points to is the one after the last of the drowned, and stays empty: scale nought.
  for (const m of meshes(v)) {
    expect(m.geometry.instanceCount).toBe(1)
    expect(m.geometry.getAttribute('one').getX(0)).toBe(4)
  }
  v.frame([], 0, camera, 9, 0)
  expect(shown(v)).toBe(all)
  picture(v, true)
  v.frame([], 0, camera, 9, 0)
  expect(shown(v)).toBe(0)
  v.warm()
  v.frame([], 0, camera, 9, 0)
  expect(shown(v)).toBe(all)
})

it('where no light throws a shadow it stops waiting for one', () => {
  const v = new View(readRig(plainRig), plainBody(), 4)
  let n = 0
  while (shown(v) && n < 100) {
    picture(v, false)
    v.frame([], 0, camera, 9, 0)
    n++
  }
  expect(n).toBe(30)
})
