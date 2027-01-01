// The camera may leave the player's eyes for a shot from outside. What the player has in their hands is not seen then, and what flies to them or from them does not go by the camera.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, beforeEach, expect, it } from 'vitest'
import { STEP, type PerkId } from '../../src/contract.ts'
import { createStations, type AllStations } from '../../src/stations/index.ts'
import { createFake, type Fake } from './fake.ts'

let fake: Fake, stations: AllStations
const fx = { shot: null as { kind: string; seconds: number; k: number } | null }
beforeAll(async () => {
  const file = readFileSync('public/stations/sculpt.bin')
  fake = createFake({
    binary: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  })
  Object.assign(fake.ctx, { fx })
  stations = createStations(fake.ctx) as AllStations
  fake.ctx.stations = stations
  await stations.init()
  stations.reset()
}, 60000)
beforeEach(() => {
  fx.shot = null
  fake.clear()
  stations.reset()
  run(0.1)
})
const run = (s: number) => fake.run(stations, s),
  ctx = () => fake.ctx
const seen = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}
function stand(x: number, z: number, atX: number, atZ: number) {
  const { camera, player } = ctx()
  player.position.set(x, 0, z)
  Object.assign(player, { look: (v: THREE.Vector3) => v.set(atX - x, 0, atZ - z).normalize() })
  camera.position.set(x, 1.65, z)
  camera.lookAt(atX, 1.65, atZ)
  camera.updateMatrixWorld()
}
/** The camera goes far away and looks somewhere else. */
function leave() {
  const { camera, player } = ctx()
  fx.shot = { kind: 'last', seconds: 2.5, k: 0 }
  camera.position.copy(player.position).add(new THREE.Vector3(5, 3, 4))
  camera.lookAt(20, 0, 20)
  camera.updateMatrixWorld()
}
/** What belongs to the player's hands and is drawn: hammer, hands, a tin that they hold, and the steam from it. */
const inHands = () => {
  const out: string[] = []
  for (const root of ['stations:hands', 'stations:eat'])
    ctx()
      .scene.getObjectByName(root)!
      .traverse(o => {
        if (seen(o)) out.push(o.name)
      })
  for (const c of stations.lockers.meal.cans) if (c.state === 'hand' && c.o.visible) out.push(c.o.name)
  ctx().scene.traverse(o => {
    if (o.name === 'eat:puff' && seen(o)) out.push(o.name)
  })
  return out
}

it('hides the hammer and the hands at a window, and they are back when the camera is', () => {
  const w = ctx().world.windows.find(w => w.id === 'w2')!
  fake.rules.boards.set('w2', 3)
  stations.reset()
  stand(w.inside.x, w.inside.z, w.position.x, w.position.z)
  const nail = () => {
    for (let i = 1; i <= 30; i++) {
      Object.assign(fake.rules, {
        prompt: { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 0.75 },
        progress: 0.3 + i * 0.01,
      })
      run(STEP)
    }
  }
  nail()
  expect(inHands()).toContain('hammer')
  leave()
  nail()
  expect(inHands()).toEqual([])
  fx.shot = null
  stand(w.inside.x, w.inside.z, w.position.x, w.position.z)
  nail()
  expect(inHands()).toContain('hammer')
})
const tins: PerkId[] = ['ironbelly', 'quickhands', 'sealegs', 'secondwind']
it.each(tins)('hides a tin of %s and the hands around it, and throws the empty one from where the player is', perk => {
  const s = ctx().world.perks.find(p => p.perk === perk)!,
    can = stations.lockers.meal.cans.find(c => c.id === perk)!
  stand(s.position.x - 1.2, s.position.z, s.position.x, s.position.z)
  fake.perk(perk)
  run(0.7)
  expect(can.state).toBe('hand')
  expect(inHands().length).toBeGreaterThan(3)
  leave()
  for (let t = 0; t < 4; t += STEP) {
    run(STEP)
    expect(inHands()).toEqual([])
  }
  // On the floor one may see it, and it lies as near to the player as ever.
  expect(can.state).toBe('floor')
  expect(can.o.visible).toBe(true)
  expect(
    Math.hypot(can.o.position.x - ctx().player.position.x, can.o.position.z - ctx().player.position.z),
  ).toBeLessThan(2.6)
  expect(can.fall.from.distanceTo(ctx().player.eye(new THREE.Vector3()))).toBeLessThan(0.9)
})
it('leads a gun from its board and what the dead carried to the player, and not to the camera', () => {
  const s = ctx().world.wallWeapons.find(w => w.weapon === 'smg')!,
    eye = new THREE.Vector3(),
    at = new THREE.Vector3()
  stand(s.position.x, s.position.z - 1.3, s.position.x, s.position.z)
  const hung = ctx().scene.getObjectByName(`wall:${s.id}`)!.getObjectByName('hung')!,
    from = hung.getWorldPosition(new THREE.Vector3())
  leave()
  fake.sign('smg')
  let near = Infinity
  for (let t = 0; t < 0.4; t += STEP) {
    run(STEP)
    if (seen(hung)) near = Math.min(near, hung.getWorldPosition(at).distanceTo(ctx().player.eye(eye)))
  }
  expect(near).toBeLessThan(from.distanceTo(eye) - 0.2)
  expect(near).toBeLessThan(1.1)
  fake.drop(
    1,
    'boards',
    ctx()
      .player.position.clone()
      .add(new THREE.Vector3(0.4, 0, 0)),
    30,
  )
  run(1)
  fake.take(1)
  let last = Infinity
  for (let t = 0; t < 0.3; t += STEP) {
    run(STEP)
    ctx().scene.traverse(o => {
      if (o.name === 'pickup:boards' && seen(o)) last = o.getWorldPosition(at).distanceTo(ctx().player.eye(eye))
    })
  }
  expect(last).toBeLessThan(1)
})
