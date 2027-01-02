import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createMarks } from '../../src/fx/marks.ts'

describe('pools', () => {
  it('does the same with marks', () => {
    const m = createMarks(new THREE.Texture(), 4, () => 0),
      geo = m.mesh.geometry as THREE.InstancedBufferGeometry,
      at = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0)
    expect(m.mesh.visible).toBe(false)
    expect(geo.instanceCount).toBe(0)
    for (let i = 0; i < 6; i++) m.add(at.setX(i), up, 0.1, 0, 0, 1, 1, 1, 0, 0)
    const data = m.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute
    expect(m.mesh.visible).toBe(true)
    expect(geo.instanceCount).toBe(4)
    expect([0, 1, 2, 3].map(i => data.getX(i))).toEqual([4, 5, 2, 3])
    m.clear()
    expect(m.mesh.visible).toBe(false)
    expect(geo.instanceCount).toBe(0)
  })
})
