import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createAir } from '../../src/world/air.ts'
import { HIGH, MOON, WALL, WINDOW, WINDOWS } from '../../src/world/layout.ts'

describe('the moonlight in the air', () => {
  const air = createAir({}, { value: 0 }), g = (air.getObjectByName('shafts') as THREE.Mesh).geometry as THREE.InstancedBufferGeometry
  const way = new THREE.Vector3(...MOON).normalize(), at = new THREE.Vector3(), get = (name: string) => g.getAttribute(name) as THREE.BufferAttribute
  /** Every opening that the moon could shine through: its wall, and its lower corner. */
  const open = [
    ...WINDOWS.filter(w => !w.open).map(w => { const x = Math.abs(Math.sin(w.yaw)) < 0.5; return { x, wall: w.at[x ? 2 : 0], a: w.at[x ? 0 : 2] - w.width / 2, y: WINDOW.sill, top: WINDOW.top } }),
    ...HIGH.map(h => ({ x: h.axis === 'x', wall: h.wall, a: h.at - h.w / 2, y: h.y0, top: h.y1 })),
  ]
  it('begins before the planks of a window, or they show where the wall behind them ends, and is still the light of that window', () => {
    const met = new Set<number>()
    for (let i = 0; i < g.instanceCount; i++) {
      at.fromBufferAttribute(get('origin'), i)
      // Back along the light one comes to the corner of one opening.
      const k = open.findIndex(o => { const s = ((o.x ? at.z : at.x) - o.wall) / (o.x ? way.z : way.x), p = at.clone().addScaledVector(way, -s); return s > 0 && Math.abs((o.x ? p.x : p.z) - o.a) < 1e-4 && Math.abs(p.y - o.y) < 1e-4 }), o = open[k]!
      expect(k, `shaft ${i} belongs to no window`).toBeGreaterThanOrEqual(0); met.add(k)
      expect(Math.abs((o.x ? at.z : at.x) - o.wall)).toBeGreaterThan(WALL / 2 + 0.05)
      expect(at.y + (o.top - o.y) + way.y * get('strong').getY(i)).toBeCloseTo(0, 4) // its upper edge ends on the floor
    }
    expect(met.size).toBe(g.instanceCount); expect(met.size).toBe(open.filter(o => (o.x ? way.z : way.x) * -Math.sign(o.wall) >= 0.2).length)
  })
})
