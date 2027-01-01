import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { B, BONES } from '../../src/zombies/bones.ts'
import { plainBody } from '../../src/zombies/fallback.ts'
import { P } from '../../src/zombies/points.ts'
import { RIMS } from '../../src/zombies/skin.ts'
import { SEVER, SLOTS } from '../../src/zombies/tuning.ts'
import { View } from '../../src/zombies/view.ts'
import { files, stage } from './stage.ts'

const p = (z: { wp: Float32Array }, bone: number) => new Vector3().fromArray(z.wp, 3 * bone)

function target(health = 350, plain = false) {
  const s = stage({ boards: 0, plain }),
    rig = files(plain).rig,
    sim = s.sim
  s.spawn('w1', 'walk', health)
  const z = sim.list[0]
  for (let i = 0; i < 1500 && z.state !== 'chase'; i++) s.step()

  z.wp.set(rig.bodies[z.body].rest)
  z.wq.fill(0)
  z.position.set(-3, 0, 1)
  z.size = 1
  z.yaw = Math.PI
  for (let i = 0; i < BONES; i++) {
    p(z, i)
      .add(z.position)
      .toArray(z.wp, 3 * i)
    z.wq[i * 4 + 3] = 1
  }
  z.pp.set(z.wp)
  z.pq.set(z.wq)
  const dir = new Vector3(0, 0, -1),
    aim = (bone: number) =>
      p(z, bone)
        .lerp(p(z, bone + 1), 0.58)
        .addScaledVector(dir, -2)

  function shoot(bone: number, amount: number) {
    const from = aim(bone),
      hit = sim.ray(from, dir, 4)[0]
    expect(hit?.part).toBe('arm')
    sim.damage(hit, amount, { weapon: 'carbine', dir, by: 'gun', push: 3 })
    return { hit, from }
  }

  return { s, sim, z, dir, shoot, rig, aim }
}

describe('a lethal blade strike', () => {
  it.each([B.armL, B.armR, B.foreL, B.foreR])('takes the arm from the struck bone %i down', bone => {
    const { z, sim, aim, dir } = target(80),
      hit = sim.ray(aim(bone), dir, 4)[0]
    const left = bone < B.armR,
      upper = left ? B.armL : B.armR,
      other = left ? B.armR : B.armL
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

describe('a cleaver follows the point along the arm', () => {
  const cut = { weapon: 'cleaver', by: 'melee', push: 4, severs: true } as const

  it.each([B.armL, B.armR, B.foreL, B.foreR])(
    'cuts bone %i at contact even on a survivor, with no damage to the other side',
    bone => {
      const { z, sim, dir, s } = target(),
        other = bone < B.armR ? B.armR : B.armL

      const side = bone < B.armR ? 1 : -1,
        base = p(z, bone)
      const at = (t: number) => base.clone().add(new Vector3(side * 0.3 * t, 0, 0))
      at(1).toArray(z.wp, (bone + 1) * 3)
      z.pp.set(z.wp)
      const through = (t: number) => sim.ray(at(t).addScaledVector(dir, -1), dir, 2)[0]
      const hit = through(0.61)
      expect(hit.part).toBe('arm')
      sim.damage(hit, 164, { ...cut, dir })
      expect(z.health).toBe(186)
      expect(z.stump[bone]).toBeCloseTo(0.61, 5)
      expect(z.gone[bone + 1]).toBe(1)
      expect(z.gone[other + 2]).toBe(0)
      const arm = sim.arms.slots[0]
      expect(p(arm, B.pelvis).distanceTo(at(0.61))).toBeLessThan(0.00001)
      expect(p(arm, bone + 1).distanceTo(at(1))).toBeLessThan(0.00001)
      expect(through(0.6)?.part).toBe('arm')
      expect(through(0.62)).toBeUndefined()
      const face = sim.ray(at(1), new Vector3(-side, 0, 0), 1)[0]
      expect(face.point.distanceTo(at(0.61))).toBeLessThan(0.00001)
      expect(face.normal.x).toBeCloseTo(side)

      sim.damage(through(0.3), 200, { ...cut, dir })
      const piece = sim.arms.slots[1]
      expect(z.alive).toBe(false)
      expect(z.stump[bone]).toBeCloseTo(0.3, 5)
      expect(piece.gone[bone + 1]).toBe(1)
      expect(piece.stump[bone]).toBeCloseTo(0.61, 5)
      expect(sim.arms.slots[2].body).toBe(-1)
      expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(2)
      expect(s.log.find(e => e.name === 'zombie:die')?.e).toMatchObject({ part: 'arm', gibbed: true })
      s.run(0.6)
      expect(p(piece, B.pelvis).distanceTo(at(0.3))).toBeGreaterThan(0.3)
      expect(piece.wp.every(Number.isFinite)).toBe(true)
      sim.reset()
      s.spawn('w1')
      expect(z.stump.some(Boolean)).toBe(false)
    },
  )

  it.each(['capsule', 'skin'])(
    'cuts at the wrist on a %s hand hit and leaves a forearm that can still be hit',
    source => {
      const { z, sim, dir } = target()
      const elbow = p(z, B.foreL),
        wrist = p(z, B.handL)
      const from = (t: number) => elbow.clone().lerp(wrist, t).addScaledVector(dir, -1)
      const hit = sim.ray(from(1.25), dir, 2)[0]
      expect(hit.part).toBe('arm')
      if (source === 'skin') Object.assign(hit, { bone: B.handL })
      sim.damage(hit, 164, { ...cut, dir })
      expect(z.gone[B.handL]).toBe(1)
      expect(z.stump[B.foreL]).toBe(1)
      expect(sim.arms.slots[0].gone[B.foreL]).toBe(1)
      expect(sim.arms.slots[0].gone[B.handL]).toBe(0)
      expect(sim.ray(from(1.25), dir, 2)).toHaveLength(0)
      expect(sim.ray(from(0.5), dir, 2)[0]?.part).toBe('arm')
    },
  )

  it('lets a still-visible hand absorb damage with Blood off without duplicating the piece', () => {
    const { z, sim, dir, s, rig } = target(350, true)
    const view = new View(rig, plainBody(), sim.shown.length),
      camera = new PerspectiveCamera(70, 1.6, 0.1, 80)
    camera.position.set(-3, 1.2, 3)
    const hit = {
      id: z.id,
      part: 'arm',
      bone: B.handL,
      point: p(z, B.handL),
      normal: dir.clone().negate(),
      distance: 1,
      intact: true,
    } as const
    sim.damage(hit, 100, { ...cut, dir })
    expect(z.gone[B.handL]).toBe(1)
    view.frame(sim.all, 1, camera, 9, s.ctx.now, false)
    const visible = view.surfaceRay(sim.list, sim.tick, hit.point.clone().addScaledVector(dir, -1), dir, 2)
    expect(visible).toMatchObject({ part: 'arm', intact: true })

    const returnHit = { ...hit, intact: visible!.intact }
    sim.damage(returnHit, 100, { ...cut, dir })
    expect(z.health).toBe(150)
    expect(sim.arms.slots[1].body).toBe(-1)
  })

  it('closes the sleeve at one plane in both poses and restores the intact view with gore off', () => {
    const { sim, dir, s, rig, aim } = target(120, true)
    const hit = sim.ray(aim(B.armL), dir, 4)[0]
    sim.damage(hit, 164, { ...cut, dir })
    const v = new View(rig, plainBody(), sim.shown.length),
      camera = new PerspectiveCamera(70, 1.6, 0.1, 80)
    camera.position.set(-3, 1.2, 3)
    v.frame(sim.shown, 1, camera, 9, s.ctx.now)
    const data = v.data,
      width = data.length / (sim.shown.length + 1)
    const a = width - RIMS * 8,
      b = a + SLOTS * width
    for (let i = 0; i < 4; i++) expect(data[a + i]).toBeCloseTo(-data[b + i], 5)
    const centre = new Vector3().fromArray(data, a + 4)
    expect(centre.distanceTo(new Vector3().fromArray(data, b + 4))).toBeLessThan(0.00001)
    expect(centre.distanceTo(new Vector3().fromArray(data, B.foreL * 8 + 4))).toBeLessThan(0.00001)
    expect(data[a + 7]).toBe(B.armL)
    v.frame(sim.all, 1, camera, 9, s.ctx.now, false)
    expect(data[a + 7]).toBe(0)
    expect(data[B.foreL * 8 + 7]).toBeGreaterThan(0)
  })

  it('never takes an untouched arm with a lethal chest cut', () => {
    const { z, sim, dir, s } = target(70)
    const hit = sim.ray(p(z, B.spine2).addScaledVector(dir, -1), dir, 2)[0]
    expect(hit.part).toBe('torso')
    sim.damage(hit, 205, { ...cut, dir })
    expect(sim.arms.slots.every(a => a.body === -1)).toBe(true)
    expect(z.gone.some(Boolean)).toBe(false)
    expect(s.log.find(e => e.name === 'zombie:die')?.e).toMatchObject({ gibbed: false })
  })
})

describe('a bullet in the arm', () => {
  it('the hand across the face takes the shot on its own side. The next one through the gap reaches the face', () => {
    const { sim, z, dir } = target()
    const head = p(z, B.head),
      left = p(z, B.foreL)
    left.set(head.x + 0.12, head.y + 0.04, head.z + 0.33).toArray(z.wp, B.foreL * 3)
    left.x -= 0.28
    left.toArray(z.wp, B.handL * 3)
    const from = left.clone().add(new Vector3(0.11, 0, 2)),
      hit = sim.ray(from, dir, 3)[0]
    expect(hit.part).toBe('arm')
    sim.damage(hit, 120, { weapon: 'lever', by: 'gun', dir, push: 4 })
    expect(z.gone[B.foreL]).toBe(1)
    expect(z.gone[B.foreR]).toBe(0)
    expect(z.gone[B.armL]).toBe(0)
    expect(sim.ray(from, dir, 3)[0]?.part).toBe('head')
  })

  it.each([B.armL, B.armR, B.foreL, B.foreR])(
    'breaks only the part under the shot, bone %i, and retains the outfit and fingers',
    bone => {
      const { z, sim, shoot, dir } = target(),
        left = bone < B.armR,
        upper = left ? B.armL : B.armR
      const { hit, from } = shoot(bone, 100),
        arm = sim.arms.slots[0],
        hand = upper + 2,
        first = left ? B.indexL : B.indexR
      expect(z.alive).toBe(true)
      expect(z.state).toBe('stagger')
      expect(z.health).toBe(250)
      expect(arm.body).toBe(z.body)
      expect(arm.outfit).toBe(z.outfit)
      expect(arm.wounds.seen).toEqual(z.wounds.seen)
      for (let i = 0; i < BONES; i++) {
        const cut = (i >= bone && i <= hand) || (i >= first && i < first + 10)
        expect(z.gone[i]).toBe(+cut)
        expect(arm.gone[i]).toBe(+!cut)
        if (cut) expect(p(arm, i).distanceTo(p(z, i))).toBeLessThan(1e-6)
      }
      expect(sim.ray(from, dir, 4)).toHaveLength(0)
      expect(sim.near(from, dir, 3, 0.02)).toHaveLength(0)
      sim.damage(hit, 100, { weapon: 'lever', by: 'gun', dir, push: 3 })
      expect(z.health).toBe(250)
      expect(sim.arms.slots[1].body).toBe(-1)
    },
  )

  it('keeps light hits on opposite arms separate and can later knock off the rest of a shortened arm', () => {
    const { z, sim, shoot } = target(170)
    shoot(B.foreL, 43)
    shoot(B.foreR, 43)
    expect(z.gone.some(Boolean)).toBe(false)
    shoot(B.foreL, 43)
    expect(z.gone[B.handL]).toBe(1)
    expect(z.gone[B.handR]).toBe(0)
    shoot(B.armL, 45)
    expect(z.alive).toBe(false)
    const [hand, upper] = sim.arms.slots
    expect(hand.gone[B.foreL]).toBe(0)
    expect(upper.gone[B.foreL]).toBe(1)
    expect(upper.gone[B.armL]).toBe(0)
    expect(upper.gone[B.indexL]).toBe(1)
  })

  it('leaves the correct hit on a direct partial shotgun pattern with a single damage event', () => {
    const { z, sim, s, aim, dir } = target(100)
    const hit = sim.ray(aim(B.armR), dir, 4)[0],
      also = Array.from({ length: 3 }, (_, i) => hit.point.clone().add(new Vector3(0, 0.003 * (i + 1), 0)))
    sim.damage(hit, 64, { weapon: 'pump', by: 'gun', dir, push: 5, also })
    expect(z.health).toBe(36)
    expect(z.gone[B.armR]).toBe(1)
    expect(z.gone[B.armL]).toBe(0)
    expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(1)
  })

  it('excludes head damage from a grazed arm and keeps coincident pellets on their own bones', () => {
    const { z, sim, s, aim, dir } = target(350)
    const left = sim.ray(aim(B.armL), dir, 4)[0],
      right = sim.ray(aim(B.foreR), dir, 4)[0]
    const head = sim.ray(p(z, B.head).addScaledVector(dir, -2), dir, 4)[0]
    expect(head.part).toBe('head')
    z.hurtArm[B.armL] = 62
    const pellets = [
      { hit: head, damage: 46 },
      { hit: left, damage: 16 },
      { hit: right, damage: 12 },
      { hit: right, damage: 12 },
    ]
    sim.damage(head, 86, { weapon: 'pump', by: 'gun', dir, push: 2, also: [left.point, right.point], pellets })
    expect(z.health).toBe(264)
    expect(s.log.filter(e => e.name === 'zombie:hit')).toHaveLength(1)
    expect(z.hurtArm[B.armL]).toBe(78)
    expect(z.hurtArm[B.foreR]).toBe(24)
    expect(z.gone.some(Boolean)).toBe(false)
    sim.damage(left, 8, { weapon: 'pump', by: 'gun', dir, push: 2 })
    expect(z.gone[B.armL]).toBe(1)
    expect(z.gone[B.foreR]).toBe(0)
  })

  it('carries a fatal hit through the fall, lands, and never hangs from a pooled body', () => {
    const { z, sim, s, shoot } = target(80)
    shoot(B.armR, 120)
    const arm = sim.arms.slots[0],
      elbow = p(arm, B.foreR),
      length = elbow.distanceTo(p(arm, B.handR))
    expect(s.log.find(e => e.name === 'zombie:die')?.e).toMatchObject({ part: 'arm', gibbed: true })
    let worst = 0
    s.run(3, () => {
      expect(z.gone[B.armR]).toBe(1)
      worst = Math.max(worst, Math.abs(p(arm, B.foreR).distanceTo(p(arm, B.handR)) - length))
    })
    expect(worst).toBeLessThan(0.015)
    expect(z.fall.detached).toBe((1 << P.foreR) | (1 << P.handR))
    expect(p(z, B.handR).y).toBeGreaterThan(-0.08)
    expect(p(arm, B.handR).y).toBeGreaterThan(0.015)
    expect(p(arm, B.handR).y).toBeLessThan(0.105)
    expect(p(arm, B.foreR).distanceTo(elbow)).toBeGreaterThan(0.9)
    const last = arm.wp.slice()
    s.run(0.2)
    expect(arm.wp).toEqual(last)
    for (let t = 0; t < SEVER.seconds; t += STEP) sim.arms.step(s.world, STEP)
    expect(arm.body).toBe(-1)
    sim.reset()
    s.spawn('w1')
    expect(z.fall.detached).toBe(0)
    expect(sim.list[0]).toBe(z)
    expect(z.hurtArm.some(Boolean)).toBe(false)
    expect(z.gone.some(Boolean)).toBe(false)
  })

  it('strikes with the remaining arm, then has to get much closer to bite', () => {
    const { z, sim, s, dir } = target()
    sim.arms.release(z, B.armL, dir, 3)
    let swipes = 0
    s.run(14, () => {
      if (z.state === 'attack' && z.grope > 0.5) {
        expect(z.palm).toBe(true)
        swipes++
      }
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
    const v = new View(rig, plainBody(), SLOTS + SEVER.keep),
      camera = new PerspectiveCamera(70, 1.6, 0.1, 80)
    camera.position.set(-3, 1.2, 3)
    shoot(B.armL, 100)
    v.frame(sim.shown, 1, camera, 9, s.ctx.now)
    const data = v.data,
      width = data.length / (SLOTS + SEVER.keep + 1)
    const joint = (row: number, bone: number) => data.slice(row * width + bone * 8 + 4, row * width + bone * 8 + 8)
    expect(joint(0, B.armL)).toEqual(joint(0, B.pinkyL))
    expect(joint(0, B.armL)[3]).toBe(0)
    expect(joint(SLOTS, B.armL)[3]).toBeGreaterThan(0)
    expect(joint(SLOTS, B.pelvis)).toEqual(joint(SLOTS, B.head))
    expect(p(sim.arms.slots[0], B.pelvis).distanceTo(p(z, B.armL))).toBeLessThan(0.03)
    v.frame(sim.all, 1, camera, 9, s.ctx.now, false)
    expect(joint(0, B.armL)[3]).toBeGreaterThan(0)
    sim.reset()
    expect(sim.arms.slots.every(a => a.body === -1)).toBe(true)
  })
})

const dir = new Vector3(0, 0, -1)
const joint = (z: { wp: Float32Array }, bone: number) => new Vector3().fromArray(z.wp, bone * 3)

function pose(plain = false) {
  const s = stage({ plain }),
    sim = s.sim,
    rig = files(plain).rig
  s.spawn('w1')
  const z = sim.list[0]
  z.body = 0
  z.position.set(-3, 0, 1)
  z.size = 1
  z.yaw = Math.PI
  z.wp.set(rig.bodies[0].rest)
  z.wq.fill(0)
  for (let b = 0; b < BONES; b++) {
    joint(z, b)
      .add(z.position)
      .toArray(z.wp, 3 * b)
    z.wq[b * 4 + 3] = 1
  }
  z.pp.set(z.wp)
  z.pq.set(z.wq)
  const at = (b: number, t: number) => joint(z, b).lerp(joint(z, b + 1), t)
  const cut = (b: number, t: number) => sim.arms.release(z, b, dir, 4, at(b, t))
  return { s, sim, rig, z, at, cut }
}

describe('the leg that leaves the body', () => {
  it.each([B.thighL, B.calfL, B.footL, B.thighR, B.calfR, B.footR])(
    'splits bone %i in the displayed pose and lands on the floor',
    b => {
      const { s, sim, z, at, cut } = pose()
      const left = b < B.thighR,
        hip = left ? B.thighL : B.thighR,
        toe = hip + 3
      const root = left ? P.thighL : P.thighR
      const point = at(b, 0.58)
      expect(cut(b, 0.58)).toBe(true)
      expect(z.stump[b]).toBeCloseTo(0.58, 5)
      const loose = sim.arms.slots[0]
      expect(loose.outfit).toBe(z.outfit)
      expect(loose.body).toBe(z.body)
      expect(joint(loose, B.pelvis).distanceTo(point)).toBeLessThan(1e-5)
      for (let i = 0; i < BONES; i++) {
        expect(z.gone[i]).toBe(+(i > b && i <= toe))
        expect(loose.gone[i]).toBe(+(i < b || i > toe))
        if (!loose.gone[i]) expect(joint(loose, i).distanceTo(joint(z, i))).toBeLessThan(1e-5)
      }
      let mask = 0
      for (let i = b + 1; i <= toe; i++) mask |= 1 << (root + i - hip)
      expect(z.fall.detached).toBe(mask)
      expect(cut(b, 0.58)).toBe(false)
      expect(sim.arms.slots[1].body).toBe(-1)
      for (let t = 0; t < 3; t += STEP) sim.arms.step(s.world, STEP)
      expect(loose.wp.every(Number.isFinite)).toBe(true)
      expect(joint(loose, B.pelvis).distanceTo(point)).toBeGreaterThan(0.1)
      expect(joint(loose, toe).y).toBeGreaterThanOrEqual(0)
      expect(joint(loose, toe).y).toBeLessThan(0.24)
    },
  )

  it('leaves the boot on the first piece and clips the shin on both ends of the second piece', () => {
    const { sim, z, cut, at } = pose()
    const b = B.calfR,
      through = (t: number) => sim.ray(at(b, t).addScaledVector(dir, -1), dir, 2)
    expect(through(0.74)[0]?.part).toBe('leg')
    expect(cut(b, 0.65)).toBe(true)
    expect(through(0.74)).toHaveLength(0)
    expect(through(0.55)[0]?.part).toBe('leg')
    expect(cut(b, 0.33)).toBe(true)
    expect(through(0.55)).toHaveLength(0)
    const [boot, shin] = sim.arms.slots
    expect(boot.gone[B.footR]).toBe(0)
    expect(shin.gone[B.footR]).toBe(1)
    expect(shin.cutFrom).toBeCloseTo(0.33, 5)
    expect(shin.stump[b]).toBeCloseTo(0.65, 5)
    expect(cut(B.thighR, 0.5)).toBe(true)
    expect(sim.arms.slots[2].stump[b]).toBeCloseTo(0.33, 5)
    expect(z.stump[b]).toBe(0)
  })

  it.each([B.ballL, B.ballR])('gives a terminal strike on %i a moving toe and never duplicates it', toe => {
    const { s, sim, z, cut } = pose()
    const end = joint(z, toe)
    expect(sim.arms.release(z, toe, dir, 4, end)).toBe(true)
    expect(z.stump[toe - 1]).toBe(1)
    expect(sim.arms.release(z, toe, dir, 4, end)).toBe(false)
    expect(cut(toe - 1, 1)).toBe(false)
    expect(cut(toe - 1, 0.43)).toBe(true)
    const [tip, boot] = sim.arms.slots
    expect(tip.gone[toe]).toBe(0)
    expect(boot.gone[toe]).toBe(1)
    expect(boot.stump[toe - 1]).toBe(1)
    for (let t = 0; t < 0.6; t += STEP) sim.arms.step(s.world, STEP)
    expect(joint(tip, toe).distanceTo(end)).toBeGreaterThan(0.05)
    expect(tip.wq.every(Number.isFinite) && boot.wp.every(Number.isFinite)).toBe(true)
  })

  it('keeps four independent planes aligned, including a leg that used to hide the chest', () => {
    const { sim, z, rig, at, cut } = pose(true)
    const view = new View(rig, plainBody(), sim.shown.length),
      camera = new PerspectiveCamera(70, 1.6, 0.01, 80)
    camera.position.set(-3, 1.3, 3)
    const draw = (blood: boolean) => view.frame(blood ? sim.shown : sim.all, 1, camera, 9, 0, blood)

    const centre = new Vector3(-3, 1.28, 1.5)
    const shift = centre.clone().sub(at(B.calfR, 0.76))
    for (let b = B.thighR; b <= B.ballR; b++)
      joint(z, b)
        .add(shift)
        .toArray(z.wp, b * 3)
    z.pp.set(z.wp)
    const eye = centre.clone().addScaledVector(dir, -1)
    const ray = () => view.surfaceRay(sim.list, sim.tick, eye, dir, 2)
    draw(true)
    expect(ray()?.bone).toBe(B.calfR)
    const bones = [B.foreL, B.foreR, B.thighL, B.calfR]
    for (const b of bones) expect(cut(b, 0.38)).toBe(true)
    draw(true)
    expect(ray()?.part).toBe('torso')
    const data = view.data
    const width = data.length / (sim.shown.length + 1),
      first = width - RIMS * 8
    bones.forEach((b, i) => {
      const a = first + i * 8,
        other = first + (SLOTS + i) * width
      expect(data[a + 7]).toBe(b)
      for (let k = 0; k < 4; k++) expect(data[a + k]).toBeCloseTo(-data[other + k], 5)
      for (let k = 4; k < 8; k++) expect(data[a + k]).toBeCloseTo(data[other + k], 5)
    })
    draw(false)
    expect(ray()).toMatchObject({ bone: B.calfR, intact: true })
    for (let i = 0; i < RIMS; i++) expect(data[first + 8 * i + 7]).toBe(0)
    draw(true)
    expect(ray()?.part).toBe('torso')
  })
})
