import * as THREE from 'three'
import { expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { SURFACES } from '../../src/sound/cues.ts'
import { type Param, v } from './card.ts'
import { room } from './room.ts'

it('makes nothing and plays nothing before it is woken', () => {
  const { ctx, desk, made, sources, shot } = room()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  shot()
  desk.setVolume(1, 1, false)
  desk.step(1 / 60)
  desk.frame(1 / 60, 0)
  expect(made).toHaveLength(0)
  desk.wake()
  expect(made.length).toBeGreaterThan(50)
  expect(sources()).toHaveLength(0)
  shot()
  expect(sources().length).toBeGreaterThan(3)
})

it('waking twice makes one desk', () => {
  const { desk, made, wake } = room()
  wake()
  const n = made.length
  desk.wake()
  expect(made).toHaveLength(n)
})

it('the pause closes the gate and play opens it', () => {
  const { ctx, desk, wake } = room()
  wake()
  expect(desk.mixer!.gate.gain.value).toBe(1)
  ctx.bus.emit('screen', { screen: 'pause', from: 'play' })
  expect(desk.mixer!.gate.gain.value).toBe(0)
  ctx.bus.emit('screen', { screen: 'play', from: 'pause' })
  expect(desk.mixer!.gate.gain.value).toBe(1)
})

it('a burst ends with the full answer of the room, also when another gun speaks right after it', () => {
  const { ctx, desk, wake, run, shot } = room()
  ctx.weapons.stats = { lmg: { rpm: 600 }, sidearm: { rpm: 300 } } as unknown as Ctx['weapons']['stats']
  wake()
  const m = desk.mixer!,
    play = m.play.bind(m),
    heard: [string, number][] = []
  m.play = (name, at, more = 0, ...a) => {
    heard.push([name, more])
    return play(name, at, more, ...a)
  }
  const burst = () => {
      for (let i = 0; i < 4; i++) {
        shot()
        run(0.1)
      }
      heard.length = 0
    },
    other = () =>
      ctx.bus.emit('weapon:fire', { weapon: 'sidearm' as const, origin: v(), dir: v(0, 0, -1), muzzle: v() })
  burst()
  run(0.3)
  expect(heard.filter(([n]) => /^(tail|action)/.test(n)).map(([n]) => n)).toEqual(['tail.floor', 'action.lmg'])
  const full = heard.find(([n]) => n === 'tail.floor')![1]
  run(1)
  burst()
  other()
  expect(heard.filter(([n]) => /^(tail|action)/.test(n)).map(([n]) => n)).toEqual([
    'tail.floor',
    'action.lmg',
    'action.sidearm',
    'tail.floor',
  ])
  expect(heard.find(([n]) => n === 'tail.floor')![1]).toBe(full)
  heard.length = 0
  run(1)
  expect(heard.filter(([n]) => /^(tail|action)/.test(n))).toEqual([])
})

interface Heard {
  name: string
  more: number
  rate: number
  delay: number
  cut?: number | undefined
}

it('a room answers each gun in its own way: how much, how deep, how soon and how bright', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  run(1)
  const play = desk.mixer!.play.bind(desk.mixer!),
    seen: Heard[] = []
  desk.mixer!.play = (name, at = null, more = 0, rate = 1, delay = 0, cut) => {
    if (/^tail/.test(name)) seen.push({ name, more, rate, delay, cut })
    return play(name, at, more, rate, delay, cut)
  }
  const guns = ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare'] as const
  for (const weapon of guns) {
    ctx.bus.emit('weapon:fire', { weapon, origin: v(), dir: v(0, 0, -1), muzzle: v() })
    run(1)
  }
  expect(seen.length).toBeGreaterThanOrEqual(guns.length)
  const first = guns.map((_, i) => seen.filter(s => s.delay > 0)[i])
  for (const key of ['rate', 'cut'] as const) expect(new Set(first.map(s => s[key])).size, key).toBe(guns.length)
  for (const s of first) {
    expect(s.delay).toBeGreaterThan(0)
    expect(s.delay).toBeLessThan(0.05)
  }
  expect(first[1].more).toBeGreaterThan(first[3].more + 6)
  expect(first[1].rate).toBeLessThan(first[3].rate - 0.2)
})

it('all pellets of a shell get one answer from the wall, however many there are and whatever they meet, and the next shell gets its own', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  run(1)
  const play = desk.mixer!.play.bind(desk.mixer!),
    heard: string[] = []
  desk.mixer!.play = (name, ...rest) => {
    if (/^(slam|impact)/.test(name)) heard.push(name)
    return play(name, ...rest)
  }
  const shell = () =>
      SURFACES.slice(0, 5).forEach((surface, k) =>
        ctx.bus.emit('weapon:impact', { point: v(k, 1, -6), normal: v(0, 0, 1), surface, weapon: 'pump' }),
      ),
    clock = ctx as { now: number }
  clock.now = 1
  shell()
  expect(heard).toHaveLength(2)
  expect(heard[0]).toBe('slam')
  run(1)
  clock.now = 2
  shell()
  expect(heard).toHaveLength(4)
})

it('low health closes the ear, a blast nearby closes it at once, and both pass', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  run(1)
  const ear = desk.mixer!.ear.frequency,
    open = ear.value
  ;(ctx.player as { health: number }).health = 15
  run(1)
  expect(ear.value).toBeLessThan(open / 6)
  ;(ctx.player as { health: number }).health = 100
  run(6)
  expect(ear.value).toBeGreaterThan(open * 0.8)
  ctx.bus.emit('blast', { at: v(1, 1, 0), radius: 3, weapon: 'flare' })
  run(0.1)
  expect(ear.value).toBeLessThan(open / 10)
  run(5)
  expect(ear.value).toBeGreaterThan(open * 0.8)
})

it('a blast is heard once, whether it kills nobody or three', () => {
  const { ctx, card, spots, wake, run } = room()
  wake()
  run(1)
  const blasts = () => spots().filter(s => s.name === 'blast' && s.until > card.currentTime).length
  ctx.bus.emit('blast', { at: v(4, 1, 0), radius: 3, weapon: 'flare' })
  expect(blasts()).toBe(1)
  run(3)
  expect(blasts()).toBe(0)
  for (let id = 1; id < 4; id++) {
    ctx.bus.emit('zombie:die', {
      id,
      part: 'torso',
      point: v(4, 1, id),
      dir: v(),
      weapon: 'flare',
      by: 'blast',
      gibbed: false,
    })
    run(0.05)
  }
  ctx.bus.emit('blast', { at: v(4, 1, 2), radius: 3, weapon: 'flare' })
  expect(blasts()).toBe(1)
})

it('a hit is heard after the shot that covers it, and a knife at once', () => {
  const { ctx, card, spots, wake, run } = room()
  wake()
  run(1)
  const flesh = () =>
    spots()
      .filter(s => s.name === 'flesh')
      .map(s => s.until - s.src!.buffer!.duration / s.src!.playbackRate.value - card.currentTime)
  const hit = (weapon: 'pump' | 'knife') =>
    ctx.bus.emit('zombie:hit', { id: 1, part: 'torso', damage: 10, point: v(1, 1, 0), dir: v(), weapon, lethal: false })
  hit('knife')
  expect(flesh()[0]).toBeLessThan(0.02)
  run(3)
  hit('pump')
  expect(Math.max(...flesh())).toBeGreaterThan(0.04)
  expect(Math.max(...flesh())).toBeLessThan(0.07)
})

it('a bullet in the wall is heard after the shot as well, and the guns make room for a scream', () => {
  const { ctx, desk, card, sources, wake, run, shot } = room()
  wake()
  run(0.1)
  const hole = { point: v(0, 1, -5), normal: v(0, 0, 1), surface: 'brick' as const }
  shot()
  ctx.bus.emit('weapon:impact', { ...hole, weapon: 'lmg' })
  const t = card.currentTime,
    last = () => sources().at(-1)!.started!
  expect(last() - t).toBeCloseTo(0.045, 3)
  run(0.1)
  ctx.bus.emit('weapon:impact', { ...hole, weapon: 'harpoon' })
  expect(last() - card.currentTime).toBeCloseTo(0, 3)
  const ducked: string[] = [],
    duck = desk.mixer!.duck.bind(desk.mixer)
  desk.mixer!.duck = (id, ...a) => {
    ducked.push(id)
    duck(id, ...a)
  }
  ctx.bus.emit('zombie:growl', { id: 1, at: v(6, 1, 0), mood: 'chase' })
  expect(ducked).toEqual([])
  ctx.bus.emit('zombie:growl', { id: 1, at: v(6, 1, 0), mood: 'scream' })
  expect(ducked).toEqual(['gun', 'music', 'place'])
})

it('one that attacks from close by gets through the gun, and one far off does not', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  run(1)
  const gun = (
      desk.mixer as unknown as {
        dip: Record<string, { gain: Param & { setTargetAtTime(v: number, t: number, k: number): void } }>
      }
    ).dip.gun.gain,
    seen: number[] = [],
    set = gun.setTargetAtTime.bind(gun)
  gun.setTargetAtTime = (v, t, k) => {
    seen.push(v)
    return set(v, t, k)
  }
  ctx.bus.emit('zombie:growl', { id: 1, at: v(0, 1, 9), mood: 'attack' })
  ctx.bus.emit('zombie:growl', { id: 1, at: v(0, 1, 2), mood: 'idle' })
  expect(seen).toEqual([])
  ctx.bus.emit('zombie:growl', { id: 1, at: v(0, 1, 2), mood: 'attack' })
  ctx.bus.emit('zombie:growl', { id: 2, at: v(0, 1, 2), mood: 'attack' })
  expect(seen).toHaveLength(2)
  expect(seen[0]).toBeLessThan(0.6)
  expect(seen[1]).toBe(1)
})

it('every event can happen before anything else is ready', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  const at = v(1, 1, 1),
    dir = v(0, 0, 1),
    { bus } = ctx
  for (const stage of ['start', 'out', 'in', 'rack', 'done'] as const)
    for (const weapon of ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare', 'something new'])
      bus.emit('weapon:reload', { weapon, seconds: 2, stage })
  for (const weapon of ['pump', 'lever']) bus.emit('weapon:cycle', { weapon, eject: at })
  bus.emit('blast', { at, radius: 5, weapon: 'flare' })
  for (const next of ['fog', 'rush'] as const) bus.emit('tide:clear', { tide: 1, slack: 9, next })
  bus.emit('pickup:gone', { id: 1 })
  bus.emit('weapon:dry', { weapon: 'smg' })
  bus.emit('weapon:swap', { from: null, to: 'smg' })
  bus.emit('melee', { hit: true })
  bus.emit('zombie:spawn', { id: 1, gait: 'walk', at })
  bus.emit('zombie:swing', { id: 1, at, hit: true })
  for (const mood of ['idle', 'chase', 'attack', 'hurt', 'scream'] as const)
    bus.emit('zombie:growl', { id: 1, at, mood })
  for (const gait of ['walk', 'run', 'sprint', 'crawl'] as const) bus.emit('zombie:step', { id: 1, at, gait })
  for (const surface of ['concrete', 'metal', 'wood', 'water', 'ice', 'flesh', 'glass', 'brick'] as const) {
    bus.emit('player:step', { at, surface, speed: 4 })
    bus.emit('weapon:impact', { point: at, normal: dir, surface, weapon: 'smg' })
  }
  bus.emit('board:break', { window: 'w', left: 0, at, dir })
  bus.emit('board:fix', { window: 'w', left: 6, at })
  for (const door of ['freezer', 'net', 'x']) bus.emit('door:open', { door, at })
  for (const kind of ['weapon', 'ammo', 'door', 'perk', 'crate'] as const)
    bus.emit('buy', { kind, id: 'x', cost: 5, at })
  bus.emit('buy:refused', { reason: 'scrip', at })
  for (const stage of ['lift', 'roll', 'offer', 'taken', 'sunk', 'move'] as const) bus.emit('crate', { stage, at })
  bus.emit('perk', { perk: 'sealegs', owned: true })
  bus.emit('perk', { perk: 'sealegs', owned: false })
  for (const pickup of ['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const) {
    bus.emit('pickup:drop', { id: 1, pickup, at })
    bus.emit('pickup:take', { id: 1, pickup, at })
  }
  bus.emit('player:hurt', { damage: 34, health: 66, from: at })
  bus.emit('player:down', { revives: true })
  bus.emit('player:land', { speed: 5 })
  bus.emit('scrip', { amount: 10, total: 10, reason: 'hit' })
  bus.emit('tide:start', { tide: 1, total: 10 })
  bus.emit('run:over', { tide: 1, kills: 1, headshots: 0, scrip: 1, seconds: 1 })
  run(1)
  desk.reset()
  run(1)
  expect(desk.mixer!.played).toBeGreaterThan(60)
})

it('a row of kills knocks, has an end unless the player is down, and a tide that is held rings once', () => {
  const { ctx, desk, wake, run } = room()
  const heard: string[] = [],
    at = new THREE.Vector3(),
    row = (count: number, over = false) => {
      ctx.bus.emit('combo', { count, at, over })
      run(0.3)
    },
    feats = () => heard.filter(n => /^combo|held/.test(n))
  row(2)
  wake()
  run(1)
  const m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (name, ...a) => {
    heard.push(name)
    return play(name, ...a)
  }
  row(2)
  row(3)
  row(3, true)
  expect(feats()).toEqual(['combo.0', 'combo.1', 'combo.end.0'])
  heard.length = 0
  ctx.bus.emit('tide:clear', { tide: 1, slack: 20 })
  run(2)
  expect(feats()).toEqual(['tide.held'])
  expect(heard).toContain('release')
  heard.length = 0
  ctx.player.alive = false
  row(12, true)
  expect(feats()).toEqual([])
})

it('the Foreman has a directional bell and an unmistakable wind-up even after another scream', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  run(1)
  const m = desk.mixer!,
    play = m.play.bind(m),
    notes: [string, number | undefined, number][] = []
  m.play = (name, at, more, rate, delay = 0, cut) => {
    if (/^foreman\.|^overhaul\.|^pay$/.test(name)) notes.push([name, at?.x, delay])
    return play(name, at, more, rate, delay, cut)
  }
  const at = v(-2, 0, -1)
  ctx.rules = { ...ctx.rules, foreman: { id: 5, maxHealth: 400 } }
  ctx.bus.emit('foreman:rise', { id: 5, at })
  for (const id of [4, 5]) ctx.bus.emit('zombie:growl', { id, at, mood: 'scream' })
  ctx.bus.emit('foreman:down', { id: 5, at })
  run(0.3)
  ctx.bus.emit('buy', { kind: 'weapon', id: 'sidearm', at, cost: 0, level: 1 })
  expect(notes).toEqual([
    ['foreman.rise', -2, 0],
    ['foreman.rush', -2, 0],
    ['foreman.down', undefined, 0.09],
    ['overhaul.1', -2, 0],
  ])
})

it('one hears a magazine run out', () => {
  const { ctx, desk, wake, run } = room()
  wake()
  run(1)
  const seen: [string, number, number][] = [],
    play = desk.mixer!.play.bind(desk.mixer!)
  desk.mixer!.play = (name, at, more = 0, rate = 1, ...a) => {
    seen.push([name, more, rate])
    return play(name, at, more, rate, ...a)
  }

  for (const [id, full] of [
    ['sidearm', 9],
    ['pump', 2],
    ['carbine', 15],
    ['lever', 7],
    ['harpoon', 1],
    ['flare', 1],
    ['smg', 34],
  ] as const) {
    const slot = { id, mag: full as number, reserve: 0, level: 0 }
    ctx.weapons.slots = [slot]
    ctx.weapons.active = 0
    ctx.weapons.stats = { [id]: { rpm: 300, mag: full } } as unknown as Ctx['weapons']['stats']
    const of = (layer: string, left: number) => level[layer][left] ?? NaN,
      level: Record<string, number[]> = { thump: [], body: [], action: [] },
      pitch: number[] = []
    let locks = 0,
      actions = 0
    for (let turn = 0; turn < 60; turn++)
      for (slot.mag = full - 1; slot.mag >= 0; slot.mag--) {
        seen.length = 0
        ctx.bus.emit('weapon:fire', { weapon: id, origin: v(), dir: v(0, 0, -1), muzzle: v() })
        const lean = seen.find(([n]) => n === `crack.${id}`)![1] / 1.2
        for (const [n, more, rate] of seen)
          for (const k in level)
            if (n === `${k}.${id}`) {
              level[k][slot.mag] = (level[k][slot.mag] ?? 0) + (k === 'body' ? more + lean : more) / 60
              if (k === 'body') pitch[slot.mag] = rate
            }
        if (seen.some(([n]) => n === `lock.${id}`)) {
          locks++
          expect(slot.mag, id).toBe(0)
          expect(
            seen.some(([n]) => n === `action.${id}`),
            id,
          ).toBe(false)
        } else if (slot.mag === 0 && seen.some(([n]) => n === `action.${id}`)) actions++
      }
    expect(locks, id).toBe(id === 'sidearm' || id === 'carbine' ? 60 : 0)
    expect(actions, id).toBe(id === 'smg' || full === 1 ? 60 : 0)
    const first = of('thump', full - 1),
      quarter = full * 0.25
    for (let left = 0; left < full; left++) {
      const thin = full < 6 ? 0 : Math.max(0, 1 - left / quarter)
      expect(of('thump', left) - first, `${id} with ${left} left`).toBeCloseTo(-2.5 * thin, 5)
      expect(of('body', left), `${id} with ${left} left`).toBeCloseTo(-1.5 * thin, 5)
      expect(pitch[left]).toBeCloseTo(1 + 0.03 * thin, 5)
      if (id === 'smg' || ((id === 'sidearm' || id === 'carbine') && left))
        expect(of('action', left), `${id} with ${left} left`).toBeCloseTo(2.5 * thin, 5)
    }
  }
})
