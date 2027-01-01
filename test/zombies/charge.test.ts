import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { B } from '../../src/zombies/motion.ts'
import { Mode } from '../../src/zombies/sim.ts'
import { CHARGE } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

// The aisle below w1 has a clear shot down its length. Stepping behind
// the packing table to the player's right breaks it.
function aisle(own: boolean) {
  const s = stage({ seed: 3, boards: 0, captured: own })
  s.player.position.set(-3, 0, 3.6)
  const id = s.spawn('w1', 'run', 500)!
  Object.assign(s.rules, { foreman: { id, maxHealth: 500 } })
  const z = s.sim.list[0]
  for (let i = 0; i < 30 / STEP && !z.charging; i++) s.step()
  expect(z.charging).toBe(true)
  expect(z.mode).toBe(Mode.Stare)
  expect(
    s.log.some(
      row => row.t === s.ctx.now && row.name === 'zombie:growl' && (row.e as { mood: string }).mood === 'scream',
    ),
  ).toBe(true)
  return { s, z, at: (bone: number) => new Vector3().fromArray(z.wp, bone * 3) }
}

describe.each(captured ? [false, true] : [false])('Foreman with captured clips %s', own => {
  it('plants before a short charge and leaves the attack on its own wind-up', () => {
    const { s, z } = aisle(own),
      start = z.position.clone()
    s.run(CHARGE.wind - 2 * STEP)
    expect(z.position.distanceTo(start)).toBeLessThan(0.04)
    expect(z.brace).toBeGreaterThan(0.9)
    expect(z.gait).toBe('run')
    s.run(0.07)
    expect(z.gait).toBe('sprint')
    s.run(CHARGE.run)
    expect(z.position.distanceTo(start)).toBeGreaterThan(2)
    expect(z.gait).toBe('run')
    expect(z.charging).toBe(false)
    expect(z.brace).toBe(0)
    expect(s.stats.hurt).toBe(0)
  })

  it('checks the route again before launching', () => {
    const { s, z } = aisle(own)
    s.run(0.55)
    s.player.position.set(0.1, 0, 1.1)
    s.run(0.35)
    expect(z.charging).toBe(false)
    expect(z.gait).toBe('run')
  })

  it.each([0.42, CHARGE.wind + 0.2])('takes one hit at %s s to interrupt either phase', seconds => {
    const { s, z, at } = aisle(own)
    s.run(seconds)
    expect(z.charging).toBe(true)
    const dir = new Vector3(0, 0, -1)
    s.sim.damage({ id: z.id, part: 'torso', point: at(B.spine3), normal: dir.clone().negate(), distance: 3 }, 5, {
      by: 'gun',
      weapon: 'sidearm',
      dir,
      push: 1,
    })
    expect(z.charging).toBe(false)
    s.run(1, () => expect(z.gait).toBe('run'))
    expect(z.brace).toBe(0)
    expect(z.chargeAgain).toBeGreaterThan(s.ctx.now)
  })

  it('never resumes the charge after losing a leg', () => {
    const { s, z, at } = aisle(own)
    s.run(CHARGE.wind + 0.15)
    const bone = B.calfL,
      point = at(bone).lerp(at(bone + 1), 0.55),
      dir = new Vector3(0.6, -0.5, -0.2).normalize()
    const hit = { id: z.id, part: 'leg' as const, bone, point, normal: dir.clone().negate(), distance: 1 }
    s.sim.damage(hit, 160, { by: 'melee', weapon: 'cleaver', severs: true, dir, push: 7 })
    expect(z.gait).toBe('crawl')
    s.run(CHARGE.again + 1)
    expect(z.gait).toBe('crawl')
    expect(z.charging).toBe(false)
  })
})
