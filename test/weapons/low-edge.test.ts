import { expect, it } from 'vitest'
import { CHOP } from '../../src/weapons/blades.ts'
import { edgeReach } from '../../src/weapons/edge.ts'

it('lets a low swing reach the floor while horizontal reach and crouching stay bounded', () => {
  expect(edgeReach(0.71, -1, 1.65)).toBeGreaterThan(1.65)
  expect(edgeReach(0.71, -1, 1.02)).toBeCloseTo(CHOP.reach)
  expect(edgeReach(0.71, 0, 1.65)).toBeCloseTo(CHOP.reach)
  for (let i = -100; i <= 100; i++) {
    const y = i / 100,
      r = edgeReach(0.71, y, 1.65)
    expect(r * Math.sqrt(1 - y * y)).toBeLessThanOrEqual(CHOP.reach)
    expect(edgeReach(0.4, y, 1.65)).toBeLessThan(r)
  }
})
