import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createParticles, GRAIN } from '../../src/fx/particles.ts'

describe('pools', () => {
  it('reuses the oldest particle and never grows', () => {
    const p = createParticles(new THREE.Texture(), 8, () => 3),
      data = p.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute,
      geo = p.mesh.geometry as THREE.InstancedBufferGeometry,
      size = data.data.array.length
    expect(p.mesh.visible).toBe(false)
    expect(geo.instanceCount).toBe(0)
    for (let i = 0; i < 9; i++) p.add(i, 0, 0, 0, 0, 0, GRAIN, 0)
    expect(data.data.array.length).toBe(size)
    expect(p.next).toBe(1)
    expect(geo.instanceCount).toBe(8)
    expect(p.mesh.visible).toBe(true)
    expect([data.getX(0), data.getX(1), data.getX(7)]).toEqual([8, 1, 7])
    expect(data.getW(0)).toBe(3)
    p.show(4.05)
    expect(p.mesh.visible).toBe(true)
    p.show(4.2)
    expect(p.mesh.visible).toBe(false)
    p.clear()
    expect(p.next).toBe(0)
    expect(geo.instanceCount).toBe(0)
    expect(p.mesh.visible).toBe(false)
    expect(data.getX(1)).toBe(0)
  })
})
