import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { STEP, type PickupId } from '../../src/contract.ts'
import { createStations } from '../../src/stations/index.ts'
import { light, PICKUPS } from '../../src/stations/pickups.ts'
import { createFake } from './fake.ts'
import { hall } from './hall.ts'

const fake = createFake(),
  stations = createStations(fake.ctx),
  { scene, camera } = fake.ctx,
  KINDS: PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards'],
  v = new THREE.Vector3()
const run = (s: number) => fake.run(stations, s),
  groups = () => {
    const all: THREE.Object3D[] = []
    scene.traverse(o => {
      if (o.name === 'pickup' && o.visible) all.push(o)
    })
    return all
  }
const named = (name: string) => {
  const all: THREE.Object3D[] = []
  scene.traverse(o => {
    if (o.name === name && o.visible) all.push(o)
  })
  return all
}

const pools = () => {
  const n = named('pickup-pool').length
  expect(named('pickup-air').length).toBe(n)
  return n
}

const thing = (g: THREE.Object3D) => {
  const seen = g.children.filter(o => o.name.startsWith('pickup:') && o.visible)
  expect(seen.length).toBe(1)
  return seen[0]
}

const bright = (g: THREE.Object3D) => {
  const m = (
    g.children.find(
      o => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).name === 'stations:drop',
    ) as THREE.Mesh
  ).material as THREE.ShaderMaterial
  return (m.uniforms.tone.value as THREE.Color).g
}
function look(x: number, z: number, atX = 0, atZ = 0) {
  camera.position.set(x, 1.65, z)
  camera.lookAt(atX, 0.9, atZ)
  camera.updateMatrixWorld()
}

beforeEach(() => {
  fake.clear()
  stations.reset()
  fake.ctx.settings.fewerFlashes = false
  look(0, 2)
})

describe('what the dead carried', () => {
  it('is what the bus says after any order of drop, take and gone, and nothing is left of it after a reset', () => {
    let seed = 11
    const dice = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32,
      there = new Map<number, PickupId>()
    for (let i = 0; i < 200; i++) {
      const d = dice(),
        any = [...there.keys()][Math.floor(dice() * there.size)]
      if (d < 0.5 && there.size < 6) {
        const kind = KINDS[Math.floor(dice() * 4)]
        there.set(i, kind)
        fake.drop(i, kind, new THREE.Vector3(dice() * 6 - 3, 0, dice() * 4 - 2), 25)
      } else if (d < 0.75 && any !== undefined) {
        fake.take(any)
        there.delete(any)
      } else if (d < 0.95 && any !== undefined) {
        fake.gone(any)
        there.delete(any)
      } else if (d >= 0.97) {
        stations.reset()
        there.clear()
        run(STEP)
        expect(groups().length + pools(), `reset ${i}`).toBe(0)
      }
      run(dice() * 0.3)
      expect(stations.pickups.shown().sort()).toEqual([...there.keys()].sort())
      if (dice() < 0.3) {
        run(PICKUPS.take + STEP)
        expect(
          groups()
            .map(g => thing(g).name)
            .sort(),
          `after ${i}`,
        ).toEqual([...there.values()].map(k => `pickup:${k}`).sort())
        expect(pools()).toBe(there.size)
      }
    }
  })
  it('has its face to the player from every side, near and far', () => {
    fake.drop(1, 'boards', new THREE.Vector3(0, 0, 0), 25)
    run(1)
    for (let a = 0; a < 6.3; a += 0.45)
      for (const far of [1.4, 6]) {
        look(Math.sin(a) * far, Math.cos(a) * far)
        run(0.4)
        const o = thing(groups()[0])
        o.updateWorldMatrix(true, false)
        const face = v.set(0, 0, 1).transformDirection(o.matrixWorld).clone(),
          to = camera.position.clone().sub(o.getWorldPosition(v)).normalize()
        expect(face.dot(to), `from ${a.toFixed(1)}, ${far} m`).toBeGreaterThan(0.85)
      }
  })
  it('sinks for its last seconds, and its light makes no more than two flashes in any second, and none with the setting for fewer', () => {
    const N = Math.round(PICKUPS.end / STEP)
    for (const calm of [false, true]) {
      const turns: number[] = []
      let hi = 1,
        lo = 1,
        way = 0
      for (let i = 0; i <= N; i++) {
        const l = light(PICKUPS.end - i * STEP, calm)
        expect(l).toBeGreaterThan(0.3)
        expect(l).toBeLessThanOrEqual(1)
        hi = Math.max(hi, l)
        lo = Math.min(lo, l)
        if (way <= 0 && l - lo >= 0.1) {
          turns.push(i * STEP)
          way = 1
          hi = l
        } else if (way >= 0 && hi - l >= 0.1) {
          turns.push(i * STEP)
          way = -1
          lo = l
        }
      }
      const most = Math.max(...turns.map(t => turns.filter(x => x >= t && x < t + 1).length))
      if (calm) expect(turns.length).toBe(1)
      else {
        expect(most).toBeLessThanOrEqual(4)
        expect(turns.length).toBeGreaterThan(8)
      }
    }
    fake.drop(1, 'deadcalm', new THREE.Vector3(0, 0, 0), PICKUPS.end + 2)
    run(1.9)
    const g = groups()[0]
    let high = g.position.y,
      was = bright(g)
    expect(high).toBeGreaterThan(PICKUPS.height - 0.06)
    for (let t = 0; t < PICKUPS.end - 0.1; t += STEP) {
      run(STEP)
      expect(Math.abs(g.position.y - high)).toBeLessThan(0.01)
      expect(Math.abs(bright(g) - was), `light at ${t.toFixed(2)}`).toBeLessThan(0.1)
      high = g.position.y
      was = bright(g)
      expect(g.visible).toBe(true)
    }
    expect(high).toBeLessThan(PICKUPS.low + 0.06)
    run(0.3)
    expect(groups().length).toBe(0)
  })
  it('is drawn larger from the other end of the hall, with more light round it, and grows without a leap on the way there', () => {
    fake.drop(1, 'fullcrate', new THREE.Vector3(0, 0, 0), 25)
    run(1)
    const g = groups()[0],
      glow = () =>
        ((named('pickup-air')[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.size.value as number
    let size = 1,
      light = 1
    for (let far = 1.5; far < 20; far += 6 * STEP) {
      look(0, far)
      run(STEP)
      expect(g.scale.x, `at ${far.toFixed(1)}`).toBeGreaterThanOrEqual(size - 1e-6)
      expect(g.scale.x - size).toBeLessThan(0.02)
      expect(glow() - light).toBeLessThan(0.04)
      size = g.scale.x
      light = glow()
      if (far < 3.9) expect(size).toBeCloseTo(1, 5)
    }
    expect(size).toBeGreaterThan(1.5)
    expect(size).toBeLessThan(1.7)
    expect(light).toBeGreaterThan(2)
  })
  it('leans towards a player who comes near, never farther than it may, and its beads go from the puddle to it', () => {
    const p = fake.ctx.player.position,
      was = p.clone()
    for (let a = 0; a < 6.3; a += 0.7) {
      stations.reset()
      p.set(Math.sin(a) * 4, 0, Math.cos(a) * 4)
      fake.drop(1, 'boards', new THREE.Vector3(0, 0, 0), 25)
      run(1)
      const g = groups()[0],
        at = v.clone()
      expect(Math.hypot(g.position.x, g.position.z)).toBeLessThan(1e-6)
      at.copy(g.position)
      for (let far = 4; far > -1; far -= 6 * STEP) {
        p.set(Math.sin(a) * far, 0, Math.cos(a) * far)
        run(STEP)
        expect(g.position.distanceTo(at), `at ${far.toFixed(2)}`).toBeLessThan(0.09)
        at.copy(g.position)
        expect(Math.hypot(at.x, at.z)).toBeLessThan(PICKUPS.lean + 1e-6)
        for (const name of ['pickup-air', 'pickup-pool']) {
          const o = named(name)[0] as THREE.Mesh,
            lean = (o.material as THREE.ShaderMaterial).uniforms.lean.value as THREE.Vector2
          expect(Math.hypot(o.position.x, o.position.z), `${name} stays`).toBe(0)
          expect(Math.hypot(lean.x - at.x, lean.y - at.z), `${name} knows where the drop is`).toBeLessThan(1e-6)
        }
        if (far > 0.9 && far < 1.1) expect(at.x * Math.sin(a) + at.z * Math.cos(a)).toBeGreaterThan(PICKUPS.lean * 0.9)
      }
    }
    p.copy(was)
  })
  it('goes to the hands when it is taken: at once, without a leap, and out of the picture below', () => {
    for (const kind of KINDS)
      for (const [far, wait] of [
        [1.3, 1],
        [0.4, 3],
        [1.2, 0],
        [1.3, 24.5],
      ]) {
        stations.reset()
        look(0, far)
        fake.drop(5, kind, new THREE.Vector3(0, 0, 0), 25)
        if (wait) run(wait)
        const at = `${kind} from ${far}, after ${wait}`
        fake.take(5)
        expect(stations.pickups.shown()).toEqual([])
        run(STEP)
        const g = groups()[0],
          o = thing(g),
          was = o.getWorldPosition(new THREE.Vector3())
        let last = 0
        expect(was.distanceTo(g.position), at).toBeLessThan(0.1)
        for (let t = STEP * 2; t < PICKUPS.take + 0.1; t += STEP) {
          run(STEP)
          if (!g.visible) break
          o.getWorldPosition(v)
          expect(v.distanceTo(was), `${at}, a leap at ${t.toFixed(2)}`).toBeLessThan(0.3)
          was.copy(v)
          last = t
        }
        expect(last, at).toBeGreaterThan(PICKUPS.take - 0.05)
        expect(g.visible, at).toBe(false)
        expect(pools(), at).toBe(0)
        expect(was.y, at).toBeLessThan(camera.position.y - 0.4)
      }
  })
})

describe('tins and pickups', () => {
  it('show what lies there until it is taken or gone', () => {
    const { fake, stations, run } = hall(),
      kinds: PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards']
    kinds.forEach((k, i) => fake.drop(i, k, new THREE.Vector3(i, 0, 0), 10))
    run(1)
    expect(stations.pickups.shown()).toEqual([0, 1, 2, 3])
    fake.take(1)
    fake.gone(2)
    run(STEP)
    expect(stations.pickups.shown()).toEqual([0, 3])
    run(9.5)
    expect(stations.pickups.shown()).toEqual([])
    fake.drop(9, 'boards')
    stations.reset()
    expect(stations.pickups.shown()).toEqual([])
    for (let i = 20; i < 40; i++) fake.drop(i, 'boards')
    expect(stations.pickups.shown().length).toBe(8)
  })
})
