import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { plainBody } from '../../src/zombies/fallback.ts'
import { B, BONES } from '../../src/zombies/motion.ts'
import { SEVER } from '../../src/zombies/tuning.ts'
import { View } from '../../src/zombies/view.ts'
import { files, stage } from './stage.ts'

const joint = (z: { wp: Float32Array }, b: number) => new Vector3().fromArray(z.wp, 3 * b)

function target(plain = false, x = -3) {
  const s = stage({ plain }),
    { sim } = s,
    rig = files(plain).rig
  s.spawn('w1', 'walk', 5000)
  const z = sim.list[0]
  z.size = 1
  z.position.set(x, 0, 1)
  z.wp.set(rig.bodies[z.body].rest)
  z.wq.fill(0)
  for (let i = 0; i < BONES; i++) {
    joint(z, i)
      .add(z.position)
      .toArray(z.wp, 3 * i)
    z.wq[i * 4 + 3] = 1
  }
  z.pp.set(z.wp)
  z.pq.set(z.wq)
  const ray = new Vector3(0, 0, -1)
  const hit = (b: number, side = 0) => sim.ray(joint(z, b).add(new Vector3(side, 0.045, 1)), ray, 2)[0]
  const swing = { by: 'melee' as const, weapon: 'cleaver', push: 4.1, dir: ray, severs: true }
  return { s, rig, sim, z, hit, swing, head: sim.heads.slots[0] }
}

describe('Dock Cleaver head contact', () => {
  it('transfers the posed head immediately and emits one lethal event at the contact, even on late tides', () => {
    const { s, sim, z, hit, swing, head, rig } = target()
    const contact = hit(B.head, 0.04)
    expect(contact.part).toBe('head')
    sim.damage(contact, 369, swing)
    sim.damage(contact, 369, swing)
    expect(z.health).toBe(0)
    expect(s.log.filter(l => l.name === 'zombie:hit').map(l => l.e)).toMatchObject([
      { point: contact.point, part: 'head', lethal: true },
    ])
    expect(s.log.filter(l => l.name === 'zombie:die').map(l => l.e)).toMatchObject([
      { point: contact.point, part: 'head', gibbed: true },
    ])
    expect(sim.heads.slots.filter(h => h.body >= 0)).toEqual([head])
    expect(head.body).toBe(z.body)
    expect(head.outfit).toBe(z.outfit)
    const body = rig.bodies[z.body]
    const crown = new Vector3().fromArray(body.top).sub(new Vector3().fromArray(body.rest, B.head * 3))
    const fold = joint(z, B.head).addScaledVector(crown, 0.09)
    expect(joint(head, B.pelvis).distanceTo(fold)).toBeLessThan(1e-6)
    expect(head.wounds.data).toEqual(z.wounds.data)
    expect(new Vector3().fromArray(head.wounds.data).add(z.position).distanceTo(contact.point)).toBeLessThan(1e-5)
    for (let b = 0; b < BONES; b++) {
      expect(head.gone[b]).toBe(1 - z.gone[b])
      if (b === B.head || b === B.jaw) expect(joint(head, b)).toEqual(joint(z, b))
    }
    expect(sim.ray(contact.point, swing.dir, 3)).toHaveLength(0)
    sim.reset()
    expect(head.body).toBe(-1)
  })

  it('keeps a high-health head on after a torso cleave, a knife or a nonlethal machete hit', () => {
    const { sim, z, hit, swing, head } = target()
    const torso = hit(B.spine2)
    expect(torso.part).toBe('torso')
    sim.damage(torso, 205, swing)
    sim.damage(hit(B.head), 170, { ...swing, weapon: 'machete' })
    sim.damage(hit(B.head), 100, { ...swing, weapon: 'knife', severs: false })
    expect(z.health).toBe(4525)
    expect(head.body).toBe(-1)
    sim.damage(torso, 5000, swing)
    expect(z.gone.some(Boolean)).toBe(false)
    expect(head.body).toBe(-1)
  })

  it.each([-1, 1])('spins from side %i of the contact, follows gravity, rolls to rest and fades', side => {
    const { s, sim, hit, swing, head } = target()
    sim.damage(hit(B.head, side * 0.052), 369, swing)
    const initial = joint(head, B.head),
      jaw = initial.distanceTo(joint(head, B.jaw))
    sim.heads.step(s.world, STEP)
    expect(head.wq[B.head * 4 + 1] * side).toBeGreaterThan(0)
    expect(joint(head, B.head).z).toBeLessThan(initial.z)
    let worst = 0
    for (let i = 0; i < 3 / STEP; i++) {
      sim.heads.step(s.world, STEP)
      worst = Math.max(worst, Math.abs(joint(head, B.head).distanceTo(joint(head, B.jaw)) - jaw))
    }
    expect(worst).toBeLessThan(0.00001)
    expect(joint(head, B.head).y).toBeGreaterThan(0)
    expect(joint(head, B.head).y).toBeLessThan(0.21)
    const last = head.wp.slice()
    for (let t = 3; t < SEVER.seconds - SEVER.fade / 2; t += STEP) sim.heads.step(s.world, STEP)
    expect(head.wp).toEqual(last)
    expect(head.fade).toBeGreaterThan(0)
    for (let t = 0; t < SEVER.fade; t += STEP) sim.heads.step(s.world, STEP)
    expect(head.body).toBe(-1)
  })

  it('draws the head exactly once with either blood setting', () => {
    const { s, sim, z, rig, hit, swing, head } = target(true)
    sim.damage(hit(B.head), 369, swing)
    const view = new View(rig, plainBody(), sim.shown.length),
      camera = new PerspectiveCamera(70, 1.6, 0.1, 80)
    camera.position.set(-3, 1.5, 3)
    view.frame(sim.shown, 1, camera, 9, s.ctx.now)
    const data = (view as unknown as { data: Float32Array }).data
    const size = (i: number, b: number) => data[i * (data.length / (sim.shown.length + 1)) + b * 8 + 7]
    expect(size(sim.shown.indexOf(z), B.head)).toBe(0)
    expect(size(sim.shown.indexOf(head), B.head)).toBeGreaterThan(0)
    expect(size(sim.shown.indexOf(head), B.neck)).toBe(0)
    view.frame(sim.all, 1, camera, 9, s.ctx.now, false)
    expect(size(sim.shown.indexOf(z), B.head)).toBeGreaterThan(0)
    expect(sim.all).not.toContain(head)
  })
})
