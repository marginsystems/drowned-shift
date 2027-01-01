// A lamp burns where one can pay, and only glows where one cannot. Looked for in what the graphics card gets: the light of every piece of the batch.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { STEP, type PerkId } from '../../src/contract.ts'
import { payLamp } from '../../src/stations/lamps.ts'
import { createStations } from '../../src/stations/index.ts'
import { createFake } from './fake.ts'

const fake = createFake(),
  stations = createStations(fake.ctx),
  { world, weapons, scene } = fake.ctx,
  { rules } = fake,
  color = new THREE.Color()
const PRICE: Record<PerkId, number> = { ironbelly: 2500, quickhands: 2000, sealegs: 3000, secondwind: 1500 },
  SETTLED = 1
/** What rules would say: which crane is up, whether it is at work, and what a full gun costs to overhaul. */
let crane = 0,
  atWork = false,
  full = false
function asks(id: string) {
  const d = world.doors.find(d => d.id === id),
    w = world.wallWeapons.find(w => w.id === id),
    p = world.perks.find(p => p.id === id)
  if (d) return rules.openDoors.has(id) ? -1 : d.cost
  if (w) return !weapons.has(w.weapon) ? weapons.stats[w.weapon].cost : full ? -1 : weapons.stats[w.weapon].ammoCost
  if (p) return rules.perks.has(p.perk) ? -1 : PRICE[p.perk]
  return world.crates[crane].id === id && !atWork ? 900 : -1
}
const can = (id: string) => {
  const cost = asks(id)
  return cost >= 0 && rules.scrip >= cost
}
/** How much light the pieces with this name get that hang under that one, in the batch itself. */
function light(name: string, under: string) {
  const root = scene.getObjectByName(under)!,
    out: number[] = []
  expect(root, under).toBeTruthy()
  for (const p of stations.look.solid.placed) {
    let o: THREE.Object3D | null = p.o
    if (o.name !== name) continue
    while (o && o !== root) o = o.parent
    if (o) {
      p.mesh!.getColorAt(p.id, color)
      out.push(color.g)
    }
  }
  expect(out.length, `${name} under ${under}`).toBeGreaterThan(0)
  return out
}
const number = () =>
  stations.look.solid.placed
    .filter(p => p.o.name === 'crane-digit' && p.o.visible)
    .sort((a, b) => a.o.position.x - b.o.position.x)
    .map(p => p.form)
    .join('')
/** Every lamp is as rules says. */
function agree(at: string) {
  for (const w of world.wallWeapons)
    for (const n of ['wall-lamp', `tag:${w.id}`, `wall:${w.id}`])
      for (const l of light(n, `wall:${w.id}`)) {
        if (can(w.id)) expect(l, `${at}: ${n}`).toBe(1)
        else expect(l, `${at}: ${n}`).toBeLessThan(0.05)
      }
  for (const d of world.doors) {
    const [front, back] = light('door-plate', `door:${d.id}`)
    expect(front).toBe(back)
    if (rules.openDoors.has(d.id)) expect(front, `${at}: ${d.id} lies`).toBe(0)
    else if (can(d.id)) expect(front, `${at}: ${d.id}`).toBe(1)
    else expect(front, `${at}: ${d.id}`).toBeLessThan(0.05)
  }
  for (const p of world.perks) {
    const [l] = light('locker-light', `tin:${p.id}`)
    if (rules.perks.has(p.perk)) expect(l, `${at}: ${p.id} is open`).toBeCloseTo(1)
    else if (can(p.id)) expect(l, `${at}: ${p.id}`).toBeGreaterThan(1)
    else expect(l, `${at}: ${p.id}`).toBeLessThan(0.05)
  }
  world.crates.forEach((c, i) => {
    const [l] = light('crane-price', `crane:${c.id}`)
    if (i !== crane) expect(l, `${at}: ${c.id} has no crane`).toBe(0)
    else if (can(c.id)) expect(l, `${at}: ${c.id}`).toBe(1)
    else {
      expect(l, `${at}: ${c.id}`).toBeGreaterThan(0)
      expect(l, `${at}: ${c.id}`).toBeLessThan(0.05)
    }
  })
}
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}

beforeEach(() => {
  fake.clear()
  crane = 0
  atWork = full = false
  rules.scrip = 500
  rules.asks = asks
  stations.reset()
  fake.run(stations, STEP)
})

describe('a lamp at what is for sale', () => {
  it('burns when one can pay and only glows when not, from the first moment of a run on', () => {
    rules.scrip = 0
    stations.reset()
    fake.run(stations, STEP)
    agree('with nothing')
    rules.scrip = 850
    fake.run(stations, SETTLED)
    agree('with 850')
    rules.scrip = 1e5
    fake.run(stations, SETTLED)
    agree('with a fortune')
    rules.scrip = 0
    stations.reset()
    fake.run(stations, STEP)
    agree('in a new run')
  })
  it('says what rules says after any order of purchases, scrip, pulls and new runs', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const roll = dice(seed)
      for (let i = 0; i < 40; i++) {
        const what = roll(),
          pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]
        if (what < 0.35) rules.scrip = Math.floor(roll() * 3500)
        else if (what < 0.5) fake.sign(pick(world.wallWeapons).weapon)
        else if (what < 0.56) full = !full
        else if (what < 0.66) {
          const d = pick(world.doors).id
          if (!rules.openDoors.has(d)) fake.open(d)
        } else if (what < 0.8) {
          const p = pick(world.perks).perk
          fake.perk(p, !rules.perks.has(p))
        } else if (what < 0.97) {
          // A pull, and now and then the crane is somewhere else after it.
          if (!atWork) {
            atWork = true
            fake.crate('lift', { seconds: 0.4, at: world.crates[crane].position })
          } else if (roll() < 0.5) {
            atWork = false
            fake.crate('sunk', { at: world.crates[crane].position })
            fake.run(stations, 3)
          } else {
            fake.crate('move', { seconds: 0.6, at: world.crates[1 - crane].position })
            crane = 1 - crane
            fake.run(stations, 6)
            atWork = false
          }
        } else {
          fake.clear()
          rules.asks = asks
          crane = 0
          atWork = full = false
          stations.reset()
        }
        fake.run(stations, roll() * 0.4, 3)
      }
      fake.run(stations, 2, 6)
      agree(`seed ${seed}`)
    }
  })
  it('is where it should be within a second, whatever it did just before', () => {
    for (const to of [0, 1e4])
      for (const since of [0, 0.02, 0.1, 0.2, 0.3, 0.5, 0.9]) {
        const lamp = payLamp(fake.ctx, 'wall-pump'),
          wait = (s: number) => {
            for (let t = 0; t < s - 1e-9; t += STEP) lamp.step(STEP)
          }
        rules.scrip = to
        lamp.reset()
        wait(1)
        rules.scrip = 1e4 - to
        wait(since)
        rules.scrip = to
        wait(1)
        expect(lamp.level, `${since} s after the other way`).toBe(to ? 1 : 0)
      }
  })
  it('cannot flash, however the scrip goes up and down', () => {
    // The worst there is: it changes the moment the lamp has got somewhere.
    for (const top of [0.3, 0.5, 0.8, 1])
      for (const low of [0, 0.1, 0.25]) {
        const lamp = payLamp(fake.ctx, 'wall-pump')
        rules.scrip = 0
        lamp.reset()
        lamp.step(STEP)
        rules.scrip = 1e4
        let ups = 0,
          up = true
        const seen = { min: 1, max: 0 }
        for (let i = 0; i < 60 * 20; i++) {
          lamp.step(STEP)
          const l = lamp.light(1).g
          seen.min = Math.min(seen.min, l)
          seen.max = Math.max(seen.max, l)
          if (up && l >= top - 1e-6) {
            up = false
            rules.scrip = 0
          } else if (!up && l <= Math.max(low, 0.0151)) {
            up = true
            ups++
            rules.scrip = 1e4
          }
        }
        // Three a second would be 60 in this time.
        expect(ups, `${low} to ${top}`).toBeLessThanOrEqual(60)
        expect(ups).toBeGreaterThan(5)
      }
  })
  it('burns without a word about prices, as while rules is a stub', () => {
    rules.asks = undefined
    rules.scrip = 0
    stations.reset()
    fake.run(stations, STEP)
    expect(light('wall-lamp', 'wall:wall-pump')).toEqual([1])
  })
})

describe('the box of light on a door', () => {
  it('burns while it falls, and the blow puts it out', () => {
    rules.scrip = 5000
    fake.run(stations, SETTLED)
    const box = () => light('door-plate', 'door:shutter')[0],
      plate = scene.getObjectByName('door:shutter')!.getObjectByName('door-plate')!,
      high = plate.position.y
    fake.open('shutter')
    let last = 1
    for (let i = 0; i < 60; i++) {
      fake.run(stations, STEP)
      const l = box()
      if (plate.position.y > 0.05) expect(l, `at ${plate.position.y}`).toBe(1)
      expect(l).toBeLessThanOrEqual(last)
      last = l
    }
    expect(plate.position.y).toBeLessThan(high / 10)
    expect(last).toBe(0)
  })
})

describe('the price of a pull', () => {
  it('hangs where the crane is, is what rules asks, and stays while the crane is at work', () => {
    const box = (i: number) =>
      new THREE.Box3()
        .setFromPoints([
          scene
            .getObjectByName(`crane:${world.crates[i].id}`)!
            .getObjectByName('crane-price')!
            .getWorldPosition(new THREE.Vector3()),
        ])
        .expandByScalar(0.5)
    const inside = (i: number) =>
      stations.look.solid.placed
        .filter(p => p.o.name === 'crane-digit' && p.o.visible)
        .every(p => box(i).containsPoint(p.o.getWorldPosition(new THREE.Vector3())))
    expect(number()).toBe('900')
    expect(inside(0)).toBe(true)
    expect(inside(1)).toBe(false)
    atWork = true
    fake.crate('lift', { seconds: 0.4 })
    fake.run(stations, 1)
    expect(number()).toBe('900')
    fake.crate('move', { seconds: 1, at: world.crates[1].position })
    fake.run(stations, 0.3)
    expect(number()).toBe('')
    crane = 1
    fake.run(stations, 6)
    atWork = false
    fake.run(stations, STEP)
    expect(number()).toBe('900')
    expect(inside(1)).toBe(true)
    // Another price is another number, with as many digits as it has, and each in the middle of the box as a whole.
    for (const [cost, says] of [
      [1250, '1250'],
      [75, '75'],
      [0, '0'],
      [123456, '9999'],
    ] as const) {
      rules.asks = id => (id === world.crates[1].id ? cost : asks(id))
      fake.run(stations, STEP)
      expect(number()).toBe(says)
      const x = stations.look.solid.placed
        .filter(p => p.o.name === 'crane-digit' && p.o.visible)
        .map(p => p.o.position.x)
      expect(x.reduce((a, b) => a + b, 0)).toBeCloseTo(0)
    }
  })
  it('hangs over everybody and beside the crate, wherever the crate goes', () => {
    const at = scene.getObjectByName('crane:crate-1')!.getObjectByName('crane-price')!
    expect(at.position.y).toBeGreaterThan(1.9)
    expect(at.position.x - 0.36).toBeGreaterThan(0.78 + 0.53)
  })
})
