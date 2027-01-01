import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx } from '../../src/contract.ts'
import { ageOf, createAge } from '../../src/world/age.ts'
import { createCollider } from '../../src/world/collide.ts'
import { createLamps } from '../../src/world/lamps.ts'
import { CRATES, DOORS, PERKS, SLIP, START, WALL_WEAPONS, WINDOWS, ZONES, zoneOf } from '../../src/world/layout.ts'
import { LEAKS, createLeaks } from '../../src/world/leaks.ts'
import { drips } from '../../src/world/life.ts'
import { createNav } from '../../src/world/nav.ts'
import { grain, type Shared } from '../../src/world/shade.ts'

function night() {
  const heard: ((e: { tide: number }) => void)[] = [],
    bus = {
      on: (n: string, f: never) => {
        if (n === 'tide:start') heard.push(f)
      },
    } as unknown as Ctx['bus'],
    age = createAge({ bus })
  return {
    bus,
    age,
    tide(n: number, seconds = 20) {
      for (const f of heard) f({ tide: n })
      const seen: number[] = []
      for (let i = 0; i < seconds / STEP; i++) {
        age.step(STEP)
        seen.push(age.now)
      }
      return seen
    },
  }
}

describe('how long the night has been', () => {
  it('is nothing at the first tide and all of it from the tenth on, in even steps', () => {
    const n = night()
    expect(n.age.now).toBe(0)
    for (let t = 1; t <= 12; t++) {
      n.tide(t)
      expect(n.age.now, `tide ${t}`).toBeCloseTo(Math.min(1, (t - 1) / 9), 9)
    }
  })
  it('takes ten seconds for a tide, never goes back in a run and is the same each time', () => {
    const play = () => {
        const n = night()
        return [1, 2, 3, 5, 4, 10, 11].flatMap(t => n.tide(t, 12))
      },
      a = play()
    for (let i = 1; i < a.length; i++) {
      expect(a[i]).toBeGreaterThanOrEqual(a[i - 1]!)
      expect(a[i]! - a[i - 1]!).toBeLessThan(0.01)
    }
    expect(play()).toEqual(a)
    const n = night()
    n.tide(2, 9.5)
    expect(n.age.now).toBeLessThan(ageOf(2))
    n.tide(2, 1)
    expect(n.age.now).toBeCloseTo(ageOf(2), 9)
  })
  it('starts from nothing in the next run', () => {
    const n = night()
    n.tide(10)
    n.age.reset()
    expect(n.age.now).toBe(0)
    n.tide(1)
    expect(n.age.now).toBe(0)
    n.tide(2)
    expect(n.age.now).toBeCloseTo(ageOf(2), 9)
  })
  it('leaves the lamps as they were baked at the first tide, and weak and red at the tenth, but not the fires', () => {
    const lamp = (age: number) => {
      const power = ZONES.map(() => new THREE.Vector3()),
        camera = new THREE.PerspectiveCamera()
      camera.position.set(-11, 1.6, -1.2)
      camera.updateMatrixWorld()
      const l = createLamps(
        { now: 0, quality: 'high', settings: {}, camera, bus: { on: () => () => {}, emit() {} } } as unknown as Ctx,
        power,
        {},
        { now: age },
      )
      l.step(STEP, 0)
      for (let i = 0; i < 200; i++) l.frame(1 / 60, 'packing')
      const live = l.group.children.filter(
        o => (o as THREE.SpotLight).isSpotLight && (o as THREE.SpotLight).intensity > 0,
      ) as THREE.SpotLight[]
      expect(live.length).toBeGreaterThan(0)
      return { power, live: live.map(o => ({ much: o.intensity, c: o.color.clone() })) }
    }
    const young = lamp(0),
      old = lamp(1)
    for (const p of young.power) {
      expect(p.x).toBeGreaterThan(0.9)
      expect(p.x).toBeLessThan(1.1)
      expect(p.y).toBe(p.x)
      expect(p.z).toBe(p.x)
    } // the fires are never quite still
    ZONES.forEach((z, i) => {
      const p = old.power[i]!.clone().divide(young.power[i]!)
      if (z.id === 'boiler') {
        expect(p.toArray()).toEqual([1, 1, 1])
        return
      }
      const light = 0.2126 * p.x + 0.7152 * p.y + 0.0722 * p.z
      expect(light, z.id).toBeGreaterThan(0.5)
      expect(light, z.id).toBeLessThan(0.75)
      expect(p.x).toBeGreaterThan(p.y)
      expect(p.y).toBeGreaterThan(p.z)
    })
    old.live.forEach((o, i) => {
      const w = young.live[i]!
      expect(o.much).toBeLessThan(w.much * 0.9)
      expect(o.much).toBeGreaterThan(w.much * 0.7)
      expect(o.c.b / w.c.b).toBeLessThan((0.6 * o.c.r) / w.c.r)
    }) // the lamps that move go with those of the bake
  })
})

describe('the clouds', () => {
  it('take a good quarter of the light of the sky in the course of the night, and lightning comes on top', () => {
    const sky = (now: number) => {
      const ctx = {
          now: 0,
          quality: 'high',
          settings: {},
          camera: new THREE.PerspectiveCamera(),
          bus: { on: () => () => {}, emit() {} },
        },
        l = createLamps(
          ctx as unknown as Ctx,
          ZONES.map(() => new THREE.Vector3()),
          {},
          { now },
        )
      let calm = NaN,
        most = 0
      for (; ctx.now < 300; ctx.now += STEP) {
        l.step(STEP, 0.5)
        if (!l.flash) calm = l.sky
        most = Math.max(most, l.sky)
        expect(l.sky).toBeLessThanOrEqual(l.flash)
      }
      return { calm: 1 + 5 * calm, most }
    }
    const young = sky(0),
      old = sky(1)
    expect(young.calm).toBe(1)
    expect(old.calm).toBeGreaterThan(0.7)
    expect(old.calm).toBeLessThan(0.8)
    expect(old.most).toBeGreaterThan(0.2)
  })
})

describe('the holes in the roof', () => {
  it('open from the third tide on, one after the other, each over a hollow of the floor and under open roof', () => {
    expect(LEAKS.length).toBeLessThanOrEqual(6)
    expect(Math.min(...LEAKS.map(l => l.tide))).toBe(3)
    expect(Math.max(...LEAKS.map(l => l.tide))).toBeLessThanOrEqual(10)
    const c = createCollider(),
      from = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      wet = drips(grain().image as { data: Uint8Array; width: number })
    for (const l of LEAKS) {
      const where = `${l.zone} ${l.x},${l.z}`
      expect(zoneOf(l.x, l.z), where).toBe(l.zone)
      expect(c.ray(from.set(l.x, 0.05, l.z), up, l.top - 0.1), where).toBeNull()
      expect(c.ray(from, up, 9)!.distance, where).toBeLessThan(l.top + 0.3)
      expect(l.x > SLIP.x0 && l.x < SLIP.x1 && l.z < SLIP.top, where).toBe(false)
      expect(
        wet.some(d => d.cell && Math.hypot(d.x - l.x, d.z - l.z) < 0.02),
        where,
      ).toBe(true)
    }
  })
  it('are beside the ways of the drowned and clear of what one buys', () => {
    const c = createCollider()
    for (const d of DOORS) c.setDoor(d.id, true)
    const nav = createNav(c),
      v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]),
      line = new THREE.Line3(),
      p = new THREE.Vector3(),
      q = new THREE.Vector3(),
      things = [START, ...PERKS, ...CRATES, ...WALL_WEAPONS]
    for (const l of LEAKS)
      for (const t of things)
        expect(Math.hypot(t.at[0] - l.x, t.at[2] - l.z), `${t.id} and ${l.x},${l.z}`).toBeGreaterThan(1.5)
    for (const w of WINDOWS)
      for (const t of things) {
        const way = [v(w.inside), ...nav.path(v(w.inside), v(t.at))]
        for (let i = 1; i < way.length; i++)
          if (way[i]!.y < 2 && way[i - 1]!.y < 2 && way[i]!.distanceTo(way[i - 1]!) > 1e-3)
            for (const l of LEAKS) {
              line.set(way[i - 1]!, way[i]!).closestPointToPoint(p.set(l.x, 0, l.z), true, q)
              expect(Math.hypot(q.x - l.x, q.z - l.z), `${w.id} to ${t.id} by ${l.x},${l.z}`).toBeGreaterThan(0.35)
            }
      }
  })
  it('are one mesh, which is not drawn before the third tide or where no room with one is in the picture', () => {
    const wAge = { value: 0 },
      l = createLeaks({ wAge } as unknown as Shared, { value: 0 }),
      seen = (...z: string[]) => {
        l.show(q => z.includes(q))
        return l.mesh.visible
      }
    for (const t of [1, 2]) {
      wAge.value = ageOf(t)
      expect(seen('packing', 'slipway', 'boiler', 'cold'), `tide ${t}`).toBe(false)
    }
    wAge.value = ageOf(3)
    expect(seen('packing')).toBe(true)
    expect(seen('boiler', 'slipway')).toBe(false)
    wAge.value = 1
    expect(seen('boiler')).toBe(true)
    expect(seen('cold')).toBe(false)
    expect((l.mesh.geometry as THREE.InstancedBufferGeometry).getAttribute('leak').count).toBe(LEAKS.length)
  })
})
