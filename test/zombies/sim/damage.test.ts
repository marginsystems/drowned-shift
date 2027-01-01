import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../../src/contract.ts'
import { B } from '../../../src/zombies/bones.ts'
import { Mode } from '../../../src/zombies/sim/drowned.ts'
import { CLAW } from '../../../src/zombies/tuning.ts'
import { captured, stage } from '../stage.ts'

function encounter(gait: Gait = 'walk', health = 90, own = false) {
  const s = stage({ boards: 0, captured: own })
  s.spawn('w1', gait, health)
  const z = s.sim.list[0]
  for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
  expect(z.state).toBe('chase')
  s.run(0.3)
  const dir = new Vector3(0.65, -0.5, -0.2).normalize()
  const at = (bone: number) => new Vector3().fromArray(z.wp, bone * 3)
  const cut = (bone: number, damage = 164, fraction = 0.58) => {
    const point = at(bone).lerp(at(bone + 1), fraction)
    const hit = { id: z.id, part: 'leg' as const, bone, point, distance: 1, normal: dir.clone().negate() }
    s.sim.damage(hit, damage, { weapon: 'cleaver', by: 'melee', severs: true, push: 7, dir })
    return hit
  }
  return { s, z, at, cut, dir }
}

describe.each(captured ? [false, true] : [false])('cleaver pursuit with captured clips %s', own => {
  it.each([B.thighL, B.thighR, B.calfL, B.calfR, B.footL, B.footR])(
    'separates bone %i, hits the floor and follows a moving player',
    bone => {
      const { s, z, cut, at } = encounter('walk', 90, own)
      const high = at(B.pelvis).y
      cut(bone)
      expect(z.gait).toBe('crawl')
      expect(z.health).toBeCloseTo(36)
      expect(z.stump[bone]).toBeCloseTo(0.58)
      expect(z.gone[bone + 1]).toBe(1)
      expect(z.gone[bone < B.thighR ? B.ballR : B.ballL]).toBe(0)
      expect(z.fall.on).toBe(true)
      expect(s.log.find(e => e.name === 'zombie:hit')?.e).toMatchObject({ damage: 54, lethal: false })
      let low = high
      for (let i = 0; i < 2 / STEP && z.fall.on; i++) {
        s.step()
        low = Math.min(low, at(B.pelvis).y)
        expect(z.wp.every(Number.isFinite)).toBe(true)
      }
      expect(low).toBeLessThan(high - 0.25)
      expect(z.fall.on).toBe(false)
      expect(z.mode).toBe(Mode.Chase)
      s.player.position.set(-2.5, 0, 1)
      const distance = () => s.player.position.distanceTo(z.position)
      const before = distance()
      for (let i = 0; i < 30 / STEP && !s.stats.hurt; i++) {
        s.step()
        if (z.mode === Mode.Up || z.gait !== 'crawl') throw Error('stood up after a cut')
      }
      expect(distance()).toBeLessThan(before)
      expect(s.stats.hurt).toBeGreaterThan(0)
      expect(at(B.head).y).toBeLessThan(1)
      expect(s.log.filter(e => e.name === 'zombie:swing').at(-1)?.e).toMatchObject({
        hit: true,
        at: { y: expect.closeTo(z.position.y + CLAW.leg, 2) as number },
      })
      expect(s.log.some(e => e.name === 'zombie:die')).toBe(false)
    },
  )
})

it('interrupts a running attack and never delivers the old strike as the body falls', () => {
  const { s, z, cut } = encounter('run')
  for (let i = 0; i < 1800 && z.state !== 'attack'; i++) s.step()
  expect(z.state).toBe('attack')
  const swings = () => s.log.filter(e => e.name === 'zombie:swing').length
  const before = swings()
  cut(B.thighR, 394)
  s.run(0.75)
  expect(z.health).toBeCloseTo(36)
  expect(swings()).toBe(before)
  expect(z.gait).toBe('crawl')
})

it('keeps a fall in progress through a second cut and rejects a lost foot', () => {
  const { z, cut, s } = encounter('sprint', 950)
  cut(B.thighL)
  s.run(0.17)
  const since = z.since,
    hp = z.health
  cut(B.footL)
  expect(z.health).toBe(hp)
  cut(B.calfR)
  expect(z.since).toBe(since)
  expect(z.health).toBe(hp - 164)
  expect(s.sim.arms.slots.filter(a => a.body >= 0)).toHaveLength(2)
  expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(2)
  s.run(2)
  expect(z.gait).toBe('crawl')
  expect(z.fall.on).toBe(false)
  expect(z.gone[B.ballL] && z.gone[B.ballR]).toBe(1)
})

it('allows a fatal first chop on a wounded victim and keeps the correct length of shin', () => {
  const { s, z, cut } = encounter()
  z.health = 18
  cut(B.calfR)
  expect(z.alive).toBe(false)
  expect(z.stump[B.calfR]).toBeCloseTo(0.58)
  expect(z.gone[B.calfR]).toBe(0)
  expect(s.sim.arms.slots.filter(a => a.body >= 0)).toHaveLength(1)
  expect(s.log.filter(e => e.name === 'zombie:die')).toHaveLength(1)
})

it('keeps a falling victim vulnerable to a follow-up head strike and clears wounds on reuse', () => {
  const { s, z, at, cut, dir } = encounter()
  cut(B.thighR)
  s.run(0.2)
  s.sim.damage({ id: z.id, part: 'head', point: at(B.head), normal: dir, distance: 1 }, 1, {
    by: 'melee',
    weapon: 'cleaver',
    dir,
    push: 4,
    severs: true,
  })
  expect(z.alive).toBe(false)
  expect(z.gone[B.head]).toBe(1)
  expect(s.log.filter(e => e.name === 'zombie:die')).toHaveLength(1)
  s.sim.reset()
  s.spawn('w1')
  expect(z.stump.some(Boolean)).toBe(false)
  expect(z.fall.detached).toBe(0)
  expect(z.gait).toBe('walk')
})
