import * as THREE from 'three'
import type { Handled } from './handled.ts'
import { skin } from './surface.ts'
import { V } from './vector.ts'

const HAND = new WeakMap<THREE.BufferGeometry, number[]>()

export function seen(p: Handled): boolean {
  const at = V(),
    eye = p.ctx.camera.matrixWorld.clone().invert(),
    low = -Math.tan(THREE.MathUtils.degToRad(p.ctx.camera.fov / 2))
  for (const side of ['left', 'right'] as const) {
    const m = p.look.reach.arms[side].mesh
    let points = HAND.get(m.geometry)
    if (!points) HAND.set(m.geometry, (points = skin(m, 1).i))
    m.skeleton.update()
    for (const i of points) {
      m.getVertexPosition(i, at).applyMatrix4(m.matrixWorld).applyMatrix4(eye)
      if (at.z < -0.02 && at.y / -at.z >= low) return true
    }
  }
  return false
}

export function shows(p: Handled): boolean {
  const at = V(),
    to = new THREE.Matrix4(),
    eye = p.ctx.camera.matrixWorld.clone().invert(),
    low = -Math.tan(THREE.MathUtils.degToRad(p.ctx.camera.fov / 2))
  let there = false
  p.model.metal.traverseVisible(o => {
    const points = (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('position')
    if (!points || there) return
    to.multiplyMatrices(eye, o.matrixWorld)
    for (let i = 0; i < points.count && !there; i++) {
      at.fromBufferAttribute(points, i).applyMatrix4(to)
      there = at.z < -0.02 && at.y / -at.z >= low
    }
  })
  return there
}

export function rim(mesh: THREE.SkinnedMesh): number[] {
  const p = mesh.geometry.getAttribute('position')
  return Array.from({ length: p.count }, (_, i) => i)
    .sort((a, b) => p.getY(a) - p.getY(b))
    .slice(0, 33)
}
