import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { createDrift } from '../../src/core/drift.ts'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
describe('behind the menu', () => {
  for (const yaw of [0, Math.PI / 2, -2.2])
    it(`floats inside the room and has the window on its right, with a wall that faces ${yaw}`, () => {
      // yaw faces into the room, the way three.js looks: along -z at 0.
      const into = v(-Math.sin(yaw), 0, -Math.cos(yaw)),
        w = { zone: 'packing', yaw, position: v(3, 0, -7) },
        camera = new THREE.PerspectiveCamera(75, 1.6)
      const far = { zone: 'cold', yaw: 0, position: v(0, 0, 0) },
        drift = createDrift({
          camera,
          world: {
            start: { zone: 'packing', position: v(0, 0, 0) },
            windows: [far, { ...w, position: v(30, 0, -7) }, w],
          },
        } as unknown as Ctx)
      const seen = new Set<string>()
      for (let i = 0; i < 1200; i++) {
        drift(0.1)
        camera.updateMatrixWorld()
        const deep = camera.position.clone().sub(w.position).dot(into)
        expect(deep).toBeGreaterThan(2.5)
        expect(deep).toBeLessThan(4)
        const p = w.position.clone().setY(1.7).project(camera)
        expect(p.x).toBeGreaterThan(0.15)
        expect(p.x).toBeLessThan(0.85)
        expect(p.y).toBeGreaterThan(0.2)
        expect(p.y).toBeLessThan(0.9)
        expect(p.z).toBeLessThan(1)
        seen.add(p.x.toFixed(2))
      }
      expect(seen.size).toBeGreaterThan(5)
    })
  it('leaves the camera alone when there is no window', () => {
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(1, 2, 3)
    createDrift({ camera, world: { start: { zone: 'a', position: v(0, 0, 0) }, windows: [] } } as unknown as Ctx)(1)
    expect(camera.position.toArray()).toEqual([1, 2, 3])
  })
})
