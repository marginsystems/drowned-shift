import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { HIGH, SHORE } from '../../src/world/layout.ts'
import { LIT, STACKS } from '../../src/world/night.ts'
import { drawn } from './built.ts'
import { world } from './world.ts'

beforeEach(() => world.reset())

describe('what is drawn', () => {
  it('has light in every window that is one, and smoke where the stacks end', () => {
    const above = drawn(n => n === 'above'),
      outer = drawn(n => n === 'outside'),
      ray = new THREE.Ray(),
      near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
    expect(LIT.length).toBe(world.windows.length + HIGH.length)
    for (const o of LIT) {
      const hit = (along: number, up: number) => {
        ray.origin.set(
          o.at[0] + o.out[0] * 0.3 - o.out[1] * along,
          o.at[1] + up,
          o.at[2] + o.out[1] * 0.3 + o.out[0] * along,
        )
        ray.direction.set(-o.out[0], 0, -o.out[1])
        return Math.min(...outer.map(m => m.raycastFirst(ray, THREE.DoubleSide)?.distance ?? Infinity))
      }
      expect(world.zoneAt(new THREE.Vector3(o.at[0] - o.out[0], 1, o.at[2] - o.out[1])), `${o.at.join()}`).toBe(o.zone)
      expect(Math.min(hit(-o.w - 0.35, 0), hit(o.w + 0.35, 0)), `the wall beside ${o.at.join()}`).toBeLessThan(0.45)
      expect(Math.min(hit(-o.w * 0.3, 0.05), hit(o.w * 0.3, 0.05)), `the opening at ${o.at.join()}`).toBeGreaterThan(
        0.5,
      )
    }
    for (const [x, y, z] of STACKS) {
      expect(
        above.some(m => m.closestPointToPoint(new THREE.Vector3(x, y, z), near, 0, 0.6)),
        `stack ${x}`,
      ).toBe(true)
      expect(
        above.some(m => m.closestPointToPoint(new THREE.Vector3(x, y + 1.5, z), near, 0, 0.6)),
        `over stack ${x}`,
      ).toBe(false)
    }
    expect(SHORE.flat).toBeGreaterThan(1.6 - 1e-9)
  })
})
