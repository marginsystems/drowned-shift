import { expect, it } from 'vitest'
import type { Ctx, ZombieView } from '../../src/contract.ts'
import { BODIES, Crowd } from '../../src/sound/crowd.ts'
import { KINDS } from '../../src/sound/make/dead/growls.ts'
import { type Note, v } from './card.ts'
import { room } from './room.ts'

it('the nearest of the drowned get a throat, and lose it when they are gone', () => {
  const { desk, list, wake, run } = room()
  for (let i = 0; i < 24; i++)
    list.push({ id: i + 1, position: v(1 + i, 0, 0), yaw: 0, gait: 'walk', state: 'chase', health: 100 })
  wake()
  run(1)
  const ids = () =>
    desk
      .crowd!.bodies.map(b => b.id)
      .filter(id => id > 0)
      .sort((a, b) => a - b)
  expect(ids()).toEqual(Array.from({ length: BODIES }, (_, i) => i + 1))
  list[23].position.set(0.5, 0, 0)
  run(1)
  expect(ids()).toContain(24)
  list.length = 0
  run(1)
  expect(ids()).toEqual([])
})

it('a voice behind you is louder than the same one in front', () => {
  const { desk, list, wake, run } = room()
  const z: ZombieView = { id: 1, position: v(0, 0, -2), yaw: 0, gait: 'walk', state: 'chase', health: 100 }
  list.push(z)
  wake()
  run(1)
  const b = desk.crowd!.find(1)!,
    front = b.gain.gain.value
  z.position.set(0, 0, 2)
  run(1)
  expect(desk.crowd!.find(1)!.gain.gain.value / front).toBeGreaterThan(1.3)
})

it('24 of them have 24 throats', () => {
  const of = (id: number) => [
    Math.log2(Crowd.pitch(id)) * 12,
    Math.log2(3.6) * Crowd.own(id, 1) * 4,
    Math.floor(Crowd.own(id, 3) * KINDS.length) * 3,
  ]
  let least = 99
  for (let from = 1; from < 400; from += 24)
    for (let i = from; i < from + 24; i++)
      for (let k = from; k < i; k++) least = Math.min(least, Math.hypot(...of(i).map((v, n) => v - of(k)[n])))
  expect(least).toBeGreaterThan(0.1)
  expect(new Set(Array.from({ length: 24 }, (_, i) => of(i + 1)[2])).size).toBe(KINDS.length)
})

it('a wall takes the edge off', () => {
  const { ctx, desk, list, wake, run } = room()
  list.push({ id: 1, position: v(0, 0, -5), yaw: 0, gait: 'walk', state: 'chase', health: 100 })
  wake()
  run(1)
  const open = desk.crowd!.find(1)!.low.frequency.value
  ctx.world.ray = () => ({ point: v(), normal: v(), distance: 2, surface: 'brick' })
  run(1)
  expect(desk.crowd!.find(1)!.low.frequency.value).toBeLessThan(open / 8)
})

it('a scream is rare: the next ones within five seconds are only a chase', () => {
  const { ctx, desk, wake, run } = room()
  const moods: string[] = []
  wake()
  run(1)
  const c = desk.crowd!,
    say = c.say.bind(c)
  c.say = (id, mood, at) => {
    moods.push(mood)
    return say(id, mood, at)
  }
  const scream = (id: number) => ctx.bus.emit('zombie:growl', { id, at: v(3, 1, 0), mood: 'scream' })
  scream(1)
  scream(2)
  expect(moods.slice(0, 2)).toEqual(['scream', 'chase'])
  run(5.1)
  moods.length = 0
  scream(3)
  expect(moods[0]).toBe('scream')
})

it('a crawler is heard with every pull of its arms, though nobody says when', () => {
  const { ctx, desk, list, wake, run } = room()
  const z: ZombieView = { id: 1, position: v(0, 0, -6), yaw: 0, gait: 'walk', state: 'chase', health: 100 }
  list.push(z)
  wake()
  run(1)
  const c = desk.crowd!,
    steps: string[] = [],
    ids: number[] = [],
    step = c.step.bind(c)
  c.step = (id, gait, at, wet, told) => {
    steps.push(gait)
    ids.push(id)
    return step(id, gait, at, wet, told)
  }
  const go = (sec: number, speed: number) => {
    for (let i = 0; i < sec * 60; i++) {
      z.position.z += speed / 60
      run(1 / 60)
    }
  }
  go(1, 1)
  expect(steps).toEqual([])
  z.gait = 'crawl'
  go(0.1, 0)
  steps.length = 0
  go(2, 0.9)
  expect(steps.length).toBeGreaterThanOrEqual(3)
  expect(steps.length).toBeLessThanOrEqual(5)
  steps.length = 0
  go(2, 0)
  expect(steps).toEqual([])

  const w: ZombieView = { ...z, id: 2, position: v(3, 0, -6) }
  list.push(w)
  run(1)
  ids.length = 0
  for (let i = 0; i < 6; i++) {
    ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'crawl' })
    w.position.z += 0.3
    go(0.5, 0.9)
  }
  expect(ids.filter(id => id === 1)).toHaveLength(6)
  expect(ids.filter(id => id === 2).length).toBeGreaterThanOrEqual(3)
  ids.length = 0
  go(4, 0.5)
  expect(ids.filter(id => id === 1).length).toBeGreaterThanOrEqual(3)
})

it('a crawler behind eight nearer ones is heard as well', () => {
  const { desk, card, list, spots, wake, run } = room()
  for (let i = 0; i < 9; i++)
    list.push({
      id: i + 1,
      position: v(i - 4, 0, i === 8 ? -9 : -3),
      yaw: 0,
      gait: i === 8 ? 'crawl' : 'walk',
      state: 'chase',
      health: 100,
    })
  wake()
  run(1)
  expect(desk.crowd!.find(9)).toBeNull()
  const pulls = () => spots().filter(s => s.name === 'step.crawl' && s.until > card.currentTime).length
  expect(pulls()).toBe(0)
  for (let i = 0; i < 40; i++) {
    list[8].position.z += 0.9 / 60
    run(1 / 60)
  }
  expect(pulls()).toBeGreaterThan(0)
})

it('one behind you has a throat of its own, though eight before your eyes are a little nearer', () => {
  const { desk, wake, run, one } = room()
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * 0.8, -5)
  one(9, 0, 7.5)
  one(10, 0, 20)
  wake()
  run(1)
  expect(desk.crowd!.find(9)).not.toBeNull()
  expect(desk.crowd!.find(10)).toBeNull()
  expect(desk.crowd!.bodies.filter(b => b.id > 0)).toHaveLength(BODIES)
})

it('of nine behind you the closest is not the one left out', () => {
  const { ctx, desk, wake, run, one } = room()
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * 0.3, 2.4)
  one(9, 0, 0.6)
  ctx.camera.position.y = 1.65
  ctx.camera.updateMatrixWorld()
  wake()
  run(1)
  expect(desk.mixer!.at.y).toBeCloseTo(1.65)
  expect(desk.crowd!.find(9)).not.toBeNull()
})

it('from behind it is darker at the top and fuller at 1 kHz, and over the last metres wetter and drier at once', () => {
  const { desk, wake, run, one } = room()
  const z = one(1, 0, -3)
  wake()
  run(1)
  const b = desk.crowd!.find(1)!,
    now = () => [b.low.frequency.value, b.back.gain.value, b.air.gain.value, b.send.gain.value] as const,
    front = now()
  z.position.z = 3
  run(1)
  const behind = now()
  expect(behind[0]).toBeLessThan(front[0] / 2)
  expect(front[1]).toBe(0)
  expect(behind[1]).toBeGreaterThan(3)
  z.position.z = 1.2
  run(1)
  const close = now()
  expect(close[2]).toBeGreaterThan(behind[2] * 1.3)
  expect(close[3]).toBeLessThan(behind[3])
})

it('one that runs pants in the beat of its feet, faster in a sprint, and one that walks does not', () => {
  const { ctx, desk, card, wake, run, one } = room()
  const z = one(1, 0, -6, 'run')
  wake()
  run(1)
  const b = desk.crowd!.find(1)!
  let breaths = 0
  for (const g of b.puffs) {
    const set = g.gain.setValueAtTime.bind(g.gain)
    g.gain.setValueAtTime = (v, t) => {
      breaths++
      return set(v, t)
    }
  }
  const feet = (gait: ZombieView['gait'], n = 12) => {
    breaths = 0
    z.gait = gait
    for (let i = 0; i < n; i++) {
      ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait })
      run(0.3)
    }
    return breaths
  }
  expect(feet('walk')).toBe(0)
  expect(feet('run')).toBe(8)
  expect(feet('sprint')).toBe(12)

  ctx.bus.emit('zombie:growl', { id: 1, at: z.position, mood: 'attack' })
  breaths = 0
  ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'sprint' })
  expect(breaths).toBe(0)
  run(b.until - card.currentTime + 0.05)
  ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'sprint' })
  expect(breaths).toBe(1)
})

it('nobody pants for one that is not there', () => {
  const { ctx, desk, wake, run, one } = room()
  one(1, 0, -6, 'run')
  wake()
  run(1)
  const heard: string[] = [],
    m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (name, ...a) => {
    heard.push(name)
    return play(name, ...a)
  }
  ctx.bus.emit('zombie:step', { id: 77, at: v(0, 0, -5), gait: 'run' })
  expect(heard.filter(n => n.startsWith('pant'))).toEqual([])
})

it('its last step and breath go with it, and do not end where the next one stands', () => {
  const { ctx, desk, card, list, sources, wake, run, one } = room()
  const z = one(1, 0, -6, 'run'),
    all: Note[] = []
  wake()
  run(1)
  for (let i = 0; i < 6; i++) {
    const n = sources().length
    ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'run' })
    all.push(...sources().slice(n))
    run(0.1)
  }
  expect(all.length).toBeGreaterThan(7)
  list.length = 0
  run(0.02)
  one(2, 0, 6)
  run(0.5)
  expect(desk.crowd!.find(2)).not.toBeNull()
  for (const s of all) expect(s.stopped).toBeLessThan(card.currentTime)
})

it('one that runs without a throat of its own breathes in the same beat', () => {
  const { ctx, desk, wake, run, one } = room()
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * 0.5, 2)
  const far = one(9, 0, -9, 'run'),
    other = one(73, 12, -9, 'run')
  wake()
  run(1)
  expect(desk.crowd!.find(9)).toBeNull()
  const got: number[] = []
  let n = 0
  const m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (name, ...a) => {
    if (name.startsWith('pant') && a[0]!.x < 6) got.push(n)
    return play(name, ...a)
  }
  for (n = 0; n < 9; n++) {
    ctx.bus.emit('zombie:step', { id: 9, at: far.position, gait: 'run' })
    run(0.15)
    ctx.bus.emit('zombie:step', { id: 73, at: other.position, gait: 'run' })
    run(0.15)
  }
  expect(got).toEqual([0, 1, 3, 4, 6, 7])
  got.length = 0
  for (n = 0; n < 4; n++) {
    ctx.bus.emit('zombie:step', { id: 9, at: far.position, gait: 'sprint' })
    run(0.3)
  }
  expect(got).toEqual([0, 1, 2, 3])
})

it('one that starts to run says so, even when there is no scream left for it', () => {
  const { list, ctx, desk, wake, run, one } = room()
  one(1, 3, 0, 'run')
  one(2, -3, 0, 'sprint')
  one(3, 0, 3)
  const moods: string[] = []
  wake()
  run(1)
  const c = desk.crowd!,
    say = c.say.bind(c)
  c.say = (id, mood, at, up) => {
    moods.push(mood)
    return say(id, mood, at, up)
  }
  for (const { id, position } of [...list]) ctx.bus.emit('zombie:growl', { id, at: position, mood: 'scream' })
  expect(moods).toEqual(['scream', 'run', 'chase'])
})

it('one before your eyes is no secret, not even behind planks, and one behind a wall is', () => {
  const { desk, wake, run, one } = room()
  one(1, 0, -3)
  wake()
  const c = desk.crowd!,
    cover = (c as unknown as { cover: { of: () => number } }).cover
  run(1)
  expect(c.stalked).toBe(0)
  cover.of = () => 0.5
  run(1)
  expect(c.stalked).toBe(0)
  cover.of = () => 0.85
  run(1)
  expect(c.stalked).toBeGreaterThan(0.2)
})

it('one hidden near you counts though eight in plain sight have taken every throat there is', () => {
  const { desk, wake, run, one } = room()
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * 0.5, -3)
  one(9, 3.4, -3.4)
  wake()
  const c = desk.crowd!,
    cover = (c as unknown as { cover: { of: (p: { x: number }) => number } }).cover
  cover.of = () => 0
  run(1)
  expect(c.find(9)).toBeNull()
  expect(c.stalked).toBe(0)
  cover.of = p => (p.x > 3 ? 0.6 : 0)
  run(1)
  expect(c.find(9)).toBeNull()
  expect(c.stalked).toBeGreaterThan(0.02)
})

it('one behind a wall is found out in a crowd, however many are asked about before it', () => {
  const { ctx, desk, wake, run, one } = room()
  for (let i = 0; i < 20; i++) one(i + 1, (i - 9.5) * 0.2, -3 - i * 0.02)
  one(21, 2.6, -2.6)
  let rays = 0
  ctx.world.ray = ((_: unknown, dir: { x: number }) => {
    rays++
    return dir.x > 0.6 ? { surface: 'concrete' } : null
  }) as unknown as Ctx['world']['ray']
  wake()
  run(1)
  const c = desk.crowd!
  expect(c.find(21)).toBeNull()
  expect(c.stalked).toBeGreaterThan(0.05)
  expect(rays / 60).toBeLessThan(10)
})
