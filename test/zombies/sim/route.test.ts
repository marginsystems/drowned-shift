import { describe, expect, it } from 'vitest'
import { Mode } from '../../../src/zombies/sim/drowned.ts'
import { stage } from '../stage.ts'

describe('coming abreast', () => {
  it('a fast one goes past a slow one right in front of it, with the player far away', () => {
    let near = 9,
      slow = 0
    for (let seed = 1; seed <= 12; seed++) {
      const s = stage({ seed, walk: true, boards: 0 }),
        P = s.player.position.set(-6.3, 0, -3)
      s.spawn(s.world.windows[0].id, 'walk', 100)
      s.spawn(s.world.windows[0].id, 'run', 100)
      let both = false
      for (let k = 0; k < 60 && !both; k++) {
        s.run(0.5, () => {
          s.player.health = 100
        })
        both = s.sim.list.length === 2 && s.sim.list.every(z => z.mode === Mode.Chase)
      }
      expect(both).toBe(true)
      const [a, b] = s.sim.list
      a.position.set(1, 0, -3)
      b.position.set(4, 0, -3)
      a.speed *= 0.3
      let t = 0,
        passed = -1
      s.run(7, () => {
        s.player.health = 100
        P.set(-6.3, 0, -3)
        t += 1 / 60
        if (passed < 0) {
          if (Math.abs(b.position.x - a.position.x) < 0.1) near = Math.min(near, Math.abs(b.position.z - a.position.z))
          if (b.position.x < a.position.x - 0.5) passed = t
        }
      })
      slow = Math.max(slow, passed < 0 ? 9 : passed)
    }
    expect(slow).toBeLessThan(5)
    expect(near).toBeGreaterThan(0.45)
  })
})
