// What is behind a wall is left out of the picture, and nothing else is.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { everything } from '../../src/core/everything.ts'
import { Batch } from '../../src/stations/batch.ts'
import { createStations } from '../../src/stations/index.ts'
import { createFake, HALL } from './fake.ts'

/** The hall, and behind its shutter another room with a crate in it. */
function start() {
  const fake = createFake(),
    { world, scene, camera } = fake.ctx,
    there = world.crates[1]
  there.position.set(-2, 0, -HALL.z - 3)
  ;(there as { zone: string }).zone = 'shutter'
  Object.assign(world, {
    zoneAt: (p: THREE.Vector3) => (Math.abs(p.x) > HALL.x || p.z > HALL.z ? null : p.z < -HALL.z ? 'shutter' : 'a'),
  })
  const stations = createStations(fake.ctx)
  fake.ctx.stations = stations
  stations.reset()
  fake.run(stations, 0.1)
  const look = (x: number, z: number, yaw: number) => {
    camera.position.set(x, 1.65, z)
    camera.rotation.set(0, yaw, 0)
    camera.updateMatrixWorld()
    scene.onBeforeRender(null as never, scene, camera, null as never, null as never, null as never)
  }
  const drawn = (name: string) => {
    let n = 0
    scene.traverse(o => {
      if ((o as THREE.Mesh).isMesh && o.name === `stations:solid:${name}`) {
        n++
        expect(stations.sight.places.find(p => p.name === name)!.shows).toBe(o.layers.test(camera.layers))
        if (!o.layers.test(camera.layers)) n -= 10
      }
    })
    if (!n || n < -10) throw new Error(`${n} batches for ${name}`)
    return n > 0
  }
  return { fake, stations, look, drawn, there: `crane:${there.id}`, scene, camera }
}

describe('what is drawn', () => {
  it('is nothing of the next room while its door is shut, and all of it that the doorway shows once it is paid for', () => {
    const { fake, look, drawn, there } = start()
    look(-2, 0, 0)
    expect(drawn('door:shutter')).toBe(true)
    expect(drawn(there)).toBe(false)
    fake.open('shutter')
    look(-2, 0, 0)
    expect(drawn(there)).toBe(true)
    look(-2, 0, Math.PI)
    expect(drawn(there), 'behind the eye').toBe(false)
    look(11, -5, 0)
    expect(drawn(there), 'ahead, but the doorway is out of the picture').toBe(false)
    fake.rules.openDoors.clear()
    look(-2, 0, 0)
    expect(drawn(there)).toBe(false)
  })
  it('is also what stands close behind the eye, because its shadow may lie in front, and not what is far behind it', () => {
    const { look, stations } = start(),
      shows = (n: string) => stations.sight.places.find(p => p.name === n)!.shows
    look(-8, HALL.z - 1, 0)
    expect(shows('wall:wall-pump')).toBe(true)
    expect(shows('door:shutter')).toBe(true)
    look(-8, HALL.z - 1, Math.PI)
    expect(shows('wall:wall-pump')).toBe(true)
    expect(shows('door:net')).toBe(false)
  })
  it('is a door from both of its sides, and what the player holds from everywhere', () => {
    const { look, stations } = start(),
      shows = (n: string) => stations.sight.places.find(p => p.name === n)!.shows
    look(-2, -HALL.z - 3, Math.PI)
    expect(shows('door:shutter')).toBe(true)
    expect(shows('door:freezer')).toBe(false)
    expect(shows('wall:wall-pump')).toBe(false)
    expect(shows('own')).toBe(true)
  })
  it('is everything from outside, from inside a wall, and when somebody wants all there is on the graphics card', () => {
    const { look, stations, scene } = start(),
      all = () => stations.sight.places.every(p => p.shows)
    look(-2, 0, 0)
    expect(all()).toBe(false)
    look(30, 0, 1)
    expect(all()).toBe(true)
    look(-2, 0, 0)
    expect(all()).toBe(false)
    const back = everything(scene)
    look(-2, 0, 0)
    expect(all()).toBe(true)
    back()
    look(-2, 0, 0)
    expect(all()).toBe(false)
  })
  it('has bounds around every piece that shows, after whatever happens', () => {
    const { fake, stations } = start(),
      ball = new THREE.Sphere(),
      check = () => {
        for (const b of [stations.look.solid, stations.look.decal])
          for (const g of b.groups) {
            expect(g.mesh.visible, g.name).toBe(g.pieces.some(p => p.seen))
            expect(g.mesh.frustumCulled).toBe(true)
            for (const p of g.pieces)
              if (p.seen) {
                ball.copy(p.forms[p.form].boundingSphere!).applyMatrix4(p.o.matrixWorld)
                expect(
                  ball.center.distanceTo(g.ball.center) + ball.radius,
                  `${g.name} ${p.o.name}`,
                ).toBeLessThanOrEqual(g.ball.radius + 1e-3)
              }
          }
      }
    check()
    for (const does of [
      () => fake.open('shutter'),
      () => fake.crate('lift', { seconds: 1 }),
      () => fake.crate('roll', { seconds: 1 }),
      () => fake.crate('sunk'),
      () => fake.crate('move', { seconds: 2, at: fake.ctx.world.crates[1].position }),
      () => fake.perk('ironbelly'),
      () => fake.tear('w1'),
      () => stations.reset(),
    ]) {
      does()
      for (let i = 0; i < 4; i++) {
        fake.run(stations, 0.4)
        check()
      }
    }
  })
  it('has bounds around a piece that stands still and turns into something bigger', () => {
    const root = new THREE.Group(),
      o = new THREE.Object3D(),
      all = new Batch(new THREE.MeshBasicMaterial(), 'test', false)
    root.add(o)
    const forms = [1, 9].map(w => {
        const g = new THREE.BoxGeometry(w, 1, 1)
        g.computeBoundingSphere()
        return g
      }),
      p = all.add(o, ...forms)
    root.updateMatrixWorld(true)
    all.seal(root, () => 'here')
    const [g] = all.groups
    expect(g.ball.radius).toBeLessThan(1)
    all.turn(p, 1)
    all.sync(root)
    expect(g.ball.radius).toBeGreaterThan(4.5)
    all.turn(p, 0)
    all.sync(root)
    expect(g.ball.radius).toBeLessThan(1)
  })
})

describe('the shaders', () => {
  it('ask for no value of the first or the last corner alone, which costs a Mac a new list of corners for every piece', () => {
    const { stations, scene } = start(),
      kinds = (g: THREE.BufferGeometry, name: string) => {
        const k = g.getAttribute('kind'),
          i = g.index
        if (!k || !i) return 0
        let bad = 0
        for (let n = 0; n < i.count; n += 3)
          if (k.getX(i.getX(n)) !== k.getX(i.getX(n + 1)) || k.getX(i.getX(n)) !== k.getX(i.getX(n + 2))) bad++
        expect(bad, `${name}: triangles between two kinds of surface`).toBe(0)
        return i.count
      }
    for (const b of [stations.look.solid, stations.look.decal])
      for (const p of b.placed) for (const f of p.forms) kinds(f, p.o.name)
    let n = 0
    scene.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && !(m as unknown as THREE.BatchedMesh).isBatchedMesh) n += kinds(m.geometry, o.name)
    })
    expect(n).toBeGreaterThan(0)
    const seen = new Set<THREE.Material>()
    scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if (m?.name?.startsWith('stations:')) seen.add(m)
    })
    expect(seen.size).toBeGreaterThan(3)
    for (const m of seen) {
      const s = {
        uniforms: {},
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      }
      m.onBeforeCompile(s as never, null as never)
      expect(s.vertexShader + s.fragmentShader, m.name).not.toMatch(/\bflat\s+(varying|in|out)\b/)
      const raw = m as THREE.ShaderMaterial
      if (raw.isShaderMaterial)
        expect(raw.vertexShader + raw.fragmentShader, m.name).not.toMatch(/\bflat\s+(varying|in|out)\b/)
    }
  })
})
