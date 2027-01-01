// The arms from public/weapons/arms.glb as src/weapons/arms.ts moves them: hands on their grip points, arms that hold together, and fingers around things without going into them.
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { loadArms, type Arm, type Arms, type Fitting, type Side } from '../../src/weapons/arms.ts'
import { gltf, skinned } from './files.ts'

type Vec = [number, number, number]
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  NONE = new THREE.Quaternion(),
  SIDES: Side[] = ['left', 'right'],
  FINGERS = ['index', 'middle', 'ring', 'little', 'thumb'],
  JOINTS = FINGERS.flatMap(f => [1, 2, 3].map(i => f + i))
const turned = (x: number, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z))
const context = (load: (path: string) => Promise<unknown>) =>
  ({ assets: { gltf: load }, renderer: {} }) as unknown as Pick<Ctx, 'assets' | 'renderer'>

/** The same turn for the other hand. */
const mirrored = (q: THREE.Quaternion, s: Side) => (s === 'left' ? new THREE.Quaternion(q.x, -q.y, -q.z, q.w) : q)

const file = skinned('weapons/arms.glb')
async function load(): Promise<Arms> {
  const arms = await loadArms(context(() => file))
  if (!arms) throw new Error('no arms')
  return arms
}

const mark = new THREE.Vector3(),
  axes = new THREE.Quaternion()
/** How far the `hold` of a pose, worked out from the hand as it stands, is from where it was asked to be: metres and radians. */
function missed(arm: Arm, pose: string, at: THREE.Vector3, turn: THREE.Quaternion): [number, number] {
  const { hold } = (
      arm.mesh.parent!.userData.grips as Record<string, Record<string, { hold: { at: number[]; turn: number[] } }>>
    )[arm.side === 'left' ? 'L' : 'R'][pose],
    hand = arm.bones.get('hand')!
  return [
    mark.fromArray(hold.at).applyQuaternion(hand.quaternion).add(hand.position).distanceTo(at),
    axes.fromArray(hold.turn).premultiply(hand.quaternion).angleTo(turn),
  ]
}
/** The skin of each phalanx and of the palm: how far its deepest point is from a thing, below 0 in it. In millimetres. */
function skin(arms: Arms, arm: Arm, away: (p: THREE.Vector3) => number): Record<string, number> {
  arms.root.updateMatrixWorld(true)
  const m = arm.mesh,
    names = m.skeleton.bones.map(b => b.name),
    index = m.geometry.getAttribute('skinIndex'),
    weight = m.geometry.getAttribute('skinWeight'),
    deep: Record<string, number> = {}
  for (let i = 0; i < index.count; i++) {
    let most = 0,
      bone = 0
    for (let k = 0; k < 4; k++)
      if (weight.getComponent(i, k) > most) {
        most = weight.getComponent(i, k)
        bone = index.getComponent(i, k)
      }
    const name = names[bone].replace(/_half|_[LR]$/g, '')
    deep[name] = Math.min(deep[name] ?? 1e3, away(m.getVertexPosition(i, mark).applyMatrix4(m.matrixWorld)) * 1000)
  }
  return deep
}
/** The first bone of the thumb is no phalanx but the ball of the thumb, and that belongs to the palm. */
const phalanges = (deep: Record<string, number>, finger: string) =>
  (finger === 'thumb' ? [2, 3] : [1, 2, 3]).map(i => deep[finger + i])
/** A thing on its own as a gun. `fine`: into how many pieces its sides are cut. */
function thing(shape: THREE.BufferGeometry, at: Vec = [0, 0, 0], tilt = 0) {
  const gun = new THREE.Group(),
    mesh = new THREE.Mesh(shape)
  mesh.position.set(...at)
  mesh.rotation.x = tilt
  gun.add(mesh)
  gun.updateMatrixWorld(true)
  return { gun, mesh }
}
const rod = (r: number) => thing(new THREE.CylinderGeometry(r, r, 0.3, 64, 12).rotateX(Math.PI / 2))
function show(arms: Arms, arm: Arm, pose: string, closed = 1, trigger = 0, at = V(0, 0, 0), turn = NONE) {
  arm.take(pose, at, turn, closed, trigger)
  arms.snap()
  arms.frame(1 / 60)
}

describe('the file of the arms', () => {
  it('gives null when it is missing or broken, and does not throw', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await loadArms(context(() => Promise.reject(new Error('404'))))).toBeNull()
    expect(await loadArms(context(() => Promise.resolve({ scene: new THREE.Group() })))).toBeNull()
    const whole = (await file).scene,
      part = whole.clone(true)
    part.getObjectByName('ring2_half_L')!.removeFromParent()
    expect(await loadArms(context(() => Promise.resolve({ scene: part })))).toBeNull()
    expect(warn).toHaveBeenCalledTimes(3)
    warn.mockRestore()
  })
  it('has every bone and every grip of the README, for both hands', async () => {
    const arms = await load(),
      joints = ['forearm', 'twist', ...JOINTS]
    const bones = [
      'hand',
      'cup',
      'hold',
      'wrist_half',
      'twist_half',
      ...joints,
      ...joints.slice(2).map(j => j + '_half'),
    ]
    for (const s of SIDES) {
      expect([...arms[s].bones.keys()].sort()).toEqual([...bones].sort())
      for (const [name, b] of arms[s].bones) expect(b.name).toBe(name + (s === 'left' ? '_L' : '_R'))
      for (const p of [
        'pistol',
        'pistol_trigger',
        'rifle',
        'rifle_trigger',
        'stock',
        'stock_trigger',
        'support',
        'foreend',
        'mag_hold',
        'mag_push',
        'bolt',
        'cartridge',
        'shell_push',
        'lever',
        'break_open',
        'knife',
        'open',
      ])
        expect(arms[s].has(p), p).toBe(true)
    }
    expect(() => arms.left.take('teapot', V(0, 0, 0), NONE)).toThrow(/teapot/)
    expect(arms.meshes).toHaveLength(2)
    expect(arms.meshes.every(m => !m.frustumCulled && !m.castShadow)).toBe(true)
    // Two pairs do not share their bones.
    expect((await load()).left.bones.get('hand')).not.toBe(arms.left.bones.get('hand'))
  })
})

describe('where the arms go', () => {
  const PLACES: [string, Vec, THREE.Quaternion][] = [
    ['near', [0.05, -0.2, -0.1], NONE],
    ['usual', [0.1, -0.15, -0.35], turned(0.2, 0.3, -0.1)],
    ['far', [0, -0.1, -0.5], turned(-0.4, 0, 0.5)],
    ['out of reach', [0.1, 0.3, -1.4], turned(0.1, -0.6)],
    ['at the shoulder', [0.2, -0.27, 0.06], NONE],
    ['behind', [0.1, -0.2, 0.5], turned(0, 2.5)],
  ]
  it('puts the hand exactly on the grip point, near, far and out of reach', async () => {
    const arms = await load()
    for (const s of SIDES)
      for (const [name, [x, y, z], q] of PLACES)
        for (const pose of ['pistol', 'foreend', 'mag_hold', 'open']) {
          const at = V(s === 'left' ? -x : x, y, z),
            turn = mirrored(q, s)
          show(arms, arms[s], pose, 1, 0, at, turn)
          const [far, off] = missed(arms[s], pose, at, turn)
          expect(far, `${s} ${name} ${pose}`).toBeLessThan(1e-6)
          expect(off, `${s} ${name} ${pose}`).toBeLessThan(1e-3)
        }
  })
  it('points the forearm at the elbow, and keeps the lengths while it can reach', async () => {
    const arms = await load()
    for (const s of SIDES)
      for (const [name, [x, y, z], turn] of PLACES) {
        const arm = arms[s],
          sign = s === 'left' ? -1 : 1
        show(arms, arm, 'pistol', 1, 0, V(sign * x, y, z), mirrored(turn, s))
        arms.root.updateMatrixWorld(true)
        const hand = arm.bones.get('hand')!.getWorldPosition(V(0, 0, 0)),
          along = V(0, 1, 0).transformDirection(arm.bones.get('twist')!.matrixWorld)
        expect(hand.distanceTo(arm.elbow), name).toBeCloseTo(0.27, 6)
        expect(along.angleTo(arm.elbow.clone().sub(hand)), `${s} ${name}`).toBeLessThan(1e-3)
      }
    // A hand that goes on straight from the forearm needs no bent wrist: then the upper arm is as long as it should be too, and the elbow hangs down and out.
    for (const s of SIDES)
      for (const [y, z] of [
        [-0.05, -0.35],
        [-0.12, -0.35],
        [-0.2, -0.4],
      ]) {
        const arm = arms[s],
          sign = s === 'left' ? -1 : 1,
          at = V(-0.02 * sign, y, z),
          turn = turned(-1.2),
          { elbow, shoulder } = arm
        for (let i = 0; i < 8; i++) {
          show(arms, arm, 'open', 1, 0, at, turn)
          turn.setFromUnitVectors(V(0, 1, 0), at.clone().sub(elbow).normalize())
        }
        expect(elbow.distanceTo(shoulder)).toBeCloseTo(0.3, 3)
        expect(elbow.y).toBeLessThan(y)
        expect(elbow.x * sign).toBeGreaterThan(at.x * sign)
      }
  })
  it('turns each helper by half of what its bone turns', async () => {
    const arms = await load(),
      rest = await load()
    for (const s of SIDES) {
      show(arms, arms[s], 'foreend', 0.7, 0, V(s === 'left' ? -0.05 : 0.05, -0.15, -0.35), turned(0.3, 0.4, 0.5))
      for (const [name, b] of arms[s].bones) {
        const half = arms[s].bones.get(name === 'forearm' ? 'wrist_half' : name + '_half')
        if (!half) continue
        const from = rest[s].bones.get(name)!.quaternion,
          whole = from.angleTo(b.quaternion)
        expect(from.angleTo(half.quaternion), name).toBeCloseTo(whole / 2, 4)
        expect(half.quaternion.angleTo(b.quaternion), name).toBeCloseTo(whole / 2, 4)
      }
      expect(
        rest[s].bones.get('middle2')!.quaternion.angleTo(arms[s].bones.get('middle2')!.quaternion),
      ).toBeGreaterThan(0.2)
    }
  })
})

describe('without jumps', () => {
  /** Plays `at(k)` for k from 0 to 1 and gives the largest turn of any bone and the largest way of the elbow between two frames. */
  function sweep(arms: Arms, arm: Arm, steps: number, move: (k: number) => void, dt = 1 / 60) {
    const bones = [...arm.bones.values()],
      last = bones.map(b => b.quaternion.clone()),
      elbow = V(0, 0, 0)
    let turn = 0,
      way = 0,
      which = ''
    for (let i = 0; i <= steps; i++) {
      move(i / steps)
      arms.frame(dt)
      bones.forEach((b, k) => {
        const a = b.quaternion.angleTo(last[k])
        if (i && a > turn) {
          turn = a
          which = b.name
        }
        last[k].copy(b.quaternion)
      })
      if (i) way = Math.max(way, elbow.distanceTo(arm.elbow))
      elbow.copy(arm.elbow)
    }
    return { turn: (turn * 180) / Math.PI, way: way * 1000, which }
  }
  it('goes through a stretched arm, past the shoulder and along the pole without a snap', async () => {
    const arms = await load()
    for (const s of SIDES) {
      const arm = arms[s],
        o = arm.shoulder,
        d = V(0, 0, 0),
        at = V(0, 0, 0),
        line = (from: THREE.Vector3, to: THREE.Vector3) => (k: number) =>
          arm.take('open', at.lerpVectors(from, to, k), NONE)
      const stretch = sweep(arms, arm, 800, line(o.clone().add(V(0, 0.05, -0.1)), o.clone().add(V(0, 0.1, -0.9))))
      const pole = arm.pole.clone().multiplyScalar(0.35),
        across = sweep(
          arms,
          arm,
          800,
          line(
            o
              .clone()
              .add(pole)
              .add(V(-0.3, 0, 0.02)),
            o
              .clone()
              .add(pole)
              .add(V(0.3, 0, -0.02)),
          ),
        )
      const round = sweep(arms, arm, 1500, k =>
        arm.take('open', at.copy(o).add(d.set(Math.sin(k * 5 - 2.5) * 0.4, 0.1, -Math.cos(k * 5 - 2.5) * 0.4)), NONE),
      )
      for (const r of [stretch, across, round]) {
        expect(r.turn, `${s} ${r.which}`).toBeLessThan(1.5)
        expect(r.way).toBeLessThan(3)
      }
      // It really was stretched out, and the shoulder really gave way.
      show(arms, arm, 'open', 1, 0, o.clone().add(V(0, 0.1, -0.9)))
      expect(arm.elbow.distanceTo(o)).toBeGreaterThan(0.6)
    }
  })
  it('changes its pose in the middle of another change', async () => {
    const arms = await load(),
      at = V(0.05, -0.15, -0.35),
      there = V(0.02, -0.22, -0.3),
      tilted = turned(0.5, 0.3)
    // 1 ms from frame to frame, so that a jump cannot hide in a quick movement.
    const r = sweep(
      arms,
      arms.right,
      600,
      k =>
        k < 0.2
          ? arms.right.take('pistol', at, NONE)
          : k < 0.32
            ? arms.right.take('mag_hold', there, tilted)
            : arms.right.take('bolt', at, tilted),
      0.001,
    )
    const g = sweep(arms, arms.left, 400, k => {
      arms.left.take('foreend', at, NONE, 1 - k / 2)
      arms.left.take('mag_hold', there, tilted, 1, 0, k)
    })
    for (const { turn, way, which } of [r, g]) {
      expect(turn, which).toBeLessThan(2)
      expect(way).toBeLessThan(5)
    }
    // And at the end it is there.
    for (let i = 0; i < 20; i++) {
      arms.right.take('bolt', at, tilted)
      arms.frame(1 / 60)
    }
    const [far, off] = missed(arms.right, 'bolt', at, tilted)
    expect(far).toBeLessThan(1e-6)
    expect(off).toBeLessThan(1e-3)
  })
  it('begins a change where the hand is, and from then on goes with the thing', async () => {
    const arms = await load(),
      arm = arms.right,
      hand = arm.bones.get('hand')!,
      at = V(0, -0.15, -0.35),
      moved = V(0.1, 0, 0),
      next = V(0, -0.1, -0.5)
    show(arms, arm, 'pistol', 1, 0, at)
    const was = hand.position.clone()
    arm.take('rifle', next, NONE)
    arms.frame(0.0001)
    expect(hand.position.distanceTo(was)).toBeLessThan(1e-4)
    arm.take('rifle', next.add(moved), NONE)
    arms.frame(0.0001)
    expect(hand.position.distanceTo(was.add(moved))).toBeLessThan(1e-4)
  })
  it('makes nothing new from frame to frame', async () => {
    const arms = await load(),
      bones = SIDES.flatMap(s => [...arms[s].bones.values()]),
      parts = bones.flatMap(b => [b.position, b.quaternion]),
      at = V(0, -0.15, -0.35),
      clones = [THREE.Vector3, THREE.Quaternion, THREE.Matrix4].map(c =>
        vi.spyOn(c.prototype as { clone(): unknown }, 'clone'),
      )
    const slice = vi.spyOn(Float32Array.prototype, 'slice')
    const play = (n: number) => {
      for (let i = 0; i < n; i++) {
        at.x = Math.sin(i / 50) * 0.1
        arms.right.take(i % 40 < 20 ? 'pistol' : 'rifle', at, NONE, 0.8, 0.5)
        arms.left.take('foreend', at, NONE)
        arms.left.take('mag_hold', at, NONE, 1, 0, 0.5)
        arms.frame(1 / 60)
      }
    }
    play(100)
    for (const c of [...clones, slice]) {
      expect(c).not.toHaveBeenCalled()
      c.mockRestore()
    }
    expect(bones.flatMap(b => [b.position, b.quaternion]).every((p, i) => p === parts[i])).toBe(true)
  })
})

describe('fingers around a thing', () => {
  /** No phalanx deeper than this in the thing, and a finger that touches is no further away than that. Millimetres. */
  const DEEP = -0.7,
    NEAR = 1
  const fitted = (
    arms: Arms,
    s: Side,
    how: Omit<Fitting, 'at' | 'turn' | 'gun' | 'solid'>,
    t: ReturnType<typeof thing>,
    away: (p: THREE.Vector3) => number,
  ) => {
    const told = arms[s].fit('fitted', { at: V(0, 0, 0), turn: NONE, gun: t.gun, solid: [t.mesh], ...how })
    show(arms, arms[s], 'fitted')
    return { told, deep: skin(arms, arms[s], away) }
  }
  it.each([
    [30, false],
    [30, true],
    [44, false],
    [50, true],
  ])('closes a fore-end grip around a rod of %i mm (seated: %s)', async (wide, seat) => {
    const arms = await load(),
      r = wide / 2000
    for (const s of SIDES) {
      const { told, deep } = fitted(arms, s, { pose: 'foreend', seat }, rod(r), p => Math.hypot(p.x, p.y) - r)
      expect(told.touches).toEqual([true, true, true, true, true])
      for (const f of FINGERS) {
        const bits = phalanges(deep, f),
          least = Math.min(...bits)
        expect(least, `${s} ${f}: ${bits.map(b => b.toFixed(1)).join(' ')}`).toBeGreaterThan(DEEP)
        expect(least, `${s} ${f}`).toBeLessThan(NEAR)
        // The bone that touches first does not keep the end of the finger from getting there too.
        expect(bits.at(-1), `the end of ${s} ${f}`).toBeLessThan(NEAR)
      }
      if (seat) {
        expect(Math.min(deep.hand, deep.cup)).toBeGreaterThan(DEEP)
        expect(Math.min(deep.hand, deep.cup)).toBeLessThan(NEAR)
      }
    }
    // The grip as it is in the file was made for 44 mm: on anything else the same check has to fail.
    if (wide !== 44) {
      show(arms, arms.left, 'foreend')
      const d = skin(arms, arms.left, p => Math.hypot(p.x, p.y) - r)
      expect(
        FINGERS.some(f => {
          const m = Math.min(...phalanges(d, f))
          return m < DEEP || m > NEAR
        }),
      ).toBe(true)
    }
  })
  it.each([
    ['thin', 24, 40],
    ['thick', 38, 56],
  ])('closes a pistol grip around a %s box, with the first finger off the trigger', async (_, wide, long) => {
    const arms = await load(),
      half = [wide / 2000, 0.052, long / 2000]
    for (const s of SIDES) {
      const box = thing(
          new THREE.BoxGeometry(wide / 1000, 0.104, long / 1000, 6, 20, 8),
          [0, -0.03, 0.009],
          (-14 * Math.PI) / 180,
        ),
        back = box.mesh.matrixWorld.clone().invert(),
        local = V(0, 0, 0)
      const away = (p: THREE.Vector3) => {
        local.copy(p).applyMatrix4(back)
        const e = [Math.abs(local.x) - half[0], Math.abs(local.y) - half[1], Math.abs(local.z) - half[2]]
        return Math.hypot(...e.map(x => Math.max(x, 0))) + Math.min(Math.max(...e), 0)
      }
      const { told, deep } = fitted(arms, s, { pose: 'pistol', seat: true }, box, away)
      expect(told.touches.slice(1)).toEqual([true, true, true, true])
      expect(told.pull).not.toBeNull()
      for (const f of FINGERS) {
        const least = Math.min(...phalanges(deep, f))
        expect(least, `${s} ${f}`).toBeGreaterThan(DEEP)
        if (f !== 'index') expect(least, `${s} ${f}`).toBeLessThan(NEAR)
      }
      // At 0 it lies beside where a trigger is, at 1 it is on the way of it.
      const tip = () => arms[s].bones.get('index3')!.getWorldPosition(V(0, 0, 0)),
        off = tip()
      show(arms, arms[s], 'fitted', 1, 1)
      arms.root.updateMatrixWorld(true)
      expect(tip().distanceTo(off)).toBeGreaterThan(0.015)
    }
  })
  it('leaves a finger alone that has nothing to touch, and does the same each time', async () => {
    const arms = await load(),
      far = thing(new THREE.BoxGeometry(0.01, 0.01, 0.01), [0, 0.5, 0]),
      told = arms.right.fit('air', { pose: 'pistol', at: V(0, 0, 0), turn: NONE, gun: far.gun, solid: [far.mesh] })
    expect(told.touches).toEqual([false, false, false, false, false])
    show(arms, arms.right, 'pistol')
    const was = JOINTS.map(j => arms.right.bones.get(j)!.quaternion.clone())
    show(arms, arms.right, 'air')
    JOINTS.forEach((j, i) => expect(arms.right.bones.get(j)!.quaternion.angleTo(was[i]), j).toBeLessThan(5e-3))
    const twice = [0, 1].map(() => {
      const { gun, mesh } = rod(0.018)
      return JSON.stringify(
        arms.left.fit('rod', { pose: 'foreend', at: V(0, 0, 0), turn: NONE, gun, solid: [mesh], seat: true }),
      )
    })
    expect(twice[0]).toBe(twice[1])
  })
  it('is not put off by triangles without a surface', async () => {
    const arms = await load(),
      { gun, mesh } = rod(0.015),
      index = [...mesh.geometry.index!.array],
      row = 65
    // Two corners in one place, as they come out of a modeller now and then, all along the rod.
    mesh.geometry.setIndex([...Array.from({ length: row * 12 }, (_, i) => [i, i, i + row]).flat(), ...index])
    const told = arms.left.fit('rod', { pose: 'foreend', at: V(0, 0, 0), turn: NONE, gun, solid: [mesh] })
    expect(told.touches.every(Boolean)).toBe(true)
    expect(told.gaps.every(g => Math.abs(g) < 0.001)).toBe(true)
  })
  it('holds a real gun, wherever that gun is, with the first finger beside the trigger and then on it', async () => {
    const arms = await load(),
      gun = (await gltf('weapons/sidearm.glb')).scene.getObjectByName('gun')!,
      trigger = V(0, -0.016, -0.0416),
      at = V(0.001, -0.03, -0.002)
    const first = arms.right.fit('a', { pose: 'pistol', at, turn: NONE, gun, solid: [gun], trigger })
    expect(first.touches).toEqual([true, true, true, true, true])
    expect(first.gaps.every(g => Math.abs(g) < 0.001)).toBe(true)
    expect(first.pull!).toBeGreaterThan(-0.003)
    const tip = () => skin(arms, arms.right, p => p.distanceTo(trigger)).index3
    show(arms, arms.right, 'a', 1, 0, at)
    expect(tip()).toBeGreaterThan(8)
    show(arms, arms.right, 'a', 1, 1, at)
    expect(tip()).toBeLessThan(4)
    // It goes to the trigger it is told, not to where the grip was made for one: here the finger is 10 mm lower.
    const end = arms.right.bones.get('index3')!,
      high = end.getWorldPosition(V(0, 0, 0)).y,
      low = trigger.clone().setY(trigger.y - 0.01)
    arms.right.fit('low', { pose: 'pistol', at, turn: NONE, gun, solid: [gun], trigger: low })
    show(arms, arms.right, 'low', 1, 1, at)
    arms.root.updateMatrixWorld(true)
    expect(end.getWorldPosition(V(0, 0, 0)).y - high).toBeCloseTo(-0.01, 2)
    expect(end.getWorldPosition(V(0, 0, 0)).y).toBeLessThan(high - 0.006)
    // The gun may hang anywhere in the scene: only what is around the grip point counts.
    const hung = gun.clone(true),
      eye = new THREE.Group()
    eye.position.set(3, 2, 1)
    eye.rotation.set(0.4, 2, 0.1)
    eye.add(hung)
    const again = arms.right.fit('b', { pose: 'pistol', at, turn: NONE, gun: hung, solid: [hung], trigger })
    again.gaps.forEach((g, i) => expect(g).toBeCloseTo(first.gaps[i], 4))
  })
})
