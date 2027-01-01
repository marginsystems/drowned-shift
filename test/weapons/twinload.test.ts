import * as THREE from 'three'
import { afterEach, expect, it } from 'vitest'
import { SEAT } from '../../src/weapons/gullscare.ts'
import { GULL, RELEASE, UNLOCK, PAIR } from '../../src/weapons/twinload.ts'
import { play, pause } from './handled.ts'
import { metal, skin, type Skin, type Surface } from './surface.ts'
import { V } from './vector.ts'

afterEach(pause)

it.each([false, true])(
  'pump: turns the latch, pinches the rims and lets go before they seat, paired %s',
  async pair => {
    const g = await play('pump', 0),
      slot = g.slot
    const stroke = pair ? PAIR : GULL,
      hand = g.look.reach.arms.left.bones.get('hand')!
    g.ctx.bus.emit('run:start', { seed: pair ? 3 : 7 })
    slot.spent = 3
    slot.reserve = 2
    g.keys.tap('reload')
    const glove = (side: 'left' | 'right') => skin(g.look.reach.arms[side].mesh, 1)
    const left = glove('left'),
      right = glove('right'),
      part = (s: string) => g.model.parts.get(s)!.node
    const shell = part('shell'),
      lever = part('lever'),
      brass = metal(shell, new Set(), 0.006),
      pad = metal(lever, new Set(), 0.006)
    const at = V(),
      back = new THREE.Matrix4(),
      held = new Set<number>(),
      flying = new Set<number>()
    function contact(s: Skin, node: THREE.Object3D, surface: Surface, finger: string, t: number) {
      back.copy(node.matrixWorld).invert()
      let d = Infinity
      for (const [k, i] of s.i.entries())
        if (s.name[k].startsWith(finger)) {
          s.mesh.getVertexPosition(i, at).applyMatrix4(s.mesh.matrixWorld).applyMatrix4(back)
          d = Math.min(d, surface(at))
        }
      const message = `${finger} to ${node.name} at ${t.toFixed(3)}`
      if (process.env.TELL) console.log(message, d * 1000)
      expect(d, message).toBeGreaterThan(-0.003)
      expect(d, message).toBeLessThan(0.001)
    }
    const finger = g.look.reach.arms.left.bones.get(pair ? 'ring3' : 'index3')!
    let swept = 0,
      curled = 0
    const lifted = V()
    for (let i = 0; i < 180 && g.stage !== 'done'; i++) {
      g.step()
      g.ctx.scene.updateMatrixWorld(true)
      const { keys, t } = g.look.last.left
      if (keys === stroke.go && t >= UNLOCK && t <= 0.24) {
        right.mesh.skeleton.update()
        contact(right, lever, pad, 'thumb', t)
        swept++
      }
      if (keys !== stroke.feed || t >= SEAT) continue
      expect(shell.visible).toBe(true)
      const wrist = hand.getWorldPosition(V())
      if (t <= RELEASE) {
        left.mesh.skeleton.update()
        const other = pair ? part('port') : shell
        expect(other.visible).toBe(true)

        const tip = finger.getWorldPosition(V()).applyMatrix4(back.copy(hand.matrixWorld).invert())
        if (t >= 0.16 && t < 0.2) lifted.copy(tip)
        if (t >= 0.34 && t < 0.38) {
          expect(lifted.length()).toBeGreaterThan(0)
          expect(lifted.distanceTo(tip)).toBeGreaterThan(0.008)
          curled++
        }
        if (pair || t >= 0.32) contact(left, shell, brass, 'index', t)
        if (pair && t >= 0.32) contact(left, other, brass, 'ring', t)
        contact(left, shell, brass, 'thumb', t)
        contact(left, other, brass, 'middle', t)
        if (pair) contact(left, other, brass, 'thumb', t)
        if (t >= 0.2) {
          const eye = g.ctx.camera.getWorldPosition(V()).sub(wrist).normalize()
          expect(V(0, 0, -1).transformDirection(hand.matrixWorld).dot(eye)).toBeLessThan(0)
          held.add(slot.mag)
        }
      } else if (t >= 0.61) {
        expect(wrist.distanceTo(shell.getWorldPosition(V()))).toBeGreaterThan(0.2)
        if (pair) expect(wrist.distanceTo(part('port').getWorldPosition(V()))).toBeGreaterThan(0.18)
        flying.add(slot.mag)
      }
    }
    expect(curled).toBeGreaterThanOrEqual(pair ? 1 : 2)
    expect(swept).toBeGreaterThan(2)
    expect([...held]).toEqual(pair ? [0] : [0, 1])
    expect([...flying]).toEqual([...held])
    expect(g.stage).toBe('done')
  },
  30000,
)

it.each(['eject', 'single', 'pair', 'top-up', 'flight'] as const)(
  'pump: puts away the shells that the hand holds and lets the others fly when it is interrupted at %s',
  async when => {
    const mag = when === 'top-up' ? 1 : 0
    const p = await play('pump', mag),
      slot = p.slot
    const paired = when === 'pair' || when === 'flight'
    p.ctx.bus.emit('run:start', { seed: paired ? 3 : 7 })
    slot.spent = mag ? 1 : 3
    slot.reserve = 2
    p.keys.tap('reload')
    const part = (name: string) => p.model.parts.get(name)!.node
    const stroke = paired ? PAIR : GULL
    const at = when === 'eject' ? stroke.go : stroke.feed
    const moment = when === 'eject' ? 0.71 : when === 'flight' ? 0.49 : 0.33
    for (let i = 0; i < 100 && (p.look.last.left.keys !== at || p.look.last.left.t < moment); i++) p.step()
    expect(p.look.last.left.keys).toBe(at)
    expect(p.look.last.left.t).toBeGreaterThanOrEqual(moment)
    const loose = when === 'eject' ? ['port', 'starboard'] : paired ? ['shell', 'port'] : ['shell']
    const before = loose.map(name => {
      expect(part(name).visible).toBe(true)
      return part(name).position.clone()
    })
    p.keys.tap(when === 'eject' ? 'swap' : 'melee')
    p.step()
    if (when !== 'eject') expect(p.ctx.scene.getObjectByName('knife')!.parent!.visible).toBe(true)
    const released = when === 'eject' || when === 'flight'
    for (const [i, name] of loose.entries()) {
      expect(part(name).visible).toBe(released)
      if (released) expect(part(name).position.distanceTo(before[i])).toBeGreaterThan(0.005)
    }
    if (mag) expect(part('starboard').visible).toBe(true)
    expect([slot.mag, slot.reserve]).toEqual([mag, 2])
  },
  30000,
)
