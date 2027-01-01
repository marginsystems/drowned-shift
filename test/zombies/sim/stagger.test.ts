import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B } from '../../../src/zombies/bones.ts'
import { shoot } from '../hunter.ts'
import { captured, stage } from '../stage.ts'

describe.each(captured ? [false, true] : [false])('a stagger, captured motion: %s', own => {
  it.each(['walk', 'run', 'sprint'] as const)('keeps its feet on the floor and its hips up: %s', gait => {
    const from = new THREE.Vector3()
    let seen = 0
    for (const push of [1, 3.4, 4, 5.4])
      for (const front of [1, -1])
        for (let seed = 1; seed < 4; seed++) {
          const s = stage({ seed, captured: own, boards: 0 })
          s.spawn('w1', gait, 1000)
          const z = s.sim.list[0]
          for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
          s.run(0.4 + seed * 0.13)
          const hips = z.wp[1] - z.position.y
          shoot(s, z, B.spine3, from.set(-Math.sin(z.yaw) * front, 0, -Math.cos(z.yaw) * front), 400, push)
          expect(z.state).toBe('stagger')
          for (let i = 0; i < 60; i++) {
            s.step()
            if (z.state !== 'stagger' && i > 40) break
            seen++
            const foot = Math.min(z.wp[B.footL * 3 + 1], z.wp[B.footR * 3 + 1]) - z.position.y,
              head = z.wp[B.head * 3 + 1] - z.wp[1],
              what = `push ${push} ${front > 0 ? 'front' : 'back'} seed ${seed} step ${i}`
            expect(foot, 'foot, ' + what).toBeLessThan(0.3)
            expect(z.wp[1] - z.position.y, 'hips, ' + what).toBeGreaterThan(hips * 0.7)
            expect(head, 'head over the hips, ' + what).toBeGreaterThan(0.1)
          }
        }
    expect(seen).toBeGreaterThan(24 * 25)
  })
})
