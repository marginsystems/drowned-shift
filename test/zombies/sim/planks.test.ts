import { describe, expect, it } from 'vitest'
import { Mode } from '../../../src/zombies/sim/drowned.ts'
import { stage } from '../stage.ts'

describe('coming abreast', () => {
  it('the arm goes back to the plank for the last of the pull, and the body with it', () => {
    const s = stage({ seed: 3, boards: 4 }),
      w = s.world.windows[0]
    s.spawn(w.id, 'walk', 100)
    let most = 0,
      late = 1,
      frames = 0
    s.run(40, () => {
      const z = s.sim.list[0]
      if (z.mode !== Mode.Pull) return
      const n = s.rules.boards.get(w.id) ?? 0
      if (n < 1) return
      most = Math.max(most, z.grope)
      if (z.pulled === 0 && z.since / z.until > 0.985) {
        frames++
        late = Math.min(late, 1 - z.grope)
      }
    })
    expect(most).toBe(1)
    expect(frames).toBeGreaterThan(0)
    expect(late).toBe(1)
  })
})
