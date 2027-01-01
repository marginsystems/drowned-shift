import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createParticles, GRAIN } from '../../src/fx/particles.ts'

describe('pools', () => {
  it('reuses the oldest particle and never grows', () => {
    const p = createParticles(new THREE.Texture(), 8, () => 3),
      data = p.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute,
      size = data.data.array.length
    for (let i = 0; i < 9; i++) p.add(i, 0, 0, 0, 0, 0, GRAIN, 0)
    expect(data.data.array.length).toBe(size)
    expect(p.next).toBe(1)
    expect([data.getX(0), data.getX(1), data.getX(7)]).toEqual([8, 1, 7])
    expect(data.getW(0)).toBe(3)
    p.clear()
    expect(p.next).toBe(0)
    expect(data.getX(1)).toBe(0)
  })
})
