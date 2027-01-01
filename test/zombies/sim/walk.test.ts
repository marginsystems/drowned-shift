import { describe, expect, it } from 'vitest'
import { stage } from '../stage.ts'

function sprinter() {
  const s = stage({ seed: 2, captured: false, boards: 0 })
  s.player.health = 1e9
  s.player.position.set(8, 0, 2.5)
  s.spawn('w1', 'sprint', 500)
  const z = s.sim.list[0]
  for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
  s.run(0.72)
  expect(z.state).toBe('chase')
  return { s, z }
}

describe('what the falls brought to light', () => {
  it('a shove by another is not its own speed', () => {
    const { s, z } = sprinter()
    z.stared = true
    z.stareAt = 1e9
    s.player.position.set(8, 0, 1)
    for (let i = 0; i < 400 && z.going < 2.5; i++) {
      z.position.set(-4, 0, 1)
      s.step()
    }
    expect(z.state).toBe('chase')
    const own = z.going
    expect(own).toBeGreaterThan(2.4)
    const back = Math.sin(z.yaw),
      side = Math.cos(z.yaw)
    for (let i = 0; i < 6; i++) {
      z.pushX = back * 3
      z.pushZ = side * 3
      s.step()
      expect(z.going).toBeGreaterThan(own * 0.75)
    }
  })
})
