import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { B } from '../../src/zombies/motion.ts'
import { RADIUS } from '../../src/zombies/tuning.ts'
import { stage } from './stage.ts'

// The same walker in the clear aisle every time. Compare the moving shoulders
// with a centre hit at the same gait phase to remove their usual sway.
function walker() {
  const s = stage({ seed: 3, boards: 0 })
  s.player.position.set(-3, 0, 3.6)
  s.spawn('w1', 'walk', 1000)
  const z = s.sim.list[0]
  for (let i = 0; i < 1500 && z.state !== 'chase'; i++) s.step()
  s.run(0.5)
  expect(z.state).toBe('chase')
  const at = (bone: number) => new Vector3().fromArray(z.wp, bone * 3)
  function shoot(dir: Vector3, offset = 0, push = 2.2, amount = 34, weapon = 'sidearm') {
    const point = at(B.spine3).addScaledVector(dir, -0.1)
    point.x += offset
    s.sim.damage({ id: z.id, part: 'torso', distance: 3, point, normal: dir.clone().negate() }, amount, {
      weapon,
      by: 'gun',
      dir,
      push,
    })
  }
  return { ...s, z, at, shoot }
}

describe('a shot into a moving chest', () => {
  it.each([-1, 1])('carries the walker along a side shot (%i X) and lets it recover', sign => {
    const s = walker(),
      { z } = s,
      start = z.position.clone()
    s.shoot(new Vector3(sign, 0, 0))
    expect(z.position.equals(start)).toBe(true)
    let far = 0,
      largest = 0
    const last = start.clone()
    s.run(0.28, () => {
      far = Math.max(far, sign * (z.position.x - start.x))
      largest = Math.max(largest, z.position.distanceTo(last))
      last.copy(z.position)
    })
    expect(far).toBeGreaterThan(0.03)
    expect(largest).toBeLessThan(0.12)
    const gap = z.position.distanceTo(s.player.position)
    s.run(1.5)
    expect(z.state).toBe('chase')
    expect(z.position.distanceTo(s.player.position)).toBeLessThan(gap - 0.25)
  })

  it('turns the struck shoulder back when the shot moves across the chest', () => {
    const turn = (x: number) => {
      const s = walker(),
        span = s.at(B.armL).sub(s.at(B.armR)).normalize()
      s.shoot(new Vector3(0, 0, -1), x)
      let yaw = 0
      for (let i = 0; i < 10; i++) {
        s.step()
        const across = s.at(B.armL).sub(s.at(B.armR)).normalize()
        yaw += span.z * across.x - span.x * across.z
      }
      return yaw / 10
    }
    const middle = turn(0)
    expect(turn(-0.13)).toBeLessThan(middle - 0.02)
    expect(turn(0.13)).toBeGreaterThan(middle + 0.02)
  })

  it('drives a sturdy target farther back with a shotgun and lets it regain its stride', () => {
    function retreat(push: number, amount: number, weapon: string) {
      const s = walker(),
        { z } = s,
        start = z.position.z
      s.shoot(new Vector3(0, 0, -1), 0, push, amount, weapon)
      let back = 0
      s.run(0.36, () => {
        back = Math.max(back, start - z.position.z)
      })
      expect(z.health).toBe(1000 - amount)
      s.run(1.2)
      expect(z.state).toBe('chase')
      expect(z.position.z).toBeGreaterThan(start - back + 0.15)
      return back
    }
    const pistol = retreat(2.2, 34, 'sidearm')
    expect(pistol).toBeGreaterThan(0.01)
    // Two pellets out of ten give 60% of the full shell's 8.5 m/s.
    const partial = retreat(5.1, 40, 'pump')
    expect(partial).toBeGreaterThan(pistol + 0.04)
    expect(retreat(8.5, 200, 'pump')).toBeGreaterThan(partial)
  })

  it('keeps a rapid burst inside the wall and resumes pursuit', () => {
    const s = walker(),
      { z } = s
    // West wall of the test room. Leave three centimetres to the capsule.
    const limit = -7 + 0.12 + RADIUS
    z.position.set(limit + 0.03, 0, -3.8)
    z.yaw = Math.PI
    z.snap = true
    s.player.position.set(limit + 0.03, 0, -0.65)
    s.step()
    let closest = Infinity
    for (let i = 0; i < 8; i++) {
      s.shoot(new Vector3(-1, 0, 0), 0, 1.2, 24, 'smg')
      s.run(4 * STEP, () => {
        closest = Math.min(closest, z.position.x)
      })
    }
    expect(closest).toBeCloseTo(limit, 3)
    expect(z.health).toBe(1000 - 8 * 24)
    const before = z.position.z
    s.run(1.3)
    expect(z.position.z).toBeGreaterThan(before + 0.15)
  })

  it('respects a harpoon pin and hands a lethal follow-up to the fall', () => {
    const s = walker(),
      { z } = s,
      pin = s.at(B.spine3)
    s.sim.pin(z.id, pin, 0.8)
    s.shoot(new Vector3(1, 0, 0))
    s.run(0.6)
    expect(Math.abs(s.at(B.spine3).x - pin.x)).toBeLessThan(0.12)
    s.run(0.4)
    s.shoot(new Vector3(-1, 0, 0))
    s.run(3 * STEP)
    s.shoot(new Vector3(0, 0, -1), 0, 8.5, 1500, 'pump')
    s.run(2)
    expect(z.state).toBe('dying')
    expect(s.at(B.spine3).y).toBeLessThan(0.6)
    expect(s.log.filter(e => e.name === 'zombie:die')).toHaveLength(1)
  })
})

it('steps away from the boards and returns to the same window', () => {
  const s = stage({ seed: 3, boards: 6 })
  s.spawn('w1', 'walk', 1000)
  const z = s.sim.list[0]
  for (let i = 0; i < 1500 && z.state !== 'window'; i++) s.step()
  expect(z.state).toBe('window')
  s.run(0.4)
  const start = z.position.z,
    point = new Vector3().fromArray(z.wp, B.spine3 * 3)
  s.sim.damage({ id: z.id, part: 'torso', point, normal: new Vector3(0, 0, 1), distance: 3 }, 34, {
    weapon: 'sidearm',
    dir: new Vector3(0, 0, -1),
    push: 2.2,
    by: 'gun',
  })
  s.run(0.14)
  expect(z.position.z).toBeLessThan(start - 0.09)
  expect(s.boards.get('w1')).toBe(6)
  s.run(4)
  expect(s.boards.get('w1')).toBeLessThan(6)
  expect(z.state).toBe('window')
})

it('releases the boards even on a short braced step during a burst', () => {
  const s = stage({ seed: 3, boards: 6 })
  s.spawn('w1', 'walk', 1000)
  const z = s.sim.list[0]
  for (let i = 0; i < 1500 && z.state !== 'window'; i++) s.step()
  expect(z.state).toBe('window')
  // Light, steep rounds allow the grip to return before the brace wears off.
  const dir = new Vector3(0, -1, -0.2).normalize()
  function tap() {
    const point = new Vector3().fromArray(z.wp, B.spine3 * 3)
    s.sim.damage({ id: z.id, part: 'torso', point, normal: dir.clone().negate(), distance: 3 }, 12, {
      weapon: 'smg',
      dir,
      push: 0.4,
      by: 'gun',
    })
  }
  tap()
  s.run(4 * STEP)
  tap()
  s.run(11 * STEP)
  expect(z.state).toBe('window')
  const at = z.position.z
  tap()
  expect(z.impact.drive).toBeGreaterThan(0.5)
  expect(z.state).toBe('outside')
  s.step()
  expect(z.position.z).toBeLessThan(at)
  s.run(1)
  expect(z.state).toBe('window')
})

it('uses the rays that hit the body once even if the centre of the cone missed', () => {
  const s = walker(),
    { z } = s,
    origin = z.position.clone()
  const pellet = (dx: number, damage: number) => ({
    damage,
    hit: {
      id: z.id,
      point: s.at(B.spine3),
      normal: new Vector3(-dx, 0, 0),
      distance: 3,
      part: 'torso' as const,
      dx,
      dy: 0,
      dz: 0,
    },
  })
  const pellets = [pellet(1, 10), pellet(-1, 30)]
  s.sim.damage(pellets[0].hit, 40, { by: 'gun', weapon: 'pump', dir: new Vector3(0, 0, -1), push: 5.1, pellets })
  pellets[1].hit.dx = 1
  s.run(0.2)
  expect(z.position.x).toBeLessThan(origin.x - 0.09)
  expect(Math.abs(z.position.z - origin.z)).toBeLessThan(0.02)
  expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(1)
})
