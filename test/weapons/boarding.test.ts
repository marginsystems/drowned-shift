import * as THREE from 'three'
import { expect, it } from 'vitest'
import { STEP, type Ctx } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { BOARDS } from '../../src/stations/boards.ts'
import { HAMMER, hammerShape, swing } from '../../src/stations/hands.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import type { Reach } from '../../src/weapons/reach.ts'
import { GUN_FOV } from '../../src/weapons/rig.ts'
import { box, createStage } from '../player/room.ts'
import { gltf, skinned } from './files.ts'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const half = Math.tan((GUN_FOV * Math.PI) / 360)
const rim = (m: THREE.SkinnedMesh) => {
  const p = m.geometry.getAttribute('position')
  return Array.from({ length: p.count }, (_, i) => i)
    .sort((i, j) => p.getY(i) - p.getY(j))
    .slice(0, 33)
}

it('keeps a single pair of arms on the hammer or the weapon through breaks, retries and a full plank', async () => {
  const { ctx, keys } = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(), 1e6)
  Object.assign(ctx, { assets: { gltf: (path: string) => (path === 'weapons/arms.glb' ? skinned(path) : gltf(path)) } })
  const player = (ctx.player = createPlayer(ctx)),
    guns = (ctx.weapons = createWeapons(ctx))
  await player.init()
  await guns.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const hammer = new THREE.Mesh(hammerShape().geometry(), new THREE.MeshStandardMaterial())
  const pose = guns.boarding!(hammer, V(...HAMMER.face))!
  const root = ctx.scene.getObjectByName('gun in hand')!,
    reach = ctx.scene.getObjectByName('arms in the game')!.userData.reach as Reach
  const arms = [reach.arms.left, reach.arms.right],
    edges = arms.map(a => rim(a.mesh)),
    gun = root.children.find(o => o.getObjectByName('pump'))!
  const knife = root.getObjectByName('quick knife')!
  const mark = V(),
    tip = V(),
    relative = new THREE.Matrix4()
  const work = { point: V(), hold: V() }
  const bad = new Set<string>()
  let tick = 0,
    held = false,
    checked = 0,
    previous: THREE.Matrix4 | null = null
  const run = (n: number, every: number, on: boolean, x = 0, y = 0) => {
    if (held !== on) {
      held = on
      ctx.rules = { prompt: on ? { kind: 'board' } : null } as Ctx['rules']
      guns.setBusy(on)
    }
    for (let i = 1; i <= n; i++) {
      tick++
      ctx.now += STEP
      player.step(STEP)
      guns.step(STEP)
      if (i % every && i !== n) continue
      player.frame(every * STEP, 1)
      guns.frame(every * STEP, 1)
      ctx.camera.updateMatrixWorld()
      work.point.set(0.71 + x, y, -1.15).applyMatrix4(ctx.camera.matrixWorld)
      work.hold.set(-0.31 + x, y, -1.15).applyMatrix4(ctx.camera.matrixWorld)
      const up = pose(on ? work : null, swing(i / 45))
      root.updateMatrixWorld(true)
      if (hammer.visible === gun.visible || hammer.visible !== up > 0) bad.add('overlap ' + tick)
      if (hammer.visible && knife.visible) bad.add('knife overlap ' + tick)
      // Check both sides of the exchange, including the first draw on an ultrawide.
      for (const [j, a] of arms.entries()) {
        if (!a.mesh.visible || !reach.root.visible) {
          if (hammer.visible) bad.add('hidden ' + a.side)
          continue
        }
        a.mesh.skeleton.update()
        for (const k of edges[j]) {
          a.mesh.getVertexPosition(k, mark).applyMatrix4(a.mesh.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
          if (mark.z < -0.03 && Math.abs(mark.y) < -mark.z * half && Math.abs(mark.x) < (-mark.z * half * 21) / 9)
            bad.add(a.side + ' sleeve ' + tick)
        }
      }
      if (!hammer.visible) continue
      checked++
      // All strikes and recoveries have the same hand-to-handle transform. The wrist
      // never interpolates across from a magazine, a knife or a pump.
      relative.copy(hammer.matrixWorld).invert().multiply(reach.arms.right.bones.get('hand')!.matrixWorld)
      if (!previous) previous = relative.clone()
      if (relative.elements.some((v, k) => Math.abs(v - previous!.elements[k]) > 1e-5)) bad.add('slip ' + tick)
      if (up === 1 && i === 45 && !x && !y) {
        hammer.localToWorld(tip.set(...HAMMER.face)).applyMatrix4(ctx.camera.matrixWorldInverse)
        const wide = Math.tan((ctx.camera.fov * Math.PI) / 360) / half
        expect((-tip.x / tip.z) * wide).toBeCloseTo(0.71 / 1.15, 4)
        expect(tip.y).toBeCloseTo(0, 4)
        // With a level plank the top edge is at eye height. Even the shortest
        // finger reaches over it, next to the ring finger, and curls behind it.
        const joint = (name: string) =>
          reach.arms.left.bones.get(name)!.getWorldPosition(V()).applyMatrix4(ctx.camera.matrixWorldInverse)
        const little = joint('little3')
        expect(little.y).toBeGreaterThan(0)
        expect(little.z).toBeLessThan(joint('little1').z - BOARDS.thick)
        expect(little.distanceTo(joint('ring3'))).toBeLessThan(0.034)
      }
    }
  }
  for (const id of Object.keys(guns.stats)) {
    guns.give(id)
    run(80, 1, false)
    if (guns.stats[id].kind !== 'melee') {
      guns.slots[guns.active]!.mag = 0
      keys.tap('reload')
      run(24, 1, false)
    }
    for (const every of [1, 3]) {
      run(3, every, true)
      run(2, every, false)
      run(13, every, true, 0.28, 0.49)
      run(3, every, false)
      run(45, every, true)
      run(33, every, false)
      run(29, every, true, -0.55, -0.58)
      run(46, every, false)
      expect(gun.visible && !hammer.visible).toBe(true)
    }
  }
  // Weapons run before rules. Releasing Use and pressing another action can
  // happen in the same input sample, which is cleared before the next tick.
  guns.reset()
  guns.give('pump')
  run(80, 1, false)
  const into = guns.active
  run(22, 1, true)
  keys.tap('swap')
  run(1, 1, false)
  keys.clear()
  expect(guns.active).not.toBe(into)
  run(60, 1, false)
  guns.slots[guns.active]!.mag--
  run(24, 1, true)
  keys.tap('reload')
  run(1, 1, false)
  keys.clear()
  run(15, 1, false)
  expect(guns.reloading).toBeGreaterThan(0)
  run(25, 1, true)
  run(1, 1, false)
  keys.tap('melee')
  run(1, 1, false)
  keys.clear()
  run(9, 1, false)
  expect(knife.visible).toBe(true)
  run(52, 1, false)
  expect(knife.visible).toBe(false)
  expect(checked).toBeGreaterThan(800)
  expect([...bad].slice(0, 10)).toEqual([])
  run(23, 1, true)
  guns.reset()
  expect(hammer.visible).toBe(false)
  expect(gun.visible).toBe(true)
}, 60000)
