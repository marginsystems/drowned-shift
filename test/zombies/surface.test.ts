import { readFileSync } from 'node:fs'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { bodiesFrom, closeFrom } from '../../src/zombies/files.ts'
import { B, BONES } from '../../src/zombies/motion.ts'
import { View } from '../../src/zombies/view.ts'
import { dir, files, stage } from './stage.ts'

const { rig } = files()
let view: View
async function geometry(name: string) {
  // Load the shipped triangles and joint weights. Drop the image references
  // so GLTFLoader can read the GLB in Node without any browser image codecs.
  const file = readFileSync(new URL(name, dir)),
    end = 20 + file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, end))
  json.materials = json.materials.map(() => ({}))
  for (const key of ['images', 'textures', 'samplers', 'extensionsRequired', 'extensionsUsed']) delete json[key]
  file.fill(32, 20, end)
  file.write(JSON.stringify(json), 20, end - 20)
  return (await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, '')).scene
}
beforeAll(async () => {
  view = new View(rig, bodiesFrom(await geometry('bodies.glb'), rig.bodies.length, 1), 1)
  const close = view.refine(closeFrom(await geometry('close.glb'), rig.bodies.length))
  // Close detail becomes eligible only once its warm-up draw has finished.
  for (const part of close.children) (part.onAfterRender as () => void)()
})

const forward = new Vector3(0, 0, -1)
function target(close: boolean) {
  const s = stage({ boards: 0 }),
    { sim } = s
  s.spawn('w1', 'walk', 5000)
  const z = sim.list[0],
    body = rig.bodies[0]
  z.body = 0
  z.outfit = 2 // no hat
  z.size = 1
  z.position.set(-3, 0, 1)
  const joint = (b: number) => new Vector3().fromArray(z.wp, b * 3)
  z.wp.set(body.rest)
  for (let i = 0; i < BONES; i++) {
    joint(i)
      .add(z.position)
      .toArray(z.wp, i * 3)
    new Quaternion().toArray(z.wq, i * 4)
  }
  z.pp.set(z.wp)
  z.pq.set(z.wq)
  const camera = new PerspectiveCamera(70, 1.6, 0.1, 60)
  camera.position.set(-3, 1.5, 2)
  view.closeOn = close
  const frame = (gore: boolean) => view.frame(sim.list, 1, camera, 9, s.ctx.now, gore)
  frame(true)
  expect(view.group.getObjectByName('drowned-0-near')?.visible).toBe(close)
  const at = (p: Vector3) => p.clone().addScaledVector(forward, -1)
  const ray = (from: Vector3, max = 2) => view.surfaceRay(sim.list, sim.tick, from, forward, max)
  // Preserve every bone length, rotating the hand and fingers as a unit.
  // The previous pose still has the arm down.
  function forearm(to: Vector3, direction: Vector3) {
    const elbow = joint(B.foreL)
    const q = new Quaternion().setFromUnitVectors(joint(B.handL).sub(elbow).normalize(), direction.normalize())
    for (const b of [B.foreL, B.handL, ...Array.from({ length: 10 }, (_, i) => B.indexL + i)]) {
      joint(b)
        .sub(elbow)
        .applyQuaternion(q)
        .add(to)
        .toArray(z.wp, b * 3)
      q.toArray(z.wq, b * 4)
    }
    return (t: number) => at(to.clone().lerp(joint(B.handL), t))
  }
  function cut(from: Vector3) {
    const hit = ray(from)!
    expect(hit).toMatchObject({ id: z.id, part: 'arm', bone: B.foreL })
    view.forgetContact()
    sim.damage(hit, 164, { by: 'melee', weapon: 'cleaver', dir: forward, push: 4, severs: true })
    expect(z.alive).toBe(true)
    expect(z.gone[B.head]).toBe(0)
  }
  return { z, sim, joint, at, ray, cut, body, forearm, frame }
}

describe.each([false, true])('cleaver contact with the posed skin, close detail %s', close => {
  it.each([B.calfL, B.calfR])('removes only the struck length of shin %i, with the boot', bone => {
    const { z, sim, at, ray, joint, frame } = target(close)
    const knee = joint(bone),
      ankle = joint(bone + 1)
    const along = (t: number) => at(knee.clone().lerp(ankle, t))
    const chop = { by: 'melee', weapon: 'cleaver', dir: forward, push: 4, severs: true } as const
    const hit = ray(along(0.52))!
    expect(hit).toMatchObject({ bone, part: 'leg' })
    const axis = ankle.clone().sub(knee)
    const fraction = hit.point.clone().sub(knee).dot(axis) / axis.lengthSq()
    sim.damage(hit, 164, chop)
    expect(z.stump[bone]).toBeCloseTo(fraction, 5)
    expect(z.gone[bone + 1]).toBe(1)
    expect(sim.arms.slots[0].gone[bone + 1]).toBe(0)
    frame(true)
    expect(ray(along(0.28))?.bone).toBe(bone)
    expect(ray(along(0.77))).toBeNull()
    frame(false)
    const visible = ray(along(0.77))!
    expect(visible).toMatchObject({ part: 'leg', intact: true })
    sim.damage(visible, 164, chop)
    expect(sim.arms.slots[1].body).toBe(-1)
    frame(true)
    expect(ray(along(0.77))).toBeNull()
  })

  it('misses above the visible crown even where the old head capsule registers a hit', () => {
    const { z, sim, at, ray, body, joint } = target(close)
    const graze = at(z.position.clone().add(new Vector3().fromArray(body.top)))
    graze.y += 0.035
    expect(sim.ray(graze, forward, 2)[0]?.part).toBe('head')
    expect(ray(graze)).toBeNull()
    const from = at(joint(B.head))
    from.y += 0.07
    const head = ray(from)!
    expect(head.part).toBe('head')
    expect(head.point.distanceTo(from)).toBeCloseTo(head.distance, 6)
    expect(head.normal.dot(forward)).toBeLessThan(0)
    const distance = head.distance
    expect(ray(from, distance - 0.001)).toBeNull()
    expect(ray(from, distance + 0.001)?.part).toBe('head')
  })

  it('hits a raised forearm first, then reaches the exposed face beyond the cut', () => {
    const { z, ray, joint, cut, forearm, frame } = target(close)
    const shoulder = joint(B.armL),
      elbow = joint(B.foreL)
    const upper = new Quaternion().setFromUnitVectors(
      elbow.clone().sub(shoulder).normalize(),
      new Vector3(-0.21, 0.68, 0.7).normalize(),
    )
    const raised = elbow.clone().sub(shoulder).applyQuaternion(upper).add(shoulder)
    upper.toArray(z.wq, B.armL * 4)
    const along = forearm(raised, new Vector3(-0.94, 0.34, 0.04))
    const through = along(0.58),
      before = ray(through)!
    expect(before.bone).toBe(B.foreL)
    const distance = before.distance
    cut(along(0.37))
    expect(ray(through, distance + 0.005)).toBeNull()
    const behind = ray(through)!
    expect(behind).toMatchObject({ part: 'head' })
    expect(behind.distance).toBeGreaterThan(distance)
    // Blood off keeps the arm visible. It must still shield the face.
    frame(false)
    expect(ray(through)?.part).toBe('arm')
  })

  it('lets the intact hand continue to take hits with Blood off without releasing it twice', () => {
    const { sim, z, ray, joint, forearm, frame } = target(close)
    const along = forearm(joint(B.foreL), new Vector3(1, 0, 0))
    const from = along(1.23)
    const chop = { by: 'melee', weapon: 'cleaver', dir: forward, push: 4, severs: true } as const
    for (let i = 0; i < 2; i++) {
      frame(false)
      const hit = ray(from)
      expect(hit).toMatchObject({ id: z.id, bone: B.handL, intact: true })
      sim.damage(hit!, 100, chop)
      expect(z.gone[B.handL]).toBe(1)
      expect(z.health).toBe(5000 - (i + 1) * 100)
    }
    expect(sim.arms.slots.filter(a => a.body >= 0)).toHaveLength(1)
    frame(true)
    expect(ray(from)).toBeNull()
  })

  it('shortens the remaining sleeve on the next swing without ever hitting a lost section', () => {
    const { sim, z, ray, joint, cut, forearm } = target(close)
    // Look across the forearm so a ray past the cut cannot hit the cap.
    const along = forearm(joint(B.foreL), new Vector3(1, 0, 0))
    expect(ray(along(0.85))?.bone).toBe(B.foreL)
    cut(along(0.68))
    const first = z.stump[B.foreL]
    expect(first).toBeGreaterThan(0.5)
    expect(first).toBeLessThan(0.85)
    expect(ray(along(0.85))).toBeNull()
    cut(along(0.32))
    expect(z.stump[B.foreL]).toBeLessThan(first)
    expect(ray(along(0.68))).toBeNull()
    expect(sim.arms.slots[1].stump[B.foreL]).toBe(first)
    expect(sim.arms.slots[2].body).toBe(-1)
  })
})
