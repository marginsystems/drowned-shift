// A door that opens is a reward: one looks first, light comes out of the other room, and all of it follows from rules.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { DOORS, freeAt, gap, shine, travel, type DoorKind } from '../../src/stations/doors.ts'
import { createStations } from '../../src/stations/index.ts'
import { DOORS as MAP } from '../../src/world/layout.ts'
import { createFake } from './fake.ts'

const kinds = ['shutter', 'freezer', 'net'] as const
function start() {
  const fake = createFake(),
    stations = createStations(fake.ctx)
  fake.ctx.stations = stations
  fake.clear()
  stations.reset()
  const find = (name: string) => fake.ctx.scene.getObjectByName(name)!
  return {
    fake,
    stations,
    find,
    air: find('doors:air') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>,
    light: find('crane:light') as THREE.PointLight,
    run: (seconds: number, each?: () => void) => {
      for (let i = Math.round(seconds / STEP); i--;) {
        fake.run(stations, STEP)
        each?.()
      }
    },
  }
}

describe('a door that opens', () => {
  it('lets one look before one walks: the way is free between 1 s and 1.8 s after paying, in the map too, where the gate with its motor needs a little over 3 s', () => {
    for (const id of kinds) {
      const { fake, run } = start(),
        from = fake.ctx.now
      fake.open(id)
      run(4)
      expect(
        fake.doorCalls.map(c => c.id),
        id,
      ).toEqual([id])
      const after = fake.doorCalls[0].now - from
      expect(after, id).toBeGreaterThanOrEqual(DOORS.look - STEP)
      expect(after, id).toBeLessThanOrEqual(1.8 + STEP)
    }
    // The dock shutter has a motor and takes its time, see gate.test.ts.
    for (const d of MAP) {
      const kind: DoorKind = /freezer/.test(d.id)
        ? 'freezer'
        : /net/.test(d.id)
          ? 'net'
          : d.id === 'dock-shutter'
            ? 'gate'
            : 'shutter'
      let t = 0
      while (t < 4 && !freeAt(kind, travel[kind](t), d)) t += 0.001
      expect(Math.max(DOORS.look, t), d.id).toBeLessThanOrEqual(kind === 'gate' ? 3.3 : 1.8)
    }
  })
  it('starts slowly, stops where one hears it stop, and stays there', () => {
    for (const kind of kinds) {
      const stop = DOORS[kind],
        quarter = travel[kind](stop * 0.25),
        k = (t: number) => travel[kind](t)
      expect(k(0), kind).toBe(0)
      if (kind !== 'net') expect(quarter, kind).toBeLessThan(0.05)
      expect(k(stop - 0.3), kind).toBeLessThan(1)
      expect(k(stop + 1.2), kind).toBe(1)
      for (let t = stop; t < stop + 1.5; t += 0.01) expect(Math.abs(k(t) - 1), kind).toBeLessThanOrEqual(0.0181)
    }
  })
  it('opens a gap that is never wider than what is free', () => {
    const size = { w: 2.2, h: 2.4 }
    for (const kind of kinds)
      for (const side of [-1, 1]) {
        let was = -1
        for (let k = 0; k <= 1; k += 0.01) {
          const g = gap(kind, k, size, side),
            area = (g.y - g.x) * (g.w - g.z)
          expect(area).toBeGreaterThanOrEqual(was)
          was = area
          expect(g.x).toBeGreaterThanOrEqual(-size.w / 2 - 1e-9)
          expect(g.y).toBeLessThanOrEqual(size.w / 2 + 1e-9)
          expect(g.w).toBeLessThanOrEqual(size.h)
        }
        expect(gap(kind, 0, size, side).toArray().every(Number.isFinite)).toBe(true)
        expect(was).toBeGreaterThan(size.w * size.h * 0.95)
      }
    // The freezer door runs to the right: what is free first is at the left.
    expect(gap('freezer', 0.5, size, 1).x).toBeCloseTo(-1.1)
    expect(gap('freezer', 0.5, size, -1).y).toBeCloseTo(1.1)
  })
  it('shines once: it only rises, over 0.6 s and more, and then only falls', () => {
    let turns = 0,
      way = 0,
      was = shine(0)
    for (let t = STEP; t < 5; t += STEP) {
      const s = shine(t),
        d = Math.sign(s - was)
      expect(Math.abs(s - was)).toBeLessThanOrEqual(STEP / 0.6)
      if (d && d !== way) {
        way = d
        turns++
      }
      was = s
    }
    expect(turns).toBe(2)
    expect(shine(0)).toBe(0)
    expect(shine(5)).toBe(0)
    for (const id of kinds) {
      const { fake, run, light, find, air } = start()
      run(1)
      fake.open(id)
      // The one real light goes out at the crane, comes up behind the door, goes down there, and only then is it back.
      let last = [light.intensity, ...light.getWorldPosition(new THREE.Vector3()).toArray()],
        jumped = 0,
        most = 0
      const seen: number[] = [],
        door = fake.ctx.world.doors.find(d => d.id === id)!.position
      run(5, () => {
        const p = light.getWorldPosition(new THREE.Vector3()),
          at = [light.intensity, ...p.toArray()]
        if (Math.hypot(at[1] - last[1], at[2] - last[2], at[3] - last[3]) > 0.3)
          jumped = Math.max(jumped, at[0], last[0])
        if (p.distanceTo(door) < 2.5) {
          seen.push(light.intensity)
          most = Math.max(most, light.intensity)
        }
        last = at
      })
      expect(jumped, id).toBeLessThan(0.6)
      expect(most, id).toBeGreaterThan(5)
      let turned = 0,
        dir = 0
      for (let i = 1; i < seen.length; i++) {
        const d = Math.sign(+(seen[i] - seen[i - 1]).toFixed(6))
        if (d && d !== dir) {
          dir = d
          turned++
        }
      }
      expect(turned, id).toBeLessThanOrEqual(2)
      expect(air.visible).toBe(false)
      expect(
        light.getWorldPosition(new THREE.Vector3()).distanceTo(find('crane').getWorldPosition(new THREE.Vector3())),
      ).toBeLessThan(5)
    }
  })
  it('shows the air before the door that opens, on the side of whoever paid, and nothing of it at rest', () => {
    for (const from of [1, -1]) {
      const { fake, stations, run, air } = start(),
        spot = fake.ctx.world.doors.find(d => d.id === 'shutter')!,
        f = new THREE.Vector3(-Math.sin(spot.yaw), 0, -Math.cos(spot.yaw)),
        way = new THREE.Vector3()
      run(0.5)
      expect(air.visible).toBe(false)
      fake.ctx.player.position.copy(spot.position).addScaledVector(f, 2 * from)
      fake.open('shutter')
      run(1)
      expect(air.visible).toBe(true)
      air.updateWorldMatrix(true, false)
      way.set(0, 0, 1).transformDirection(air.matrixWorld)
      expect(way.dot(f) * from).toBeCloseTo(1)
      expect(air.position.distanceTo(spot.position)).toBeLessThan(0.5)
      expect(air.material.uniforms.uT.value).toBeCloseTo(1, 1)
      // A new run in the middle of it begins with shut doors and clear air.
      fake.clear()
      stations.reset()
      run(STEP)
      expect(air.visible).toBe(false)
      expect(stations.doors.openness('shutter')).toBe(0)
    }
  })
  it('leaves the light to the crane while that works', () => {
    const { fake, run, light, find } = start()
    run(0.5)
    fake.crate('lift', { seconds: 2.4 })
    run(1)
    fake.open('shutter')
    run(1.3, () =>
      expect(
        light.getWorldPosition(new THREE.Vector3()).distanceTo(find('crane').getWorldPosition(new THREE.Vector3())),
      ).toBeLessThan(5),
    )
  })
})
