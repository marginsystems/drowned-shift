import { expect, it } from 'vitest'
import type { ZombieView } from '../../src/contract.ts'
import { HOME } from '../../src/sound/air.ts'
import { v } from './card.ts'
import { room } from './room.ts'

it('the rain steps back when one of them is near, and your boots with it', () => {
  const { ctx, desk, list, line, wake, run } = room()
  const z: ZombieView = { id: 1, position: v(0, 0, -20), yaw: 0, gait: 'walk', state: 'chase', health: 100 }
  list.push(z)
  wake()
  run(2)
  const rain = () => line('rain'),
    boot = () => {
      let more = 0
      const m = desk.mixer!,
        play = m.play.bind(m)
      m.play = (n, at, up = 0, ...a) => {
        if (n.startsWith('boot')) more = up
        return play(n, at, up, ...a)
      }
      ctx.bus.emit('player:step', { at: v(), surface: 'concrete', speed: 4.2 })
      m.play = play
      return more
    }
  const far = rain(),
    loud = boot()
  z.position.set(0, 0, -5)
  run(1)
  expect(rain()).toBeLessThan(far * 0.75)
  expect(boot()).toBeCloseTo(loud - 3)
})

it('the building falls silent for one that is close and out of sight, and only then, and a shot ends it', () => {
  const { ctx, list, line, wake, run, shot, one } = room()
  wake()
  ctx.bus.emit('tide:start', { tide: 1, total: 6 })
  run(12)
  const rain = () => line('rain'),
    under = () => line('music.under')
  const alone = [rain(), under()],
    z = one(1, 0, -4)
  run(3)
  const seen = [rain(), under()]
  z.position.z = 4
  run(3)
  const behind = [rain(), under()]

  expect(seen[0]).toBeGreaterThan(alone[0] * 0.4)
  expect(seen[1]).toBeGreaterThan(alone[1] * 0.8)
  expect(behind[0]).toBeLessThan(seen[0] * 0.4)
  expect(behind[1]).toBeLessThan(seen[1] * 0.4)
  shot()
  run(1)
  expect(rain()).toBeGreaterThan(behind[0] * 1.8)
  run(5)
  expect(rain()).toBeLessThan(seen[0] * 0.4)
  list.length = 0
  run(2)
  expect(rain()).toBeGreaterThan(alone[0] * 0.6)
})

it('the building holds its breath before a tide', () => {
  const { ctx, desk, sources, wake, run } = room()
  wake()
  run(2)
  ctx.bus.emit('tide:clear', { tide: 1, slack: 6 })
  run(1)
  expect(desk.air!.hush).toBeLessThan(0.01)
  run(4.6)
  expect(desk.air!.hush).toBeGreaterThan(0.9)
  const n = sources().length
  ctx.bus.emit('tide:start', { tide: 2, total: 14 })
  run(1)
  expect(desk.air!.hush).toBeLessThan(0.1)
  expect(sources().length).toBeGreaterThan(n)
})

it('the tension climbs as a tide runs out, and lets go when it is over', () => {
  const { ctx, line, wake, run } = room()
  const rules = ctx.rules as unknown as { left: number; tide: number }
  wake()
  run(3)
  for (const n of ['music.under', 'music.climb', 'music.quick', 'music.strain']) expect(line(n), n).toBeLessThan(0.02)
  rules.tide = 6
  rules.left = 20
  ctx.bus.emit('tide:start', { tide: 6, total: 20 })
  run(12)
  const early = line('music.climb') + line('music.quick') + line('music.strain')
  rules.left = 11
  run(12)
  const half = line('music.climb') + line('music.quick') + line('music.strain')
  rules.left = 3
  run(14)
  const late = line('music.quick') + line('music.strain')
  expect(early).toBeLessThan(0.05)
  expect(half).toBeGreaterThan(early + 0.3)
  expect(late).toBeGreaterThan(half + 0.2)
  expect(line('music.quick')).toBeGreaterThan(line('music.climb'))
  rules.left = 0
  ctx.bus.emit('tide:clear', { tide: 6, slack: 30 })
  run(4)
  for (const n of ['music.under', 'music.climb', 'music.quick', 'music.strain']) expect(line(n), n).toBeLessThan(0.02)
})

it('with one of them left all music stops but the strain', () => {
  const { ctx, line, wake, run } = room()
  const rules = ctx.rules as unknown as { left: number; tide: number }
  wake()
  rules.tide = 9
  rules.left = 20
  ctx.bus.emit('tide:start', { tide: 9, total: 20 })
  rules.left = 2
  ctx.player.health = 20
  run(14)
  expect(line('music.quick')).toBeGreaterThan(0.5)
  expect(line('music.thin')).toBeGreaterThan(0.1)
  rules.left = 1
  run(6)
  for (const n of ['music.under', 'music.near', 'music.tread', 'music.climb', 'music.quick', 'music.thin'])
    expect(line(n), n).toBeLessThan(0.02)
  expect(line('music.strain')).toBeGreaterThan(0.5)
})

it('low health has its glass in a tide, and slack water has no music at all', () => {
  const { ctx, line, wake, run } = room()
  wake()
  ctx.player.health = 8
  run(4)
  expect(line('music.thin')).toBeLessThan(0.02)
  ctx.bus.emit('tide:start', { tide: 2, total: 9 })
  run(4)
  expect(line('music.thin')).toBeGreaterThan(0.2)
})

it('knows of a tide that began before it was woken', () => {
  const { ctx, line, wake, run } = room()
  Object.assign(ctx.rules, { phase: 'rising', left: 5, tide: 3 })
  wake()
  run(4)
  expect(line('music.under')).toBeGreaterThan(0.3)
})

it('a room keeps to itself in a tide, and does not make up for it afterwards', () => {
  const { ctx, desk, wake, run } = room()
  const own = HOME.floor.map(h => h[0]),
    all: string[] = []
  wake()
  const m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (n, ...a) => {
    if (own.includes(n)) all.push(n)
    return play(n, ...a)
  }
  run(1)
  ctx.bus.emit('tide:start', { tide: 2, total: 9 })
  run(1)
  all.length = 0
  run(90)
  expect(all).toEqual([])
  ctx.bus.emit('tide:clear', { tide: 2, slack: 30 })
  run(1)
  expect(all.length).toBeLessThan(own.length)
  run(60)
  expect(new Set(all).size).toBe(own.length)
})

it('what a room was about to say while it held its breath does not come all at once afterwards', () => {
  const { desk, wake, run } = room()
  const all: string[] = []
  wake()
  const m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (n, ...a) => {
    if (/^(hooks|flap|drip|buoy|groan|thunder|swash)$/.test(n)) all.push(n)
    return play(n, ...a)
  }
  run(1)
  desk.air!.hush = desk.air!.hushTo = 1
  run(1)
  all.length = 0
  run(120)
  expect(all).toEqual([])
  desk.air!.hush = desk.air!.hushTo = 0
  run(0.5)
  expect(new Set(all).size).toBeLessThan(4)
})

it('every room has sounds of its own, and none of another', () => {
  const { ctx, desk, wake, run } = room()
  const ids = Object.keys(HOME) as (keyof typeof HOME)[],
    names = ids.flatMap(id => HOME[id].map(h => h[0]))
  expect(new Set(names).size).toBe(names.length)
  const zones = { floor: 'floor', cold: 'cold', boiler: 'boiler', slip: 'slip' }
  wake()
  const m = desk.mixer!,
    play = m.play.bind(m)
  let heard = new Set<string>()
  m.play = (n, ...a) => {
    heard.add(n)
    return play(n, ...a)
  }
  for (const id of ids) {
    ;(ctx.world as unknown as { zoneAt: () => string }).zoneAt = () => zones[id]
    run(1.5)
    heard = new Set()
    run(120)
    const own = HOME[id].map(h => h[0])
    expect(
      own.filter(n => !heard.has(n)),
      id,
    ).toEqual([])
    expect(
      ids.flatMap(o => HOME[o].map(h => h[0])).filter(n => heard.has(n) && !own.includes(n)),
      id,
    ).toEqual([])
  }
})
