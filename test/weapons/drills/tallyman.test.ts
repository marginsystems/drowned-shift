import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP } from '../../../src/contract.ts'
import { TALLY } from '../../../src/weapons/drills/tallyman.ts'
import { CUES } from '../../../src/weapons/moves.ts'
import { GUNS } from '../../../src/weapons/table.ts'
import { play, pause } from '../handled.ts'
import { metal, skin, FINGER } from '../surface.ts'
import { V } from '../vector.ts'

afterEach(pause)

it('makes no drop or spin sound for the upgraded Tallyman hand exchange and wrist roll', async () => {
  const p = await play('sidearm', 0, 1),
    heard: string[] = []
  p.ctx.bus.on('weapon:handle', e => heard.push(e.what))
  p.slot.reserve = 60
  p.keys.tap('reload')
  for (let i = 0; i < 360 && p.stage !== 'done'; i++) p.step()
  expect(p.stage).toBe('done')
  expect(heard).toEqual([])
  expect(CUES.sidearm.some(c => c.what === 'spin')).toBe(true)
})

describe('the arms on the guns', () => {
  it('keeps the old Tallyman magazine in the hand through reloads and swaps', async () => {
    const p = await play('sidearm', 0),
      old = p.look.reach.root.getObjectByName('old magazine')!,
      has = () => p.w.slots[p.w.active]!.id
    const step = (n: number) => {
        let seen = 0
        for (let i = 0; i < n; i++) {
          p.step()
          if (old.visible) seen++
        }
        return seen
      },
      full = () => {
        let i = 0,
          seen = 0
        while (p.slot.mag === 0 && i++ < 200) seen += step(1)
        return seen
      }
    p.w.give('pump')
    p.keys.tap('swap')
    let i = 0
    while (p.stage !== 'out' && i++ < 200) step(1)
    expect(has()).toBe('sidearm')
    expect(p.stage).toBe('out')
    expect(old.visible).toBe(false)
    p.keys.tap('swap')
    step(40)
    expect(has()).toBe('pump')
    expect(old.visible).toBe(false)
    p.keys.tap('swap')
    expect(full()).toBe(0)
    expect(p.slot.mag).toBeGreaterThan(0)
    step(90)

    p.slot.mag = 0
    p.keys.tap('reload')
    expect(full()).toBe(0)
    expect(p.slot.mag).toBe(9)
  })
})

it.each([1, 3])(
  'Tallyman: Quick Hands keeps one grip through each stroke, drawing every %i ticks',
  async ticks => {
    const g = await play('sidearm', 0),
      wrist = g.look.reach.arms.left.bones.get('hand')!
    const poses = new Map<string, THREE.Matrix4>()
    g.w.setPerks(new Set(['quickhands']))
    g.keys.tap('reload')
    for (let i = 1; i <= 90; i++) {
      const draw = i % ticks === 0
      g.step(draw ? ticks : 0)
      if (!draw) continue
      const { keys, t } = g.look.last.left
      if (keys !== TALLY.left) continue
      const stroke =
        t >= 1.175 && t <= 1.38 ? 'out' : t >= 1.515 && t <= 1.8 ? 'in' : t >= 2.6 && t <= 2.85 ? 'rack' : ''
      if (!stroke) continue
      g.ctx.scene.updateMatrixWorld(true)
      const part = g.model.parts.get(stroke === 'rack' ? 'bolt' : 'mag')!.node
      const grip = part.matrixWorld.clone().invert().multiply(wrist.matrixWorld)
      const key = stroke === 'rack' ? 'rack' : 'mag'
      const reference = poses.get(key)
      if (reference)
        expect(Math.max(...grip.elements.map((n, j) => Math.abs(n - reference.elements[j]))), stroke).toBeLessThan(
          0.0001,
        )
      else poses.set(key, grip)
      poses.set(stroke, grip)
    }
    expect([...poses.keys()]).toEqual(['mag', 'out', 'in', 'rack'])
    expect(g.stage).toBe('done')
  },
  60000,
)

it('Tallyman: closes knuckles before the pads and uncurls as the slide runs forward', async () => {
  const g = await play('sidearm', 4),
    arm = g.look.reach.arms.left
  const joints = ['middle1', 'middle3', 'thumb1'].map(name => arm.bones.get(name)!)
  const reload = GUNS.sidearm.feel.reload
  if (reload.kind !== 'mag') throw new Error('expected magazine reload')
  const marks = [2.46, 2.54, 2.7, 2.92, 3],
    poses: THREE.Quaternion[][] = []
  g.keys.tap('reload')
  for (let i = 0; i < 100 && poses.length < marks.length; i++) {
    g.step()
    const { keys, t } = g.look.last.left
    if (keys === TALLY.left && Math.abs(t - marks[poses.length]) < STEP / (2 * reload.rack))
      poses.push(joints.map(o => o.quaternion.clone().normalize()))
  }
  expect(poses).toHaveLength(marks.length)

  const angle = (pose: number, joint: number) => poses[pose][joint].angleTo(poses[2][joint])
  for (const [open, halfway] of [
    [0, 1],
    [4, 3],
  ] as const) {
    expect(angle(open, 0)).toBeGreaterThan(0.2)
    expect(angle(open, 1)).toBeGreaterThan(0.18)
    expect(angle(open, 2)).toBeGreaterThan(0.45)
    const knuckle = angle(halfway, 0) / angle(open, 0)
    const pad = angle(halfway, 1) / angle(open, 1)

    expect(open === 0 ? pad - knuckle : knuckle - pad).toBeGreaterThan(0.12)
  }
}, 60000)

it.each([false, true])(
  'Tallyman: holds the magazine both ways, seats it, then grips and releases the slide, empty %s',
  async empty => {
    const g = await play('sidearm', empty ? 0 : 3),
      arm = g.look.reach.arms.left
    const glove = skin(arm.mesh, 1, true),
      hand = arm.bones.get('hand')!,
      tip = arm.bones.get('middle3')!
    const mag = g.model.parts.get('mag')!,
      slide = g.model.parts.get('bolt')!
    const steel = metal(mag.node, new Set(), 0.006),
      top = metal(slide.node, new Set(), 0.006)
    const at = V(),
      back = new THREE.Matrix4(),
      curled = V(),
      fingers = ['index', 'middle', 'ring', 'little', 'thumb', 'cup', 'hand']
    const check = (part: typeof mag, surface: typeof steel, t: number, pressing = false) => {
      back.copy(part.node.matrixWorld).invert()
      const gaps = fingers.map(() => Infinity),
        roots = fingers.map(() => Infinity)
      let littleTip = Infinity
      for (const [k, i] of glove.i.entries()) {
        const j = fingers.findIndex(f => glove.name[k].startsWith(f))
        if (j < 0) continue
        glove.mesh.getVertexPosition(i, at).applyMatrix4(glove.mesh.matrixWorld).applyMatrix4(back)
        const gap = surface(at)
        gaps[j] = Math.min(gaps[j], gap)
        if (glove.name[k].startsWith('little3')) littleTip = Math.min(littleTip, gap)
        if (!FINGER.test(glove.name[k])) roots[j] = Math.min(roots[j], gap)
      }
      const label = `${part.node.name} at ${t.toFixed(3)}: ${gaps.map(n => (n * 1000).toFixed(1)).join(' ')} mm`
      if (process.env.TELL) console.log(label)
      expect(Math.min(...gaps), label).toBeGreaterThan(-0.003)
      if (part === mag) expect(Math.min(gaps[5], gaps[6]), label).toBeLessThan(0.001)
      if (pressing) return
      if (part === mag) expect(littleTip, label).toBeLessThan(0.001)
      expect(gaps[4], label).toBeLessThan(0.001)
      expect(gaps.slice(0, 4).filter(d => d < 0.001).length, label).toBeGreaterThanOrEqual(part === mag ? 3 : 4)
      expect(Math.min(...roots.slice(0, 4)), label).toBeLessThan(0.001)
    }
    let pull = 0,
      lift = 0,
      rack = 0,
      close = 0,
      peak = 0,
      free = 0
    g.keys.tap('reload')
    for (let i = 0; i < 150 && g.stage !== 'done'; i++) {
      g.step()
      const { keys, t } = g.look.last.left
      if (keys !== TALLY.left) continue
      g.ctx.scene.updateMatrixWorld(true)
      arm.mesh.skeleton.update()
      const finger = tip.getWorldPosition(at).applyMatrix4(back.copy(hand.matrixWorld).invert())
      if (t >= 1 && t < 1.065) curled.copy(finger)
      const y = -mag.now[1]
      if ((t >= 1.175 && t < 1.38) || (t >= 1.515 && t <= 1.8)) {
        close = Math.max(close, curled.distanceTo(finger))
        expect(mag.node.visible).toBe(true)
        expect(g.model.spent).toBe(empty && t < 1.46)
        if (t < 1.46) pull = Math.max(pull, y)
        else lift = Math.max(lift, y)
        check(mag, steel, t)
      }
      if ((t >= 1 && t < 1.175) || (t > 1.8 && t <= 2)) check(mag, steel, t, true)
      if (t >= 2) expect(y).toBeCloseTo(0, 6)
      if (t >= 2.6 && t <= 2.85) {
        rack++
        peak = Math.max(peak, slide.now[2])
        check(slide, top, t)
      }
      if (t >= 3 && t < 3.1) {
        expect(slide.now[2]).toBeCloseTo(0, 6)
        free++
      }
    }
    expect(g.stage).toBe('done')
    expect(close).toBeGreaterThan(0.018)
    expect(Math.min(pull, lift)).toBeGreaterThan(0.14)
    expect(rack).toBeGreaterThanOrEqual(5)
    expect(peak).toBeGreaterThan(0.04)
    expect(free).toBeGreaterThan(0)
  },
  60000,
)
