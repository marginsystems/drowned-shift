import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { LONG } from '../../src/weapons/drills/longshoreman.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { through, type Mark } from '../../src/weapons/reach.ts'
import { GUN_FOV } from '../../src/weapons/screen.ts'
import { GULL, PAIR, RELEASE } from '../../src/weapons/twinload.ts'
import { play, reload, pause, LOWERED, WAYS } from './handled.ts'
import { rim } from './picture.ts'
import { metal, skin } from './surface.ts'
import { V } from './vector.ts'

afterEach(pause)

it.each([
  ['machete', 'fire'],
  ['cleaver', 'fire'],
  ['cleaver', 'melee'],
] as const)(
  'keeps both %s sleeves beyond the ultrawide frame between simulation ticks on %s',
  async (id, key) => {
    const { ctx, w, keys, look, step } = await play(id, 0)
    const sleeves = [look.reach.arms.right, look.reach.arms.left].map(({ mesh }) => ({ mesh, edge: rim(mesh) }))
    const at = V(),
      half = Math.tan((GUN_FOV * Math.PI) / 360)
    ctx.camera.aspect = 21 / 9
    ctx.camera.updateProjectionMatrix()
    keys.press(key)
    for (let tick = 0; tick < 64; tick++) {
      step(0)

      for (let i = 0; i < 8; i++) {
        ctx.player.frame(STEP / 8, i / 8)
        w.frame(STEP / 8, i / 8)
        ctx.camera.updateMatrixWorld()
        for (const { mesh, edge } of sleeves) {
          mesh.skeleton.update()
          for (const k of edge) {
            mesh.getVertexPosition(k, at).applyMatrix4(mesh.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
            if (at.z < -0.02 && Math.abs(at.y) < -at.z * half && Math.abs(at.x) < -at.z * half * ctx.camera.aspect)
              throw new Error(`${mesh.name} sleeve ends in view at tick ${tick + i / 8}`)
          }
        }
      }
    }
  },
  30000,
)

it.each(['pump', 'lever'] as const)(
  '%s: carries each shell until release without sliding, even with Quick Hands and skipped frames',
  async id => {
    const p = await play(id, 2)
    for (const ticks of [1, 3]) {
      if (ticks > 1) p.w.setPerks(new Set(['quickhands']))
      let carried = 0,
        most = 0

      for (const [mag, seed] of id === 'pump'
        ? ([
            [0, 7],
            [0, 3],
            [1, 3],
          ] as const)
        : ([[0, 7]] as const)) {
        let first: THREE.Vector3 | undefined
        const stroke = id === 'lever' ? LONG : mag === 0 && seed === 3 ? PAIR : GULL
        p.ctx.bus.emit('run:start', { seed })
        p.slot.mag = mag
        p.slot.reserve = 60
        p.keys.tap('reload')
        for (let i = 0; i < 600 && (i < 2 || p.stage !== 'done'); i++) {
          const draw = (i + 1) % ticks === 0
          p.step(draw ? ticks : 0)
          if (!draw) continue
          const { keys, t } = p.look.last.left
          if (keys !== stroke.feed || t > (id === 'pump' ? RELEASE : 0.4)) continue
          p.ctx.scene.updateMatrixWorld(true)
          const shell = p.model.parts.get('shell')!.node,
            grip = p.look.reach.arms.left.bones.get('hand')!
          const hand = V().setFromMatrixPosition(grip.matrixWorld).applyMatrix4(shell.matrixWorld.clone().invert())
          first ??= hand
          most = Math.max(most, hand.distanceTo(first))
          carried++
        }
        expect(p.stage).toBe('done')
        expect(first).toBeDefined()
      }
      expect(most).toBeLessThan(0.001)
      expect(carried).toBeGreaterThan(9)
    }
  },
)

it('uses one fitted glove for both knife strokes and hands it back to a suspended reload', async () => {
  const p = await play('sidearm', 2),
    { step, keys, ctx, look } = p
  const knife = ctx.scene.getObjectByName('knife')!.parent!,
    steel = knife.getObjectByName('body')!
  const arm = look.reach.arms.left,
    held = arm.bones.get('hand')!,
    glove = skin(arm.mesh, 1)
  const directions = new Set<number>()
  expect(knife.getObjectByName('hand')).toBeUndefined()
  keys.tap('reload')
  for (let i = 0; i < 39; i++) step()
  expect(p.stage).toBe('out')
  for (const ticks of [1, 3]) {
    keys.tap('melee')
    let grip: THREE.Matrix4 | undefined
    for (let i = 0; i < 36; i++) {
      const draw = (i + 1) % ticks === 0
      step(draw ? ticks : 0)
      if (!draw || !knife.visible) continue
      ctx.scene.updateMatrixWorld(true)
      expect(look.reach.root.visible && arm.mesh.visible).toBe(true)
      expect(p.model.parts.get('mag')!.node.visible).toBe(false)
      const at = steel.matrixWorld.clone().invert(),
        relative = at.clone().multiply(held.matrixWorld)
      if (!grip) {
        grip = relative
        directions.add(steel.rotation.z)
        const surface = metal(steel, new Set()),
          names = ['hand', 'index3', 'middle3', 'ring3', 'little3', 'thumb3']
        const gaps = names.map(() => Infinity),
          v = V()
        arm.mesh.skeleton.update()
        for (const [k, point] of glove.i.entries()) {
          const joint = names.findIndex(name => glove.name[k].startsWith(name))
          if (joint < 0) continue
          const d = surface(arm.mesh.getVertexPosition(point, v).applyMatrix4(arm.mesh.matrixWorld).applyMatrix4(at))
          gaps[joint] = Math.min(gaps[joint], d)
        }
        gaps.forEach((d, j) => {
          expect(d, names[j]).toBeLessThan(0.001)
          expect(d, names[j]).toBeGreaterThan(-0.003)
        })
      }
      expect(Math.max(...relative.elements.map((n, i) => Math.abs(n - grip!.elements[i])))).toBeLessThan(1e-5)
    }
    expect(knife.visible).toBe(false)
  }
  expect(directions.size).toBe(2)
  for (let i = 0; i < 140; i++) step()
  expect(p.slot.mag).toBe(p.w.stats.sidearm.mag)
  expect(look.last.left.keys).toBeNull()
}, 30000)

it.each(['machete', 'cleaver', 'saw', 'smg'] as const)(
  '%s: keeps the outgoing pose on an immediate switch back',
  async id => {
    const p = await play(id, id === 'smg' ? 0 : 100),
      { step, keys, model } = p
    if (id === 'smg') keys.tap('reload')
    else keys.press('fire')
    for (let i = 0; i < (id === 'smg' ? 43 : 12); i++) step()
    const before = model.root.position.clone(),
      clock = p.look.last.left.t
    keys.tap('swap')
    step()
    keys.tap('swap')
    step()
    expect(model.root.visible).toBe(true)
    expect(model.root.position.distanceTo(before)).toBeLessThan(0.008)
    if (id !== 'saw') expect(p.look.last.left.t).toBe(clock)
    keys.clear()
    for (let i = 0; i < 150; i++) step()
    expect(p.w.slots[p.w.active]?.id).toBe(id)
    expect(model.root.visible).toBe(true)
    if (id === 'smg') expect(p.slot.mag).toBe(p.w.stats.smg.mag)
  },
  30000,
)

it('goes softly through its marks and past none of them', () => {
  const marks: Mark[] = [[0], [0.4, 0.2, -0.1, 0], [1, 0.2, 0.3, 0.05], [2]],
    rest = [0.05, 0, 0],
    out = [0, 0, 0]

  expect(through(marks, 0, out, rest).slice(0, 3)).toEqual([0, 0, 0])
  expect(through(marks, 2, out, rest).slice(0, 3)).toEqual([0, 0, 0])
  let was = 0,
    most = 0
  for (let t = 0; t <= 2; t += 0.01) {
    through(marks, t, out, rest)
    expect(out[0]).toBeLessThanOrEqual(0.15 + 1e-9)
    expect(out[0]).toBeGreaterThanOrEqual(-1e-9)
    expect(out[1]).toBeGreaterThanOrEqual(-0.1 - 1e-9)
    expect(out[1]).toBeLessThanOrEqual(0.3 + 1e-9)
    most = Math.max(most, Math.abs(out[1] - was))
    was = out[1]!
  }
  expect(most).toBeLessThan(0.02)
})

describe('the arms on the guns', () => {
  it.each(WAYS)('%s, empty %s, level %i: no arm ends inside the picture', async (id, empty, level) => {
    const at = V(),
      rims = new Map<THREE.SkinnedMesh, number[]>(),
      seen: string[] = []
    await reload(id, empty, level, (p, time) => {
      p.ctx.scene.updateMatrixWorld(true)
      const eye = p.ctx.camera.matrixWorld.clone().invert(),
        tan = Math.tan(THREE.MathUtils.degToRad(p.ctx.camera.fov / 2))
      for (const side of ['left', 'right'] as const) {
        const m = p.look.reach.arms[side].mesh
        m.skeleton.update()
        if (!rims.has(m)) rims.set(m, rim(m))
        if (
          rims.get(m)!.some(i => {
            m.getVertexPosition(i, at).applyMatrix4(m.matrixWorld).applyMatrix4(eye)
            return at.z < -0.02 && Math.abs(at.y / at.z) < tan && Math.abs(at.x / at.z) < (tan * 16) / 9
          })
        )
          seen.push(`${side} at ${time.toFixed(2)}`)
      }
    })
    expect(seen).toEqual([])
  })
  it.each(WAYS)('%s, empty %s, level %i: what a hand has goes with it, and nothing jumps', async (id, empty, level) => {
    const held = new Map<string, THREE.Vector3>(),
      was: Record<string, THREE.Vector3> = {}
    let most = 0
    await reload(id, empty, level, (p, time) => {
      const { reach, last } = p.look
      p.ctx.scene.updateMatrixWorld(true)
      for (const side of ['left', 'right'] as const) {
        const hand = reach.arms[side].bones.get('hand')!,
          at = V().setFromMatrixPosition(hand.matrixWorld).applyMatrix4(reach.root.matrixWorld.clone().invert())
        if (was[side] && time > STEP) {
          most = Math.max(most, at.distanceTo(was[side]))
          expect(at.distanceTo(was[side]), `${side} at ${time.toFixed(2)}`).toBeLessThan(0.12)
        }
        was[side] = at
      }

      const { keys, t } = last.left
      if (!keys) return
      let i = 0
      while (i < keys.length - 2 && t >= keys[i + 1].t) i++
      const a = keys[i],
        b = keys[i + 1],
        take = HELDS[id].left[a.take]
      if (a.take !== b.take || a.off || b.off || t < a.t + 0.02 || t > b.t || !take.on) return
      const thing = p.model.parts.get(take.on)!.node,
        hand = V()
          .setFromMatrixPosition(reach.arms.left.bones.get('hand')!.matrixWorld)
          .applyMatrix4(thing.matrixWorld.clone().invert()),
        first = held.get(a.take)
      if (first) expect(hand.distanceTo(first), `${a.take} at ${time.toFixed(2)}`).toBeLessThan(0.002)
      else held.set(a.take, hand)
    })
    if (!LOWERED.includes(id)) expect(held.size).toBeGreaterThan(0)
    if (process.env.TELL) console.log(id, empty, level, 'fastest', (most / STEP).toFixed(1), 'm/s')
  })
})
