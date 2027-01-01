import { expect, it } from 'vitest'
import { CLEAR, wetAt } from '../../../src/fx/events/drips.ts'

it('leaves the middle of the eye free of water, on every screen', () => {
  for (const aspect of [0.45, 0.75, 4 / 3, 1.6, 2.2]) {
    const all = Array.from({ length: 41 }, (_, i) => wetAt(i / 20 - 1, aspect)),
      far = all.map(Math.abs)
    expect(Math.min(...far)).toBeCloseTo(aspect < 1 ? aspect / 4 : CLEAR)
    expect(Math.max(...far), 'on the screen').toBeLessThanOrEqual(aspect / 2 + 1e-9)
    expect(all.filter(x => x < 0).length).toBeGreaterThan(15)
    expect(all.filter(x => x > 0).length).toBeGreaterThan(15)
  }
  expect(wetAt(-0.5, 1.6)).toBeCloseTo(-wetAt(0.5, 1.6))
})
