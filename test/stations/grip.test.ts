// What the zombies are told about the plank that one of them pulls at: where its hands belong.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, expect, it } from 'vitest'
import { MAX_BOARDS, STEP } from '../../src/contract.ts'
import { createStations, type AllStations } from '../../src/stations/index.ts'
import { createFake, toSurface, type Fake } from './fake.ts'

let fake: Fake, stations: AllStations
beforeAll(async () => {
  const file = readFileSync('public/stations/sculpt.bin')
  fake = createFake({
    binary: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  })
  stations = createStations(fake.ctx) as AllStations
  fake.ctx.stations = stations
  await stations.init()
}, 60000)
const spot = () => fake.ctx.world.windows.find(w => w.id === 'w2')!,
  root = () => fake.ctx.scene.getObjectByName('boards:w2')!
function start(n = MAX_BOARDS) {
  fake.clear()
  fake.rules.boards.set('w2', n)
  stations.reset()
  fake.run(stations, STEP)
}
const come = (id: number, gait: 'walk' | 'run' = 'walk') => {
  fake.list.push({ id, position: spot().outside.clone(), yaw: spot().yaw, gait, state: 'window', health: 100 })
}
const grip = (id: number) => stations.grip!(id)
/** All points of plank k as it is drawn, in the world. */
function wood(k: number) {
  const mesh = root().children[0] as THREE.Mesh,
    at = mesh.geometry.getAttribute('position'),
    each = at.count / MAX_BOARDS,
    out: THREE.Vector3[] = []
  for (let i = k * each; i < (k + 1) * each; i++)
    if (at.getX(i) || at.getY(i) || at.getZ(i))
      out.push(mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(at, i)))
  return out
}

/** How far a point in the world is from plank k. */
function toWood(k: number, q: THREE.Vector3) {
  const mesh = root().children[0] as THREE.Mesh,
    at = mesh.geometry.getAttribute('position'),
    each = at.count / MAX_BOARDS,
    index = [...mesh.geometry.index!.array].filter((_, i, a) => {
      const v = a[i - (i % 3)]
      return v >= k * each && v < (k + 1) * each
    })
  return toSurface(q, index, (v, out) => mesh.localToWorld(out.fromBufferAttribute(at, v))).near
}

it('gives both hands on the edge of the plank that goes next, the left one on the left', () => {
  const into = new THREE.Vector3(-Math.sin(spot().yaw), 0, -Math.cos(spot().yaw)),
    left = new THREE.Vector3(0, 1, 0).cross(into),
    axis = new THREE.Vector3(),
    d = new THREE.Vector3()
  start()
  expect(grip(7)).toBeNull()
  come(7)
  for (let k = MAX_BOARDS - 1; k >= 0; k--) {
    let both = 0
    const was = [new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < 130; i++) {
      // through a wide gap the second hand comes only for the last pulls
      fake.run(stations, STEP)
      const g = grip(7)
      if (i < 45 || !g) continue
      const p = wood(k),
        high = p.map(q => q.y),
        up = (Math.min(...high) + Math.max(...high)) / 2
      // The place where a hand is drawn when a picture shows just this step. One that is still coming is not there yet, but this is where it goes.
      for (let s = 0; s < 2; s++)
        if (g.on[s] > 0)
          expect(
            root()
              .localToWorld(d.copy(stations.boards.grips.find(b => b.id === 'w2')!.at[s]))
              .distanceTo(g.at[s]),
            `plank ${k}, step ${i}, hand ${s}`,
          ).toBeLessThan(0.001)
      for (let s = 0; s < 2; s++)
        if (g.on[s] === 1) {
          // On the wood.
          expect(toWood(k, g.at[s]), `plank ${k}, step ${i}, hand ${s}`).toBeLessThan(0.035)
          // y points away from the plank, over the edge. x goes along it to the left, z into the room.
          expect(Math.sign(axis.set(0, 1, 0).applyQuaternion(g.turn[s]).y), `plank ${k}`).toBe(
            Math.sign(g.at[s].y - up),
          )
          expect(axis.set(0, 0, 1).applyQuaternion(g.turn[s]).dot(into)).toBeGreaterThan(0.8)
          if (was[s].lengthSq())
            expect(was[s].distanceTo(g.at[s]), `plank ${k}, step ${i}, hand ${s}`).toBeLessThan(0.05)
          was[s].copy(g.at[s])
        } else was[s].set(0, 0, 0)
      if (g.on[0] === 1 && g.on[1] === 1) {
        both++
        expect(d.copy(g.at[0]).sub(g.at[1]).dot(left)).toBeGreaterThan(0.1)
      }
    }
    expect(both, `plank ${k}`).toBeGreaterThan(3)
    expect(grip(8)).toBeNull()
    fake.tear('w2')
  }
  fake.run(stations, 0.4)
  expect(grip(7)).toBeNull()
})
it('lets go when the plank is gone, and is over when its owner is', () => {
  start()
  come(7)
  fake.run(stations, 1.5)
  expect(grip(7)!.on).toEqual([1, 1])
  const at = grip(7)!.at[0].clone()
  fake.tear('w2')
  fake.run(stations, STEP * 4)
  const g = grip(7)!
  expect(g.on[0]).toBeLessThan(1)
  expect(g.on[0]).toBeGreaterThan(0)
  expect(g.at[0].distanceTo(at)).toBeLessThan(0.05)
  fake.list[0].state = 'dying'
  fake.run(stations, 0.3)
  expect(grip(7)).toBeNull()
  fake.list[0].state = 'window'
  fake.run(stations, 1)
  expect(grip(7)).not.toBeNull()
  stations.reset()
  expect(grip(7)).toBeNull()
})
it('is the same whether every step is drawn or hardly any, so that a run can be played again', () => {
  const play = (every: number) => {
    start(5)
    come(3, 'run')
    const out: number[] = []
    for (let i = 0; i < 40; i++) {
      if (i % 9 === 8) fake.tear('w2')
      fake.run(stations, 0.1, every)
      const g = grip(3)
      if (g) out.push(...g.on, ...g.at[0], ...g.at[1], ...g.turn[0].toArray(), ...g.turn[1].toArray())
      else out.push(-1)
    }
    return out
  }
  const all = play(1)
  expect(all.length).toBeGreaterThan(300)
  expect(play(6)).toEqual(all)
  expect(play(1000)).toEqual(all)
})
