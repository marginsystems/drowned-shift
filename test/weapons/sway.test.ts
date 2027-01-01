import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Body } from '../../src/player/index.ts'
import { createSway } from '../../src/weapons/sway.ts'

describe('the sway of a gun', () => {
  it('is all gone when a new run begins', () => {
    const sway = createSway()
    const body = {
      turned: { yaw: 0.2, pitch: 0.1 },
      grounded: false,
      velocity: new Vector3(0, -6, 0),
      surge: { along: 3, side: 2 },
    } as unknown as Body
    sway.step(1 / 60, 1 / 60, body, 1)
    const springs = [sway.yaw, sway.pitch, sway.fall, sway.along, sway.aside]
    for (const spring of springs) expect(Math.abs(spring.x) + Math.abs(spring.v)).toBeGreaterThan(0)
    sway.rest()
    for (const spring of springs) expect([spring.x, spring.v]).toEqual([0, 0])
  })
})
