// What one cannot pay for gives a little and falls back. Only the picture of it moves, and it ends exactly where it was.
import type * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { STEP, type Spot } from '../../src/contract.ts'
import { BALK } from '../../src/stations/balk.ts'
import { createStations } from '../../src/stations/index.ts'
import { createFake } from './fake.ts'

const fake = createFake(),
  stations = createStations(fake.ctx),
  { world, scene, bus } = fake.ctx,
  run = (s: number) => fake.run(stations, s)
type Reason = 'scrip' | 'owned' | 'busy'
const refuse = (s: Spot, reason: Reason = 'scrip') => bus.emit('buy:refused', { reason, at: s.position.clone() })
const door = (id: string) => world.doors.find(d => d.id === id)!,
  tin = (perk: string) => world.perks.find(p => p.perk === perk)!,
  board = world.wallWeapons[0],
  crane = world.crates[0]
const ALL: [string, Spot][] = [
  ...world.doors.map(d => [`door:${d.id}`, d] as [string, Spot]),
  ...world.perks.map(p => [`tin:${p.id}`, p] as [string, Spot]),
  ...world.wallWeapons.map(w => [`wall:${w.id}`, w] as [string, Spot]),
]
/** Where everything is that belongs to one station: metres and radians. */
function pose(name: string) {
  const out: number[] = []
  scene
    .getObjectByName(name)!
    .traverse(o =>
      out.push(o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z, o.scale.y),
    )
  return out
}
const apart = (a: number[], b: number[]) => {
  expect(a.length).toBe(b.length)
  let most = 0
  for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i]))
  return most
}
const piece = (name: string, under: string) => {
  let found: THREE.Object3D | null = null
  scene.getObjectByName(under)!.traverse(o => {
    if (!found && o.name === name) found = o
  })
  expect(found, `${name} under ${under}`).toBeTruthy()
  return found! as THREE.Object3D
}

beforeEach(() => {
  fake.clear()
  stations.reset()
  run(1)
})

describe('somebody who cannot pay', () => {
  it.each(ALL)('moves %s, and nothing else, and all of it comes to rest where it was', (name, spot) => {
    const before = new Map(ALL.map(([n]) => [n, pose(n)]))
    let most = 0
    refuse(spot)
    for (let t = 0; t < BALK.last; t += STEP) {
      run(STEP)
      most = Math.max(most, apart(before.get(name)!, pose(name)))
      for (const [n] of ALL) if (n !== name) expect(apart(before.get(n)!, pose(n)), `${n} is not meant`).toBe(0)
    }
    expect(most, 'one sees it').toBeGreaterThan(0.012)
    expect(most, 'it only gives a little').toBeLessThan(0.7)
    run(2.5)
    expect(apart(before.get(name)!, pose(name)), 'as it was').toBe(0)
  })
  it('hears two knocks when it falls back: there it is where it was', () => {
    const bar = piece('shutter-bar', 'door:shutter'),
      hung = piece('hung', `wall:${board.id}`),
      key = piece('locker-key', `tin:${tin('sealegs').id}`),
      y = hung.position.y
    refuse(door('shutter'))
    refuse(board)
    refuse(tin('sealegs'))
    const high: number[] = [],
      up: number[] = [],
      turned: number[] = []
    for (let t = STEP; t < 0.3; t += STEP) {
      run(STEP)
      high.push(bar.position.y)
      up.push(hung.position.y - y)
      turned.push(-key.rotation.z)
    }
    for (const [what, a, least] of [
      ['shutter', high, 0.02],
      ['gun', up, 0.01],
      ['key', turned, 0.4],
    ] as const) {
      const first = Math.max(...a.slice(0, 6)),
        low = Math.min(...a.slice(5, 8)),
        second = Math.max(...a.slice(7, 12))
      expect(first, what).toBeGreaterThan(least)
      expect(low, `${what} falls back`).toBeLessThan(first * 0.25)
      expect(second, `${what} hops again, lower`).toBeGreaterThan(low)
      expect(second, what).toBeLessThan(first * 0.5)
      for (const x of a) expect(x, `${what} goes into nothing`).toBeGreaterThanOrEqual(0)
      for (const x of a.slice(12)) expect(x, `${what} is back`).toBe(0)
    }
  })
  it('never opens a door by it, however often one tries', () => {
    for (let i = 0; i < 40; i++) {
      for (const d of world.doors) refuse(d)
      run(0.05)
    }
    expect(fake.doorCalls.filter(c => c.open)).toEqual([])
    for (const d of world.doors) expect(stations.doors.openness(d.id)).toBe(0)
  })
  it('makes nothing leap by quick pressing', () => {
    const plate = piece('door-plate', 'door:net'),
      hung = piece('hung', `wall:${board.id}`)
    let a = plate.rotation.z,
      y = hung.position.y,
      swing = 0
    for (let i = 0; i < 240; i++) {
      if (i % 4 === 0) {
        refuse(door('net'))
        refuse(board)
      }
      run(STEP)
      expect(Math.abs(plate.rotation.z - a)).toBeLessThan(0.03)
      expect(Math.abs(hung.position.y - y)).toBeLessThan(0.0125)
      a = plate.rotation.z
      y = hung.position.y
      swing = Math.max(swing, Math.abs(a))
    }
    expect(swing).toBeGreaterThan(0.05)
    expect(swing, 'it does not swing itself up').toBeLessThan(0.2)
  })
  it('gets no answer from an open door, an open locker or a crane at work', () => {
    fake.open('shutter')
    fake.perk('ironbelly')
    run(6)
    const names = ['door:shutter', `tin:${tin('ironbelly').id}`],
      before = names.map(pose)
    refuse(door('shutter'), 'owned')
    refuse(tin('ironbelly'), 'owned')
    for (let i = 0; i < 30; i++) {
      run(STEP)
      names.forEach((n, k) => expect(apart(before[k], pose(n)), n).toBe(0))
    }
    fake.crate('lift', { seconds: 3 })
    run(1)
    const tag = piece('crane-price', `crane:${crane.id}`),
      z = tag.rotation.z
    refuse(crane, 'busy')
    for (let i = 0; i < 30; i++) {
      run(STEP)
      expect(tag.rotation.z).toBe(z)
    }
  })
  it('claps the tag of a gun that is signed out and full', () => {
    fake.sign(board.weapon)
    run(2)
    const leaf = piece(`tag:${board.id}`, `wall:${board.id}`),
      at = leaf.rotation.x
    expect(at).toBeCloseTo(Math.PI, 5)
    refuse(board, 'owned')
    run(0.05)
    expect(leaf.rotation.x).toBeLessThan(at - 0.08)
    run(0.3)
    expect(leaf.rotation.x).toBe(at)
  })
  it('claps the tag while it still falls without turning it round in one frame', () => {
    const leaf = piece(`tag:${board.id}`, `wall:${board.id}`),
      fall = (at: number) => {
        fake.clear()
        stations.reset()
        run(1)
        fake.sign(board.weapon)
        const out: number[] = []
        for (let i = 0; i < 60; i++) {
          if (i === at) refuse(board, 'owned')
          run(STEP)
          out.push(leaf.rotation.x)
        }
        return out
      }
    const free = fall(-1)
    let most = 0
    for (let at = 0; at < 40; at++) {
      const with_ = fall(at)
      let was = 0
      for (let i = 0; i < 60; i++) {
        const more = with_[i] - free[i]
        most = Math.max(most, Math.abs(more - was))
        was = more
      }
      expect(was).toBe(0)
    }
    // Up and down again in 0.115 s is half of the way in the fastest frame. Turned round it would be twice as much.
    expect(most).toBeGreaterThan(0.05)
    expect(most).toBeLessThan(0.12)
  })
  it('makes the crane take up its chain and lets the box with the price swing with its number', () => {
    const tag = piece('crane-price', `crane:${crane.id}`),
      numbers = piece('crane-digit', 'crane').parent!,
      hook = piece('hook', 'crane'),
      x = tag.position.x,
      y = hook.position.y
    refuse(crane)
    let most = 0,
      up = 0
    for (let i = 0; i < 30; i++) {
      run(STEP)
      up = Math.max(up, hook.position.y - y)
      most = Math.max(most, Math.abs(tag.position.x - x))
      expect(numbers.rotation.z).toBe(tag.rotation.z)
    }
    expect(up).toBeGreaterThan(0.03)
    expect(up).toBeLessThan(0.06)
    expect(most).toBeGreaterThan(0.02)
    expect(most).toBeLessThan(0.09)
    run(3)
    expect(tag.position.x).toBe(x)
    expect(numbers.rotation.z).toBe(0)
  })
  it('is forgotten in a new run', () => {
    const before = new Map(ALL.map(([n]) => [n, pose(n)]))
    for (const [, s] of ALL) refuse(s)
    run(0.05)
    for (const [n] of ALL) expect(apart(before.get(n)!, pose(n)), n).toBeGreaterThan(0)
    fake.clear()
    stations.reset()
    run(STEP)
    for (const [n] of ALL) expect(apart(before.get(n)!, pose(n)), n).toBe(0)
  })
})
