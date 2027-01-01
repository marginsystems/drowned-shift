import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { plainBody } from '../../src/zombies/fallback.ts'
import { B, BONES } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import { RIMS } from '../../src/zombies/skin.ts'
import { SLOTS } from '../../src/zombies/tuning.ts'
import { View } from '../../src/zombies/view.ts'
import { files, stage } from './stage.ts'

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
    // Move the shin and boot in front of the torso so that the broad
    // capsule pass still admits the ray once the end has been cut away.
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
    const data = (view as unknown as { data: Float32Array }).data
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
