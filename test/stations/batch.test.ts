import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createStations } from '../../src/stations/index.ts'
import { createFake, type Fake } from './fake.ts'
import { dice, hall } from './hall.ts'

describe('the budget', () => {
  function draws(fake: Fake) {
    const { camera, scene } = fake.ctx,
      view = new THREE.Frustum(),
      m4 = new THREE.Matrix4()
    let most = 0
    for (let i = 0; i < 16; i++) {
      camera.position.set(0, 1.65, 0)
      camera.rotation.set(0, (i / 8) * Math.PI, 0)
      camera.updateMatrixWorld()
      scene.updateMatrixWorld()
      scene.onBeforeRender(null as never, scene, camera, null as never, null as never, null as never)
      most = Math.max(
        most,
        seen(
          scene,
          camera,
          view.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)),
        ),
      )
    }
    return most
  }
  function seen(root: THREE.Object3D, camera: THREE.Camera, view: THREE.Frustum) {
    let n = 0
    root.traverseVisible(o => {
      const m = o as THREE.Mesh
      if (!o.layers.test(camera.layers) || (m.isMesh && m.frustumCulled && !view.intersectsObject(m))) return
      if ((m.isMesh && !(o instanceof THREE.InstancedMesh)) || o instanceof THREE.Sprite)
        n += Array.isArray(m.material) ? m.material.length : 1
      else if (o instanceof THREE.InstancedMesh && o.count) n++
    })
    return n
  }
  it('is kept in a map as big as the real one, at its busiest', () => {
    const fake = createFake({ guns: false }),
      w = fake.ctx.world,
      more = <T extends { id: string }>(all: T[], to: number) => {
        for (let i = 0; all.length < to; i++) all.push({ ...all[i], id: `${all[i].id}+` })
      }
    more(w.windows, 10)
    more(w.doors, 4)
    more(w.wallWeapons, 5)
    more(w.crates, 3)
    const stations = createStations(fake.ctx)
    fake.ctx.stations = stations
    stations.reset()
    for (const d of ['shutter', 'freezer', 'net']) fake.open(d)
    for (let i = 0; i < 9; i++) fake.drop(i, (['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const)[i % 4])
    fake.tear('w1', true)
    fake.perk('sealegs')
    fake.crate('lift', { seconds: 1 })
    fake.run(stations, 1.3)
    const n = draws(fake)
    expect(stations.crane!.crate).toBeGreaterThan(0)

    expect(n).toBeGreaterThan(20)
    expect(n).toBeLessThanOrEqual(50)
  })
  it('draws every piece where its object is, and none that is hidden', () => {
    const { fake, stations, run } = hall(),
      { solid, decal, root } = stations.look,
      at = new THREE.Matrix4(),
      roll = dice(4)
    const agree = () => {
      for (const batch of [solid, decal])
        for (const p of batch.placed) {
          let seen = true
          for (let o: THREE.Object3D | null = p.o; o; o = o.parent) seen &&= o.visible
          expect(p.mesh!.getVisibleAt(p.id), p.o.name).toBe(seen)
          if (seen) {
            p.mesh!.getMatrixAt(p.id, at)
            p.o.updateWorldMatrix(true, false)
            for (let i = 0; i < 16; i++) expect(at.elements[i]).toBeCloseTo(p.o.matrixWorld.elements[i], 4)
          }
        }
    }
    expect(solid.placed.length).toBeGreaterThan(40)
    expect(root.parent).toBe(fake.ctx.scene)
    agree()
    const does = [
      () => fake.open('shutter'),
      () => fake.open('freezer'),
      () => fake.open('net'),
      () => fake.perk('ironbelly'),
      () => fake.drop(1, 'boards'),
      () => fake.crate('lift', { seconds: 1 }),
      () => fake.crate('roll', { seconds: 1 }),
      () => fake.crate('sunk'),
      () => fake.crate('move', { at: fake.ctx.world.crates[1].position }),
      () => stations.reset(),
    ]
    for (let i = 0; i < 25; i++) {
      does[Math.floor(roll() * does.length)]()
      run(0.1 + roll())
      agree()
    }
  })
})
