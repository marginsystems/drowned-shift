import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B } from '../../../src/zombies/bones.ts'
import type { Drowned } from '../../../src/zombies/sim/drowned.ts'
import { LISTEN, WATCH } from '../../../src/zombies/tuning.ts'
import { rotate } from '../../../src/zombies/turns.ts'
import { stage } from '../stage.ts'

describe('what the falls brought to light', () => {
  it('one that listened looks at where you are, not at where you were when it last thought of you', () => {
    let seen = 0
    for (let seed = 1; seed <= 12 && seen < 3; seed++) {
      const s = stage({ seed, boards: 0, walk: true })
      let n = 0,
        z: Drowned | undefined
      for (let i = 0; i < 60 * 50 && !z; i++) {
        if (i % 90 === 0 && s.sim.alive < 6) s.spawn(s.world.windows[n++ % 3].id, 'walk', 1e9)
        s.step()
        z = s.sim.list.find(o => o.hark === 2 && o.since > o.until)
      }
      if (!z) continue
      const eye = s.player.eye(new THREE.Vector3()),
        l = Math.hypot(eye.x - z.position.x, eye.z - z.position.z)
      if (l < WATCH.lost + 0.5) continue

      z.see[0] = eye.x + ((eye.z - z.position.z) / l) * 4
      z.see[1] = eye.y
      z.see[2] = eye.z - ((eye.x - z.position.x) / l) * 4
      const turn = (s.ctx.now / WATCH.every) % 1
      z.seed = (((0.01 - turn + 38) % 1) + 1) / 37
      s.run(LISTEN.snap - 0.05)
      expect(z.hark).toBe(2)
      const f = new Float32Array(3)
      rotate(z.wq, B.head * 4, 0, 0, 1, f, 0)
      s.player.eye(eye)
      const dx = eye.x - z.wp[B.head * 3],
        dz = eye.z - z.wp[B.head * 3 + 2]
      const off = Math.atan2(f[0] * dz - f[2] * dx, f[0] * dx + f[2] * dz)
      expect(Math.abs(off), `seed ${seed}`).toBeLessThan(0.45)
      expect(Math.hypot(z.see[0] - eye.x, z.see[2] - eye.z)).toBeLessThan(0.1)
      seen++
    }
    expect(seen).toBeGreaterThan(1)
  }, 60000)
})
