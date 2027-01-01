import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createStations } from '../../src/stations/index.ts'
import { createFake } from './fake.ts'
import { hall } from './hall.ts'

describe('the whole part', () => {
  it('works while every other part is a stub', () => {
    const { fake, stations, run } = hall({ guns: false })
    fake.open('shutter')
    fake.crate('lift')
    run(3)
    fake.crate('roll', { weapon: 'pump' })
    run(3)
    expect(stations.crane!.crate).toBe(1)
    const bare = createFake()
    Object.assign(bare.ctx.world, { windows: [], doors: [], wallWeapons: [], perks: [], crates: [] })
    const none = createStations(bare.ctx)
    none.reset()
    bare.run(none, 1)
    bare.crate('lift', { at: new THREE.Vector3() })
    bare.run(none, 1)
    expect(none.crateAt).toBe(bare.ctx.world.start)
  })
  it('stands still in a pause', () => {
    const { fake, stations, run } = hall()
    fake.open('shutter')
    fake.tear('w1', true)
    run(0.6)
    const mesh = fake.ctx.scene.getObjectByName('boards:w1')!.children[0] as THREE.Mesh,
      now = () => Array.from(mesh.geometry.getAttribute('position').array.slice(0, 5000)),
      was = now()
    for (let i = 0; i < 30; i++) stations.frame(1 / 60, 1)
    expect(now()).toEqual(was)
  })
})
