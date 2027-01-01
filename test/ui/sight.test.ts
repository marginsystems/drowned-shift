import { describe, expect, it } from 'vitest'
import { bearing, coneRadius } from '../../src/ui/sight.ts'

describe('aim', () => {
  it('draws the true cone', () => {
    expect(coneRadius(Math.PI / 4, 90, 900)).toBeCloseTo(450, 6)
    expect(coneRadius(0, 75, 900)).toBe(0)
    expect(coneRadius(0.05, 75, 900)).toBeCloseTo(29.347, 2)
    expect(coneRadius(0.05, 50, 900)).toBeGreaterThan(coneRadius(0.05, 75, 900))
  })
  it('knows where a hit came from, whichever way the player looks', () => {
    expect(bearing(0, -5, 0, 0, 0)).toBeCloseTo(0)
    expect(bearing(5, 0, 0, 0, 0)).toBeCloseTo(Math.PI / 2)
    expect(bearing(-5, 0, 0, 0, 0)).toBeCloseTo(-Math.PI / 2)
    expect(Math.abs(bearing(0, 5, 0, 0, 0))).toBeCloseTo(Math.PI)
    expect(bearing(-5, 0, 0, 0, Math.PI / 2)).toBeCloseTo(0)
    expect(bearing(0, -5, 0, 0, Math.PI / 2)).toBeCloseTo(Math.PI / 2)
    expect(bearing(13, 7, 10, 7, 0)).toBeCloseTo(Math.PI / 2)
  })
})
