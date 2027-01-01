// The crane by ear against the crane by eye: every moment one sees has its sound, at its time, and none of them tells too early.
import * as THREE from 'three'
import { beforeEach, expect, it } from 'vitest'
import type { Ctx, WeaponId } from '../../src/contract.ts'
import { Crane, OPENING, opening, WAY, type Worth } from '../../src/sound/crane.ts'
import { CUES } from '../../src/sound/cues.ts'
import type { Place, Strip } from '../../src/sound/mixer.ts'
import { CRANE } from '../../src/stations/crane.ts'
import { grade, parade, TEASE } from '../../src/stations/salvage.ts'

interface Heard {
  t: number
  name: string
  at: THREE.Vector3
  over: number
  strip: Strip
}
const a = new THREE.Vector3(4, 0, -6),
  b = new THREE.Vector3(-20, 0, 9),
  spots = [
    { id: 'a', zone: 'z', position: a, yaw: 0.7 },
    { id: 'b', zone: 'z', position: b, yaw: -1.2 },
  ],
  param = () => ({ value: 0 })
let ctx: Ctx,
  crane: Crane,
  heard: Heard[],
  now = 0,
  wall = 9
beforeEach(() => {
  heard = []
  now = 0
  wall = 9
  ctx = {
    world: {
      crates: spots,
      wallWeapons: [{ weapon: 'dear' }, { weapon: 'cheap' }],
      ray: (_: unknown, __: unknown, max: number) => (wall < max ? { distance: wall } : null),
    },
    weapons: { stats: { dear: { cost: 1500 }, cheap: { cost: 500 }, rare: { cost: 0 } } },
  } as unknown as Ctx
  crane = new Crane(
    ctx,
    (name, at: Place) => {
      const strip = { name, pan: { positionX: param(), positionY: param(), positionZ: param() } } as unknown as Strip
      heard.push({ t: now, name, at: new THREE.Vector3(at.x, at.y, at.z), over: Infinity, strip })
      return strip
    },
    s => {
      const h = heard.find(x => x.strip === s)
      if (h) h.over = Math.min(h.over, now)
    },
  )
})
const run = (sec: number) => {
    for (let i = 0; i < Math.round(sec * 60); i++) {
      now += 1 / 60
      crane.step(1 / 60)
    }
  },
  names = () => heard.map(h => h.name)
const roll = (weapon: string | undefined, seconds = 3.2) => {
  crane.pay(900)
  crane.event({ stage: 'roll', at: a, seconds, ...(weapon ? { weapon: weapon as WeaponId } : {}) })
  now = 0
  heard.forEach(h => {
    h.t = 0
  })
  run(seconds + 1)
}

it('goes by the same shares as the picture', () => {
  for (const k of ['over', 'first', 'last', 'many', 'slower'] as const) expect(OPENING[k]).toBe(TEASE[k])
  expect(OPENING.knocks).toEqual(TEASE.knocks)
  expect([WAY.rail, WAY.wait, WAY.cradle, WAY.haul, WAY.leave, WAY.enter]).toEqual([
    CRANE.rail,
    CRANE.hatch.x,
    CRANE.cradle.x,
    CRANE.haul,
    CRANE.leave,
    CRANE.enter,
  ])
  // Each find ticks as it comes up.
  const ticks = opening('good')
    .filter(b => b.name === 'crane.find')
    .map(b => b.at)
  expect(ticks).toHaveLength(TEASE.many)
  ticks.forEach((at, i) => {
    expect(parade(at + 1e-6).i).toBe(i)
    expect(parade(at - 1e-6).i).toBe(i - 1)
  })
})
it('calls a find great, good or poor just as the picture does', () => {
  for (const id of ['dear', 'cheap', 'rare'] as unknown as WeaponId[])
    for (const paid of [10, 900, 2000]) {
      crane.pay(paid)
      expect(crane.worth(id)).toBe(grade(ctx, id, paid))
    }
  expect(crane.worth()).toBe('drowned')
})
it('every beat comes at its time, however long the opening is', () => {
  for (const seconds of [1.5, 3.2, 7]) {
    heard = []
    roll('rare', seconds)
    expect(names()).toEqual(opening('great').map(b => b.name))
    opening('great').forEach((b, i) => {
      expect(heard[i].t - b.at * seconds).toBeGreaterThan(-1e-4)
      expect(heard[i].t - b.at * seconds).toBeLessThan(1 / 50)
    })
  }
})
it('nothing tells what is in it before the lid has gone over', () => {
  const all = (['great', 'good', 'poor', 'drowned'] as Worth[]).map(opening),
    early = all.map(l => l.filter(b => b.at <= OPENING.over))
  for (const l of early) expect(l).toEqual(early[0])
  expect(early[0].map(b => b.name)).toEqual(['crane.jack', 'crane.knock', 'crane.knock', 'crane.knock', 'crane.lid'])
  expect(new Set(all.map(l => l[l.length - 1].name)).size).toBe(4)
  for (const l of all) for (const b of l) expect(CUES[b.name], b.name).toBeDefined()
  // Each knock is louder than the one before, and the finds get slower.
  const knocks = early[0].filter(b => b.name === 'crane.knock').map(b => b.more)
  expect(knocks[1]).toBeGreaterThan(knocks[0])
  expect(knocks[2]).toBeGreaterThan(knocks[1])
})
it('somebody drowned: no finds, a breath, and then he is carried off along the rail to the new place', () => {
  wall = 4
  roll(undefined)
  expect(names()).toEqual(['crane.jack', 'crane.knock', 'crane.knock', 'crane.knock', 'crane.lid', 'crane.sits'])
  crane.event({ stage: 'sunk', at: a, seconds: 1.6 })
  run(1.6)
  heard = []
  now = 0
  crane.event({ stage: 'move', at: b, seconds: 4 })
  expect(names()).toEqual(['crane.hoist'])
  expect(heard[0].at.distanceTo(a)).toBeLessThan(4)
  run(1.3)
  const away = heard[1]
  expect(away.name).toBe('crane.rail')
  expect(heard[0].over).toBeCloseTo(1.2, 1)
  const place = () => {
    const p = heard[heard.length - 1].strip.pan!
    return new THREE.Vector3(p.positionX.value, p.positionY.value, p.positionZ.value)
  }
  const near = place().distanceTo(a)
  run(2)
  expect(place().distanceTo(a)).toBeGreaterThan(near + 2)
  run(0.3)
  const comes = heard[2]
  expect(comes.name).toBe('crane.rail')
  expect(away.over).toBeCloseTo(3.4, 1)
  const far = place().distanceTo(b)
  expect(far).toBeLessThan(8)
  run(1)
  expect(place().distanceTo(b)).toBeLessThan(far - 0.5)
  run(1)
  expect(comes.over).toBeCloseTo(4.8, 1)
  expect(heard).toHaveLength(3)
})
it('after a reset nothing more is heard, whatever it was in the middle of', () => {
  for (const [stage, t] of [
    ['lift', 0.5],
    ['roll', 0.5],
    ['roll', 2],
    ['move', 0.5],
    ['move', 2],
  ] as const) {
    heard = []
    crane.event({ stage, at: a, seconds: 4 })
    run(t)
    crane.reset()
    for (const h of heard) if (/hoist|rail/.test(h.name)) expect(h.over).toBeLessThanOrEqual(now)
    const n = heard.length
    run(6)
    expect(heard).toHaveLength(n)
  }
})
