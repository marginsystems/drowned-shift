import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type DoorSpot } from '../../src/contract.ts'
import { DOORS, freeAt, gap, kindOf, PLATE, shine, travel, type DoorKind } from '../../src/stations/doors.ts'
import { createStations } from '../../src/stations/index.ts'
import { crust } from '../../src/stations/rime.ts'
import { DOORS as MAP } from '../../src/world/layout.ts'
import { createFake, HALL } from './fake.ts'
import { hall } from './hall.ts'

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

describe('doors', () => {
  const kinds = ['shutter', 'freezer', 'net']

  const free = (id: string, k: number, size: { w: number; h: number }) =>
    id === 'freezer' ? k * (size.w + 0.14) - 0.12 : k * (size.h - 0.06)

  const clear = (id: string, size: { w: number; h: number }) =>
    (id === 'freezer' ? size.w : Math.min(2, size.h - 0.06)) - 0.001
  it('are free by the same rule for every size of opening, and one that is lower than a person only when all the way up', () => {
    const first = (kind: 'freezer' | 'net' | 'shutter', size: { w: number; h: number }) => {
      let k = 0
      while (k < 1 && !freeAt(kind, k, size)) k = Math.min(1, k + 0.0005)
      expect(freeAt(kind, k, size), kind).toBe(true)
      return k
    }
    for (const w of [1, 2.2, 4]) {
      const size = { w, h: 2.4 }
      expect(free('freezer', first('freezer', size), size)).toBeGreaterThan(clear('freezer', size))
    }
    for (const h of [1.8, 2.3, 3])
      for (const kind of ['net', 'shutter'] as const) {
        const size = { w: 2, h },
          k = first(kind, size)
        expect(free(kind, k, size)).toBeGreaterThan(clear(kind, size))
        if (h < 2) expect(k).toBe(1)
      }
  })
  it('have a net that is lit by its folds before it was ever opened', () => {
    const { fake } = start()
    let turned = 0
    fake.ctx.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name !== 'stations:net') return
      const normal = (o.geometry as THREE.BufferGeometry).getAttribute('normal')
      for (let i = 0; i < normal.count; i++) turned = Math.max(turned, Math.hypot(normal.getX(i), normal.getY(i)))
    })
    expect(turned).toBeGreaterThan(0.05)
  })
  it('are what the world calls them', () => {
    const say = (id: string, label: string, joins: [string, string]) =>
      kindOf({ id, label, joins } as unknown as DoorSpot)
    expect([
      say('freezer-door', 'Freezer door', ['packing', 'cold']),
      say('dock-shutter', 'Dock shutter', ['packing', 'slipway']),
      say('boiler-shutter', 'Boiler house shutter', ['cold', 'boiler']),
      say('net-gate', 'Net gate', ['boiler', 'slipway']),
    ]).toEqual(['freezer', 'shutter', 'shutter', 'net'])
  })
  it('clear the way once, and only when a standing person fits', () => {
    for (const d of hall().fake.ctx.world.doors)
      if (d.id !== 'freezer') expect(clear(d.id, d.size)).toBeCloseTo(1.999, 9)
    for (const id of kinds) {
      const { fake, stations, run } = hall(),
        size = fake.ctx.world.doors.find(d => d.id === id)!.size
      fake.open(id)
      for (let i = 0; i < 240; i++) {
        run(STEP)
        const k = stations.doors.openness(id),
          call = fake.doorCalls.filter(c => c.id === id)
        if (call.length) expect(free(id, k, size), id).toBeGreaterThan(clear(id, size))
      }
      expect(fake.doorCalls, id).toEqual([{ id, open: true, now: expect.any(Number) as number }])
      expect(stations.doors.openness(id)).toBe(1)
    }
  })
  it('never move back over anybody while a run goes on', () => {
    for (const id of kinds) {
      const { fake, stations, run } = hall(),
        size = fake.ctx.world.doors.find(d => d.id === id)!.size
      let last = 0
      fake.open(id)
      for (let i = 0; i < 400; i++) {
        run(STEP)
        const k = stations.doors.openness(id)

        expect(k).toBeGreaterThan(last - 0.02)
        last = Math.max(last, k)
        if (fake.doorCalls.length) expect(free(id, k, size), id).toBeGreaterThan(clear(id, size))
        if (i === 200) fake.ctx.bus.emit('door:open', { door: id, at: new THREE.Vector3() })
      }
      expect(fake.doorCalls.filter(c => !c.open)).toEqual([])
    }
  })
  it('carry their price on both sides until they are paid for: then it falls, stays above the floor and lies flat', () => {
    const { fake, stations, run } = hall(),
      at = new THREE.Vector3()
    for (const id of kinds) {
      const spot = fake.ctx.world.doors.find(d => d.id === id)!,
        plates: THREE.Object3D[] = [],
        floor = spot.position.y
      fake.ctx.scene.getObjectByName(`door:${id}`)!.traverse(o => {
        if (o.name === 'door-plate') plates.push(o)
      })
      expect(plates.length, id).toBe(2)
      const box = (o: THREE.Object3D) => {
        const b = new THREE.Box3()
        o.updateWorldMatrix(true, false)
        for (const x of [-0.5, 0.5])
          for (const y of [0, 1])
            for (const z of [0, 0.022]) b.expandByPoint(o.localToWorld(at.set(x * PLATE.w, y * PLATE.h, z)))
        return b
      }
      const hangs = () => {
        for (const o of plates) {
          const b = box(o)
          expect(b.min.y - floor, id).toBeGreaterThan(1)
          expect(b.max.y - floor, id).toBeLessThan(spot.size.h)
          expect(b.max.y - b.min.y, id).toBeCloseTo(PLATE.h, 2)
        }
      }
      hangs()
      run(1)
      hangs()

      expect(
        plates.map(o => o.position.x),
        id,
      ).toEqual([0, 0])
      expect((spot.size.w - PLATE.w) / 2, id).toBeGreaterThan(0.4)
      expect(plates[0].position.z - plates[1].position.z, id).toBeGreaterThan(0.06)

      const [front, rear] = plates.map(o => o.getWorldDirection(new THREE.Vector3()))
      expect(front.dot(rear), id).toBeCloseTo(-1, 5)
      fake.open(id)
      for (let i = 0; i < 120; i++) {
        run(STEP)
        for (const o of plates) expect(box(o).min.y - floor, id).toBeGreaterThan(-0.001)
      }
      for (const o of plates) expect(box(o).max.y - floor, id).toBeLessThan(0.05)
      fake.rules.openDoors.clear()
      stations.reset()
      hangs()
    }
  })
  it('line the opening from one face of the wall to the other, and leave the way free', () => {
    const { fake, stations } = hall(),
      p = new THREE.Vector3(),
      all = stations.look.solid.placed.filter(q => q.o.name === 'door-lining')
    expect(all.length).toBe(kinds.length)
    for (const { o, forms } of all) {
      o.updateWorldMatrix(true, false)
      const id = o.parent!.name.split(':')[1],
        { position: at, size } = fake.ctx.world.doors.find(d => d.id === id)!,
        points = forms[0].getAttribute('position'),
        all = new THREE.Box3(),
        floor = new THREE.Box3()
      for (let i = 0; i < points.count; i++) {
        o.localToWorld(p.fromBufferAttribute(points, i)).sub(at)
        all.expandByPoint(p)
        if (p.y < 0.005) floor.expandByPoint(p)
        expect(
          Math.abs(p.x) > size.w / 2 - 0.005 || p.y < 0.02 || p.y > size.h - 0.005,
          `${id}: ${p.toArray().join()}`,
        ).toBe(true)
      }
      for (const b of [all, floor]) {
        expect(b.max.x, id).toBeCloseTo(size.w / 2, 3)
        expect(b.min.x, id).toBeCloseTo(-size.w / 2, 3)
        expect(b.min.z, id).toBeLessThan(-HALL.t / 2 + 0.001)
        expect(b.max.z, id).toBeGreaterThan(HALL.t / 2 - 0.001)
      }
      expect(all.min.y, id).toBeGreaterThan(-0.001)
      expect(all.max.y, id).toBeCloseTo(size.h, 3)
    }
  })
  it('follow rules without an event, close only in reset, and open again in the next run', () => {
    const { fake, stations, run } = hall()
    for (const id of kinds) fake.rules.openDoors.add(id)
    run(4)
    expect(fake.blocked.size).toBe(0)
    fake.rules.openDoors.clear()
    run(1)
    expect(fake.blocked.size).toBe(0)
    stations.reset()
    expect([...fake.blocked].sort()).toEqual([...kinds].sort())
    for (const id of kinds) expect(stations.doors.openness(id)).toBe(0)
    run(1)
    fake.open('net')
    run(4)
    expect(fake.blocked.has('net')).toBe(false)
  })
  it('shed the rime of the freezer: it falls to the floor in front of the door, some stays, and a new run has it back', () => {
    const { fake, stations, run } = hall(),
      plates: THREE.Object3D[] = [],
      v = new THREE.Vector3()
    fake.ctx.scene.traverse(o => {
      if (o.name === 'freezer-rime') plates.push(o)
    })
    run(STEP)
    expect(plates.length).toBeGreaterThan(12)
    expect(plates.every(o => o.visible)).toBe(true)
    const door = plates[0].parent!,
      room = door.parent!,
      rest = plates.map(o => o.position.clone()),
      last = plates.map(o => room.worldToLocal(o.getWorldPosition(new THREE.Vector3())))
    fake.open('freezer')
    for (let i = 0; i < 180; i++) {
      run(STEP)
      door.updateWorldMatrix(true, true)
      plates.forEach((o, k) => {
        if (!o.visible) return
        room.worldToLocal(o.getWorldPosition(v))
        expect(v.y, 'above the floor').toBeGreaterThan(-0.02)
        expect(o.position.z, 'in front of the door').toBeGreaterThanOrEqual(rest[k].z)

        if (o.position.y < rest[k].y - 0.005 && last[k].y < rest[k].y)
          expect(Math.abs(v.x - last[k].x), 'straight down').toBeLessThan(0.002)
        last[k].copy(v)
      })
    }
    const left = plates.filter(o => o.visible).length
    expect(left).toBeGreaterThan(2)
    expect(left).toBeLessThan(plates.length * 0.6)
    stations.reset()
    run(STEP)
    expect(plates.every((o, k) => o.visible && o.position.distanceTo(rest[k]) < 1e-6)).toBe(true)
  })
  it('let no corner of a plate go through the floor before it shatters', () => {
    const v = new THREE.Vector3(),
      turn = new THREE.Euler()
    let fell = 0
    for (const lead of [1, -1] as const)
      for (const p of crust(2.2, 2.4, lead, () => false)) {
        if (p.lands === Infinity) continue
        fell++
        let low = Infinity
        const all = p.lands - p.loose
        expect(all).toBeGreaterThan(0)
        for (let k = 0; k <= 40; k++) {
          const f = (all * k) / 40
          turn.set(p.spin[0] * f, p.spin[1] * f, p.spin[2] * f)
          for (let i = 0; i < p.geo.p.length; i += 3)
            low = Math.min(low, v.fromArray(p.geo.p, i).applyEuler(turn).y + p.at[1] - 4.9 * f * f)
        }
        expect(low, 'not through it').toBeGreaterThan(-0.06)
        expect(low, 'and not in the air').toBeLessThan(0.01)
      }
    expect(fell).toBeGreaterThan(20)
  })
  it('ignore an event that rules does not stand behind', () => {
    const { fake, run } = hall()
    fake.ctx.bus.emit('door:open', { door: 'net', at: new THREE.Vector3() })
    run(4)
    expect(fake.doorCalls).toEqual([])
  })
})
