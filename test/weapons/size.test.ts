// How large the guns stand in the picture, and that one sees the side that was decorated: when one runs, and on the way up in a swap.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { box, createStage } from '../player/room.ts'
import { GUNS } from '../../src/weapons/table.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
async function stage(gun: WeaponId) {
  const s = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(0, 0, 0), 1e6),
    { ctx } = s
  const me = (ctx.player = createPlayer(ctx) as Body),
    w = (ctx.weapons = createWeapons(ctx))
  await me.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const run = (seconds: number) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      me.step(STEP)
      w.step(STEP)
      me.frame(STEP, 1)
      w.frame(STEP, 1)
    }
  }
  if (gun !== 'sidearm') w.give(gun)
  run(2)
  const arm = ctx.scene.getObjectByName('gun in hand')!.children[0]!,
    side = V(0, 0, 0)
  /** How much of its left side the gun turns to the eye: 0 seen from behind, 1 from the side. */
  const shown = () => side.set(-1, 0, 0).applyEuler(arm.rotation).z
  /** Where a place of the gun is in the picture, in half heights from the middle, the way the gun is drawn. */
  const seen = (name: string) => {
    const p = arm
        .getObjectByName(name)!
        .getWorldPosition(new THREE.Vector3())
        .applyMatrix4(ctx.camera.matrixWorldInverse),
      k = 1 / Math.tan(THREE.MathUtils.degToRad(26))
    return { x: (p.x / -p.z) * k, y: (p.y / -p.z) * k }
  }
  return { ...s, me, w, run, arm, shown, seen }
}

describe('the guns in the picture', () => {
  for (const id of Object.keys(GUNS) as WeaponId[]) {
    it(`${id}: at rest it is close, and leaves the middle of the picture free`, async () => {
      const { ctx, seen, arm } = await stage(id)
      ctx.camera.updateMatrixWorld(true)
      const m = seen('muzzle')
      expect(m.x, `${m.x} ${m.y}`).toBeGreaterThan(0.03)
      expect(m.y).toBeLessThan(-0.05)
      expect(m.y).toBeGreaterThan(-0.6)
      expect(arm.position.y).toBeGreaterThan(-0.15)
    })
    it(`${id}: shows its side when one runs`, async () => {
      const { keys, run, shown } = await stage(id)
      expect(shown()).toBeLessThan(0.2)
      keys.input.move.y = 1
      keys.press('sprint')
      run(0.8)
      expect(shown()).toBeGreaterThan(0.55)
    })
    it(`${id}: shows its side on the way up in a swap, and is straight once its time to come up is over`, async () => {
      const { keys, run, shown, arm, w } = await stage(id),
        other = id === 'sidearm' ? 'carbine' : 'sidearm'
      if (id === 'sidearm') {
        w.give('carbine')
        run(1.5)
      } else {
        keys.tap('swap')
        run(1.5)
      }
      expect(w.slots[w.active]!.id).toBe(other)
      let most = 0,
        out = 0
      const { raise, lower } = GUNS[id].feel
      keys.tap('swap')
      for (let i = 0; i < Math.round((lower + raise) / STEP) + 1; i++) {
        run(STEP)
        if (arm.position.y > -0.22) most = Math.max(most, shown())
        else out++
      }
      expect(most).toBeGreaterThan(0.5)
      expect(out * STEP).toBeLessThan((lower + raise) * 0.6)
      run(0.1)
      expect(shown()).toBeLessThan(0.25)
    })
  }
})
