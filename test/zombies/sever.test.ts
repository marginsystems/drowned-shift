import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { plainBody } from '../../src/zombies/fallback.ts'
import { B, BONES } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import { SEVER, SLOTS } from '../../src/zombies/tuning.ts'
import { View } from '../../src/zombies/view.ts'
import { files, stage } from './stage.ts'

const p = (z: { wp: Float32Array }, bone: number) => new Vector3().fromArray(z.wp, 3 * bone)
function target(health = 350, plain = false) {
  const s = stage({ boards: 0, plain }), rig = files(plain).rig, sim = s.sim
  s.spawn('w1', 'walk', health)
  const z = sim.list[0]
  for (let i = 0; i < 1500 && z.state !== 'chase'; i++) s.step()
  // Use the shipped bind pose, two metres in front of the eye, in the open by the aisle.
  z.wp.set(rig.bodies[z.body].rest); z.wq.fill(0); z.position.set(-3, 0, 1); z.size = 1; z.yaw = Math.PI
  for (let i = 0; i < BONES; i++) { p(z, i).add(z.position).toArray(z.wp, 3 * i); z.wq[i * 4 + 3] = 1 }
  z.pp.set(z.wp); z.pq.set(z.wq)
  const dir = new Vector3(0, 0, -1), aim = (bone: number) => p(z, bone).lerp(p(z, bone + 1), 0.58).addScaledVector(dir, -2)
  function shoot(bone: number, amount: number) {
    const from = aim(bone), hit = sim.ray(from, dir, 4)[0]
    expect(hit?.part).toBe('arm')
    sim.damage(hit, amount, { weapon: 'carbine', dir, by: 'gun', push: 3 })
    return { hit, from }
  }
  return { s, sim, z, dir, shoot, rig, aim }
}

describe('a lethal blade strike', () => {
  it.each([B.armL, B.armR, B.foreL, B.foreR])('takes the arm from the struck bone %i down', bone => {
    const { z, sim, aim, dir } = target(80), hit = sim.ray(aim(bone), dir, 4)[0]
    const left = bone < B.armR, upper = left ? B.armL : B.armR, other = left ? B.armR : B.armL
    expect(hit.part).toBe('arm')
    sim.damage(hit, 100, { weapon: left ? 'machete' : 'saw', by: 'melee', dir, push: 3, severs: true })
    expect(z.alive).toBe(false)
    const arm = sim.arms.slots[0]
    for (let i = 0; i < 3; i++) {
      expect(z.gone[upper + i]).toBe(+(upper + i >= bone))
      expect(arm.gone[upper + i]).toBe(+(upper + i < bone))
      expect(z.gone[other + i]).toBe(0)
    }
  })
})

describe('a bullet in the arm', () => {
  it('the hand across the face takes the shot on its own side. The next one through the gap reaches the face', () => {
    const { sim, z, dir } = target()
    const head = p(z, B.head), left = p(z, B.foreL)
    left.set(head.x + 0.12, head.y + 0.04, head.z + 0.33).toArray(z.wp, B.foreL * 3)
    left.x -= 0.28; left.toArray(z.wp, B.handL * 3)
    const from = left.clone().add(new Vector3(0.11, 0, 2)), hit = sim.ray(from, dir, 3)[0]
    expect(hit.part).toBe('arm')
    sim.damage(hit, 120, { weapon: 'lever', by: 'gun', dir, push: 4 })
    expect(z.gone[B.foreL]).toBe(1); expect(z.gone[B.foreR]).toBe(0); expect(z.gone[B.armL]).toBe(0)
    expect(sim.ray(from, dir, 3)[0]?.part).toBe('head')
  })

  it.each([B.armL, B.armR, B.foreL, B.foreR])('breaks only the part under the shot, bone %i, and retains the outfit and fingers', bone => {
    const { z, sim, shoot, dir } = target(), left = bone < B.armR, upper = left ? B.armL : B.armR
    const { hit, from } = shoot(bone, 100), arm = sim.arms.slots[0], hand = upper + 2, first = left ? B.indexL : B.indexR
    expect(z.alive).toBe(true); expect(z.state).toBe('stagger'); expect(z.health).toBe(250)
    expect(arm.body).toBe(z.body); expect(arm.outfit).toBe(z.outfit); expect(arm.wounds.seen).toEqual(z.wounds.seen)
    for (let i = 0; i < BONES; i++) {
      const cut = (i >= bone && i <= hand) || (i >= first && i < first + 10)
      expect(z.gone[i]).toBe(+cut); expect(arm.gone[i]).toBe(+!cut)
      if (cut) expect(p(arm, i).distanceTo(p(z, i))).toBeLessThan(1e-6)
    }
    expect(sim.ray(from, dir, 4)).toHaveLength(0)
    expect(sim.near(from, dir, 3, 0.02)).toHaveLength(0)
    sim.damage(hit, 100, { weapon: 'lever', by: 'gun', dir, push: 3 })
    expect(z.health).toBe(250); expect(sim.arms.slots[1].body).toBe(-1)
  })

  it('keeps light hits on opposite arms separate and can later knock off the rest of a shortened arm', () => {
    const { z, sim, shoot } = target(170)
    shoot(B.foreL, 43); shoot(B.foreR, 43); expect(z.gone.some(Boolean)).toBe(false)
    shoot(B.foreL, 43); expect(z.gone[B.handL]).toBe(1); expect(z.gone[B.handR]).toBe(0)
    shoot(B.armL, 45)
    expect(z.alive).toBe(false)
    const [hand, upper] = sim.arms.slots
    expect(hand.gone[B.foreL]).toBe(0); expect(upper.gone[B.foreL]).toBe(1); expect(upper.gone[B.armL]).toBe(0)
    expect(upper.gone[B.indexL]).toBe(1)
  })

  it('leaves the correct hit on a direct partial shotgun pattern with a single damage event', () => {
    const { z, sim, s, aim, dir } = target(100)
    const hit = sim.ray(aim(B.armR), dir, 4)[0], also = Array.from({ length: 3 }, (_, i) => hit.point.clone().add(new Vector3(0, 0.003 * (i + 1), 0)))
    sim.damage(hit, 64, { weapon: 'pump', by: 'gun', dir, push: 5, also })
    expect(z.health).toBe(36); expect(z.gone[B.armR]).toBe(1); expect(z.gone[B.armL]).toBe(0)
    expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(1)
  })

  it('excludes head damage from a grazed arm and keeps coincident pellets on their own bones', () => {
    const { z, sim, s, aim, dir } = target(350)
    const left = sim.ray(aim(B.armL), dir, 4)[0], right = sim.ray(aim(B.foreR), dir, 4)[0]
    const head = sim.ray(p(z, B.head).addScaledVector(dir, -2), dir, 4)[0]
    expect(head.part).toBe('head')
    z.hurtArm[B.armL] = 62
    const pellets = [{ hit: head, damage: 46 }, { hit: left, damage: 16 }, { hit: right, damage: 12 }, { hit: right, damage: 12 }]
    sim.damage(head, 86, { weapon: 'pump', by: 'gun', dir, push: 2, also: [left.point, right.point], pellets })
    expect(z.health).toBe(264); expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(1)
    expect(z.hurtArm[B.armL]).toBe(78); expect(z.hurtArm[B.foreR]).toBe(24); expect(z.gone.some(Boolean)).toBe(false)
    sim.damage(left, 8, { weapon: 'pump', by: 'gun', dir, push: 2 })
    expect(z.gone[B.armL]).toBe(1); expect(z.gone[B.foreR]).toBe(0)
  })

  it('carries a fatal hit through the fall, lands, and never hangs from a pooled body', () => {
    const { z, sim, s, shoot } = target(80)
    shoot(B.armR, 120); const arm = sim.arms.slots[0], elbow = p(arm, B.foreR), length = elbow.distanceTo(p(arm, B.handR))
    expect(s.log.find(e => e.name === 'zombie:die')?.e).toMatchObject({ part: 'arm', gibbed: true })
    let worst = 0
    s.run(3, () => {
      expect(z.gone[B.armR]).toBe(1)
      worst = Math.max(worst, Math.abs(p(arm, B.foreR).distanceTo(p(arm, B.handR)) - length))
    })
    expect(worst).toBeLessThan(0.015)
    expect(z.fall.detached).toBe((1 << P.foreR) | (1 << P.handR))
    expect(p(z, B.handR).y).toBeGreaterThan(-0.08) // Still a valid pose when gore is off.
    expect(p(arm, B.handR).y).toBeGreaterThan(0.015); expect(p(arm, B.handR).y).toBeLessThan(0.105)
    expect(p(arm, B.foreR).distanceTo(elbow)).toBeGreaterThan(0.9)
    const last = arm.wp.slice()
    s.run(0.2); expect(arm.wp).toEqual(last)
    for (let t = 0; t < SEVER.seconds; t += STEP) sim.arms.step(s.world, STEP)
    expect(arm.body).toBe(-1)
    sim.reset(); s.spawn('w1')
    expect(z.fall.detached).toBe(0)
    expect(sim.list[0]).toBe(z); expect(z.hurtArm.some(Boolean)).toBe(false); expect(z.gone.some(Boolean)).toBe(false)
  })

  it('strikes with the remaining arm, then has to get much closer to bite', () => {
    const { z, sim, s, dir } = target()
    sim.arms.release(z, B.armL, dir, 3)
    let swipes = 0
    s.run(14, () => {
      if (z.state === 'attack' && z.grope > 0.5) { expect(z.palm).toBe(true); swipes++ }
    })
    expect(swipes).toBeGreaterThan(0)
    sim.arms.release(z, B.foreR, dir, 3)
    let hurt = s.stats.hurt
    const before = hurt
    s.run(7, () => {
      if (s.stats.hurt > hurt) {
        expect(z.position.distanceTo(s.player.position)).toBeLessThanOrEqual(SEVER.bite)
        hurt = s.stats.hurt
      }
    })
    expect(hurt).toBeGreaterThan(before)
  })

  it('closes both surfaces at the cut in the bone texture and keeps the detached pose out of gore-off draws', () => {
    const { z, sim, shoot, rig, s } = target(160, true)
    const v = new View(rig, plainBody(), SLOTS + SEVER.keep), camera = new PerspectiveCamera(70, 1.6, 0.1, 80)
    camera.position.set(-3, 1.2, 3)
    shoot(B.armL, 100)
    v.frame(sim.shown, 1, camera, 9, s.ctx.now)
    const data = (v as unknown as { data: Float32Array }).data, width = data.length / (SLOTS + SEVER.keep + 1)
    const joint = (row: number, bone: number) => data.slice(row * width + bone * 8 + 4, row * width + bone * 8 + 8)
    expect(joint(0, B.armL)).toEqual(joint(0, B.pinkyL)); expect(joint(0, B.armL)[3]).toBe(0)
    expect(joint(SLOTS, B.armL)[3]).toBeGreaterThan(0); expect(joint(SLOTS, B.pelvis)).toEqual(joint(SLOTS, B.head))
    expect(p(sim.arms.slots[0], B.pelvis).distanceTo(p(z, B.armL))).toBeLessThan(0.03)
    v.frame(sim.all, 1, camera, 9, s.ctx.now, false)
    expect(joint(0, B.armL)[3]).toBeGreaterThan(0)
    sim.reset()
    expect(sim.arms.slots.every(a => a.body === -1)).toBe(true)
  })
})
