import { Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { part } from '../../src/zombies/hits.ts'
import { B } from '../../src/zombies/motion.ts'
import { captured, stage } from './stage.ts'

// Replay the same gait phase with the other side struck. World translation,
// the shared torso recoil and the normal bend of the walking leg cancel out.
function replay(bone: number, how: 'single' | 'follow-up' | 'shell' = 'single') {
  const s = stage({ seed: 3, boards: 0 })
  s.player.position.set(-3, 0, 3.6)
  s.spawn('w1', 'walk', 1000)
  const z = s.sim.list[0]
  for (let i = 0; i < 1500 && z.state !== 'chase'; i++) s.step()
  s.run(0.5)
  expect(z.state).toBe('chase')

  const at = (b: number) => new Vector3().fromArray(z.wp, 3 * b)
  const dir = new Vector3(0, 0, -1)
  function hit(b: number) {
    const point = at(b)
    if (b === B.clavL || b === B.clavR) point.lerp(at(b + 1), 0.85)
    point.addScaledVector(dir, -0.06)
    return { id: z.id, part: part(b), bone: b, point, distance: 3, normal: dir.clone().negate() }
  }
  const shoot = (b: number) => s.sim.damage(hit(b), 34, { by: 'gun', weapon: 'sidearm', dir, push: 2.2 })
  if (how === 'follow-up') {
    shoot(B.calfL)
    s.run(7 * STEP)
  }
  const from = z.position.clone()
  if (how === 'shell') {
    const torso = hit(B.spine2),
      limb = hit(bone)
    const pellets = [
      { hit: torso, damage: 20 },
      { hit: limb, damage: 20 },
    ]
    s.sim.damage(torso, 40, { by: 'gun', weapon: 'pump', dir, push: 5.1, pellets, also: [limb.point] })
    // Weapons borrow these vectors until damage returns.
    limb.point.set(0, 0, 0)
  } else shoot(bone)
  expect(z.position.equals(from)).toBe(true)

  // Flexion in radians, zero for a straight leg. Measure upper arm retreat
  // relative to the ribs, including movement of the collarbone. At the back
  // of the swing a nearly horizontal humerus has very little travel left.
  function knee(calf: number) {
    const joint = at(calf)
    return joint
      .clone()
      .sub(at(calf - 1))
      .angleTo(at(calf + 1).sub(joint))
  }
  function arm(shoulder: number) {
    const undo = new Quaternion().fromArray(z.wq, 4 * B.spine3).invert()
    return -at(shoulder + 1)
      .sub(at(B.spine3))
      .applyQuaternion(undo).z
  }
  const frames = Array.from({ length: 90 }, () => {
    s.step()
    return { kneeL: knee(B.calfL), kneeR: knee(B.calfR), armL: arm(B.armL), armR: arm(B.armR) }
  })
  const hits = how === 'follow-up' ? 2 : 1
  expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(hits)
  expect(z.health).toBe(1000 - (how === 'shell' ? 40 : 34 * hits))
  expect(z.gait).toBe('walk')
  expect(z.state).toBe('chase')
  expect(z.position.z).toBeGreaterThan(from.z)
  return frames
}

type Frames = ReturnType<typeof replay>
function response(struck: Frames, other: Frames, key: keyof Frames[number], minimum: number, settled: number) {
  const delta = struck.map((frame, i) => frame[key] - other[i][key])
  // A single bad pose must never pass as a visible reaction.
  const sustained = delta.slice(0, 16).map((d, i) => Math.min(d, delta[i + 1], delta[i + 2]))
  expect(Math.max(...sustained), key).toBeGreaterThan(minimum)
  const late = delta.slice(-12)
  expect(late.reduce((sum, d) => sum + Math.abs(d), 0) / late.length, key).toBeLessThan(settled)
}

describe('a local hit on a walking target', () => {
  it('folds the struck knee and straightens into the stride', () => {
    const l = replay(B.calfL),
      r = replay(B.calfR)
    response(l, r, 'kneeL', 0.23, 0.1)
    response(r, l, 'kneeR', 0.23, 0.1)
  })

  it('also folds the knee hit by a secondary pellet in a torso shot', () => {
    const l = replay(B.thighL, 'shell'),
      r = replay(B.thighR, 'shell')
    response(l, r, 'kneeL', 0.23, 0.1)
    response(r, l, 'kneeR', 0.23, 0.1)
  })

  it.each(['single', 'follow-up', 'shell'] as const)('throws the struck arm back at the shoulder (%s)', how => {
    const l = replay(B.armL, how),
      r = replay(B.armR, how)
    const minimum = how === 'shell' ? 0.012 : 0.025
    response(l, r, 'armL', minimum, 0.02)
    response(r, l, 'armR', minimum, 0.02)
  })

  it('responds at the top of the shoulder even where the collarbone counts as torso', () => {
    const l = replay(B.clavL),
      r = replay(B.clavR)
    response(l, r, 'armL', 0.015, 0.02)
    response(r, l, 'armR', 0.015, 0.02)
  })
})

it.skipIf(!captured)('lands a sprinter caught with both feet in the air', () => {
  const s = stage({ seed: 2, boards: 0, captured: true })
  s.player.position.set(-3, 0, 3.6)
  s.spawn('w1', 'sprint', 10000)
  const z = s.sim.list[0]
  for (let i = 0; i < 1800 && z.state !== 'chase'; i++) s.step()
  s.run(0.21)
  const at = (b: number) => new Vector3().fromArray(z.wp, 3 * b)
  const lowerToe = () => Math.min(at(B.ballL).y, at(B.ballR).y) - z.position.y
  const bend = () =>
    at(B.calfL)
      .sub(at(B.thighL))
      .angleTo(at(B.footL).sub(at(B.calfL)))
  const start = bend()
  expect(lowerToe()).toBeGreaterThan(0.12)
  const dir = new Vector3(Math.sin(z.yaw), 0, Math.cos(z.yaw))
  const hit = {
    id: z.id,
    part: part(B.calfL),
    bone: B.calfL,
    point: at(B.calfL),
    normal: dir.clone().negate(),
    distance: 3,
  }
  s.sim.damage(hit, 22, { by: 'gun', weapon: 'smg', dir, push: 1.2 })
  s.run(4 * STEP)
  for (let i = 0; i < 4; i++) {
    expect(lowerToe()).toBeLessThan(0.075)
    expect(lowerToe()).toBeGreaterThan(-0.015)
    expect(bend() - start).toBeGreaterThan(0.18)
    s.step()
  }
})

it.skipIf(!captured)('drives a raised elbow away from a side shot during a claw swing', () => {
  function attack(fire: boolean) {
    const s = stage({ seed: 1, boards: 0, captured: true })
    s.player.position.set(-3, 0, 3.6)
    s.spawn('w1', 'walk', 2000)
    const z = s.sim.list[0]
    for (let i = 0; i < 2100 && z.state !== 'attack'; i++) s.step()
    s.run(0.85 * z.wind)
    expect(z.state).toBe('attack')
    const at = (b: number) => new Vector3().fromArray(z.wp, 3 * b)
    const dir = new Vector3(Math.sin(z.yaw - 1.2), 0, Math.cos(z.yaw - 1.2))
    const point = at(B.clavR).lerp(at(B.armR), 0.86)
    const hit = { id: z.id, part: part(B.clavR), bone: B.clavR, point, distance: 1, normal: dir.clone().negate() }
    if (fire) s.sim.damage(hit, 30, { by: 'gun', weapon: 'sidearm', dir, push: 2.2 })
    return Array.from({ length: 14 }, () => {
      s.step()
      return at(B.foreR).sub(at(B.spine3)).dot(dir)
    })
  }
  const hit = attack(true),
    free = attack(false)
  const extra = hit.map((d, i) => d - free[i])
  expect(extra.filter(d => d > 0.05).length).toBeGreaterThan(3)
})
