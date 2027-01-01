// What a gamepad and a phone are told to do. How it feels in a hand no test can say: here are only the orders.
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STEP, type Input, type Screen } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { BODIES, HANDS, SHOTS, strength } from '../../src/weapons/rumble.ts'
import { GUNS, reloadTime } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
interface Order {
  at: number
  ms: number
  heavy: number
  light: number
}
type Answer = 'yes' | 'no' | 'throws' | 'missing' | 'later'

async function stage(device: Input['device'], answer: Answer = 'yes') {
  const { ctx, keys } = createStage([box(-20, -1, -40, 20, 0, 20)], [], V(0, 0, 0)),
    orders: Order[] = [],
    stops: number[] = [],
    halted: string[] = [],
    refuse: ((why: Error) => void)[] = []
  let asked = 0
  const say = <T>(yes: T, no: T) => {
    asked++
    if (answer === 'throws') throw new Error('not here')
    return answer === 'yes' ? yes : no
  }
  const motors = {
    playEffect: (_: string, o: { duration: number; strongMagnitude: number; weakMagnitude: number }) => {
      if (answer === 'yes')
        orders.push({ at: ctx.now, ms: o.duration, heavy: o.strongMagnitude, light: o.weakMagnitude })
      if (answer === 'later') {
        asked++
        return new Promise((_, no) => {
          refuse.push(no)
        })
      }
      return say(true, false) ? Promise.resolve('complete') : Promise.reject(new Error('no'))
    },
    reset: () => {
      stops.push(ctx.now)
      halted.push('pad')
      return Promise.resolve('complete')
    },
  }
  vi.stubGlobal(
    'navigator',
    answer === 'missing'
      ? { getGamepads: () => [null, { connected: true, mapping: 'standard', vibrationActuator: null }] }
      : {
          getGamepads: () => [null, { connected: true, mapping: 'standard', vibrationActuator: motors }],
          vibrate: (ms: number) => {
            if (ms === 0) {
              stops.push(ctx.now)
              halted.push('touch')
            } else if (answer === 'yes') orders.push({ at: ctx.now, ms, heavy: 0, light: 0 })
            return say(true, false)
          },
        },
  )
  ;(ctx.input as { device: string }).device = device
  ctx.player = createPlayer(ctx)
  ctx.weapons = createWeapons(ctx)
  await ctx.player.init()
  await ctx.weapons.init()
  const screen = (to: Screen) => ctx.bus.emit('screen', { screen: to, from: 'menu' })
  screen('play')
  const run = async (seconds: number) => {
    for (let i = Math.round(seconds / STEP); i--;) {
      ctx.now += STEP
      ctx.player.step(STEP)
      ctx.weapons.step(STEP)
      keys.clear()
      await null
    }
  }
  const take = (id: string) => {
    ctx.weapons.reset()
    if (id !== 'sidearm') ctx.weapons.give(id)
    return run(1.5)
  }
  return {
    ctx,
    keys,
    orders,
    stops,
    halted,
    refuse,
    screen,
    run,
    take,
    asked: () => asked,
    last: () => orders.splice(0),
  }
}
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the hand on a gamepad', () => {
  it('feels each gun by a pulse of its own, in the step of the shot', async () => {
    const s = await stage('pad'),
      seen = new Set<string>()
    for (const id in GUNS) {
      await s.take(id)
      s.last()
      s.keys.press('fire')
      await s.run(STEP)
      s.keys.release('fire')
      const [o] = s.last(),
        want = SHOTS[id]!
      expect(o, id).toMatchObject({ at: s.ctx.now, ms: want.ms })
      expect(o!.heavy).toBeGreaterThanOrEqual(want.heavy)
      seen.add(`${o!.heavy} ${o!.light} ${o!.ms}`)
    }
    expect(seen.size).toBe(8)
  })
  it('feels a burst of the fast guns as shots: each pulse ends before the next', () => {
    for (const id in GUNS) expect(SHOTS[id]!.ms, id).toBeLessThan((60000 / GUNS[id].stats.rpm) * 0.7)
  })
  it('feels most clearly when the gun is ready, in every reload', async () => {
    const s = await stage('pad')
    for (const id in GUNS)
      for (const left of [0, 1]) {
        await s.take(id)
        const mine = s.ctx.weapons.slots[s.ctx.weapons.active]!
        if (left && GUNS[id].stats.mag < 2) continue
        mine.mag = left
        s.last()
        s.keys.press('reload')
        await s.run(reloadTime(GUNS[id], !left, GUNS[id].stats.mag) + 1)
        const all = s.last(),
          power = all.map(o => Math.max(o.heavy, o.light * 0.6))
        expect(all.length, id).toBeGreaterThan(1)
        expect(power.at(-1), id).toBeCloseTo(strength(HANDS.ready), 6)
        for (const p of power.slice(0, -1)) expect(p, id).toBeLessThan(strength(HANDS.ready))
      }
  })
  it('is not robbed of a strong pulse by a weak one: that waits, or is dropped', async () => {
    const s = await stage('pad'),
      die = () =>
        s.ctx.bus.emit('zombie:die', {
          id: 1,
          part: 'torso',
          point: V(0, 1, -3),
          dir: V(0, 0, -1),
          weapon: 'pump',
          by: 'gun',
          gibbed: false,
        })
    const fire = (weapon: string) =>
      s.ctx.bus.emit('weapon:fire', { weapon, origin: V(0, 1, 0), dir: V(0, 0, -1), muzzle: V(0, 1, -1) })
    await s.run(1)
    s.last()
    fire('pump')
    die()
    await s.run(1)
    const [a, b, ...more] = s.last()
    expect(more).toEqual([])
    expect(a!.ms).toBe(SHOTS.pump!.ms)
    expect(b!.ms).toBe(BODIES.kill.ms)
    expect(b!.at - a!.at).toBeGreaterThanOrEqual(SHOTS.pump!.ms / 1000)
    expect(b!.at - a!.at).toBeLessThan(SHOTS.pump!.ms / 1000 + 0.04)
    fire('smg')
    fire('pump')
    await s.run(1)
    expect(s.last().map(o => o.ms)).toEqual([SHOTS.smg!.ms, SHOTS.pump!.ms])
  })
  it('feels a blow by what it takes, and a fall but not a jump', async () => {
    const s = await stage('pad'),
      blow = async (damage: number) => {
        s.ctx.bus.emit('player:hurt', { damage, health: 50, from: V(0, 0, 0) })
        await s.run(1)
        return s.last()[0]!.heavy
      }
    await s.run(1)
    s.last()
    expect(await blow(100)).toBeGreaterThan(await blow(30))
    expect(await blow(5)).toBeGreaterThan(0.3)
    s.keys.press('jump')
    await s.run(1.2)
    expect(s.last()).toEqual([])
    s.ctx.player.position.y = 4
    await s.run(2)
    expect(s.last()).toHaveLength(1)
  })
  it('is left alone with the mouse, without shaking, in the menu and in the pause', async () => {
    const shot = async (s: Awaited<ReturnType<typeof stage>>) => {
      await s.run(1)
      s.last()
      s.keys.press('fire')
      await s.run(STEP)
      s.keys.release('fire')
      return s.last().length
    }
    expect(await shot(await stage('mouse'))).toBe(0)
    const s = await stage('pad')
    expect(await shot(s)).toBe(1)
    expect(s.stops).toEqual([])
    s.screen('pause')
    expect(s.stops).toHaveLength(1)
    expect(await shot(s)).toBe(0)
    s.screen('play')
    expect(await shot(s)).toBe(1)
    s.ctx.settings.shake = 0
    expect(await shot(s)).toBe(0)
    s.ctx.settings.shake = 0.5
    s.screen('menu')
    expect(await shot(s)).toBe(0)
  })
  it('feels the blow that ends the run to its end, and nothing after it until the next run', async () => {
    const s = await stage('pad'),
      kill = () =>
        s.ctx.bus.emit('zombie:die', {
          id: 1,
          part: 'torso',
          point: V(0, 1, -3),
          dir: V(0, 0, -1),
          weapon: 'flare',
          by: 'blast',
          gibbed: false,
        })
    await s.run(1)
    s.last()
    s.ctx.bus.emit('player:hurt', { damage: 50, health: 0, from: V(0, 0, 0) })
    kill()
    s.ctx.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 })
    expect(s.last()).toHaveLength(1)
    expect(s.stops).toEqual([])
    await s.run(0.5)
    kill()
    await s.run(1)
    expect(s.last()).toEqual([])
    s.ctx.weapons.reset()
    kill()
    expect(s.last()).toHaveLength(1)
  })
  it('lets the next one come on a phone as soon as the phone is still, not when a pad would be', async () => {
    const s = await stage('touch'),
      fire = (weapon: string) =>
        s.ctx.bus.emit('weapon:fire', { weapon, origin: V(0, 1, 0), dir: V(0, 0, -1), muzzle: V(0, 1, -1) })
    await s.run(1)
    s.last()
    fire('flare')
    fire('smg')
    await s.run(0.3)
    const [a, b] = s.last()
    expect(a!.ms).toBeLessThan(SHOTS.flare!.ms - 40)
    expect(b!.at - a!.at).toBeGreaterThanOrEqual(a!.ms / 1000)
    expect(b!.at - a!.at).toBeLessThan(a!.ms / 1000 + 0.02)
  })
  it('is stopped where it plays, also when the other device has been touched since', async () => {
    for (const [one, other] of [
      ['pad', 'touch'],
      ['touch', 'pad'],
    ] as const) {
      const s = await stage(one)
      await s.run(1)
      s.ctx.bus.emit('player:hurt', { damage: 50, health: 50, from: V(0, 0, 0) })
      ;(s.ctx.input as { device: string }).device = other
      s.screen('pause')
      expect(s.halted).toEqual([one])
    }
  })
  it('goes over to the other device and leaves nothing running on the first', async () => {
    for (const [one, other] of [
      ['pad', 'touch'],
      ['touch', 'pad'],
      ['pad', 'mouse'],
    ] as const) {
      const s = await stage(one),
        fire = (weapon: string) =>
          s.ctx.bus.emit('weapon:fire', { weapon, origin: V(0, 1, 0), dir: V(0, 0, -1), muzzle: V(0, 1, -1) })
      await s.run(1)
      s.last()
      fire('carbine')
      ;(s.ctx.input as { device: string }).device = other
      fire('pump')
      expect(s.halted).toEqual([one])
      expect(s.last()).toHaveLength(other === 'mouse' ? 1 : 2)
      const n = s.halted.length
      await s.run(1)
      fire('smg')
      expect(s.halted).toHaveLength(n)
    }
  })
  it('gets half of it with half the shaking', async () => {
    const s = await stage('pad')
    s.ctx.settings.shake = 0.5
    await s.run(1)
    s.last()
    s.keys.press('fire')
    await s.run(STEP)
    expect(s.last()[0]!.light).toBeCloseTo(SHOTS.sidearm!.light / 2, 6)
  })
})

describe('the hand on a phone', () => {
  it('feels a heavy gun longer than a light one', async () => {
    const s = await stage('touch'),
      long: number[] = []
    for (const id of ['smg', 'sidearm', 'pump']) {
      await s.take(id)
      s.last()
      s.keys.press('fire')
      await s.run(STEP)
      s.keys.release('fire')
      long.push(s.last()[0]!.ms)
    }
    expect(long[0]).toBeLessThan(long[1]!)
    expect(long[1]).toBeLessThan(long[2]!)
    expect(long[0]).toBeGreaterThanOrEqual(8)
  })
})

describe('a browser that does not want to', () => {
  for (const device of ['pad', 'touch'] as const)
    it(`does not let a refused pulse stand in the way of the next, weaker one: ${device}`, async () => {
      const s = await stage(device, 'no'),
        fire = (weapon: string) =>
          s.ctx.bus.emit('weapon:fire', { weapon, origin: V(0, 1, 0), dir: V(0, 0, -1), muzzle: V(0, 1, -1) })
      await s.run(1)
      fire('pump')
      await s.run(STEP)
      fire('smg')
      expect(s.asked()).toBe(2)
    })
  it('may say so late: a pulse that has come since keeps its time', async () => {
    const s = await stage('pad', 'later'),
      fire = (weapon: string) =>
        s.ctx.bus.emit('weapon:fire', { weapon, origin: V(0, 1, 0), dir: V(0, 0, -1), muzzle: V(0, 1, -1) })
    await s.run(1)
    const before = s.asked()
    fire('smg')
    fire('pump')
    s.refuse.at(-2)!(new Error('no'))
    await s.run(STEP)
    fire('smg')
    expect(s.asked() - before).toBe(2)
    s.refuse.at(-1)!(new Error('no'))
    await s.run(2 * STEP)
    expect(s.asked() - before).toBe(3)
  })
  it('starts a new run with a clean sheet, also when the pad answers for the old one', async () => {
    const s = await stage('pad', 'later'),
      fire = () =>
        s.ctx.bus.emit('weapon:fire', { weapon: 'smg', origin: V(0, 1, 0), dir: V(0, 0, -1), muzzle: V(0, 1, -1) })
    for (let i = 0; i < 3; i++) {
      await s.run(0.5)
      fire()
    }
    s.ctx.weapons.reset()
    for (const no of s.refuse) no(new Error('no'))
    await s.run(1.5)
    const before = s.asked()
    fire()
    expect(s.asked() - before).toBe(1)
  })
  for (const device of ['pad', 'touch'] as const)
    for (const answer of ['no', 'throws', 'missing'] as const)
      it(`does no harm to the game: ${device}, ${answer}`, async () => {
        const s = await stage(device, answer)
        await s.run(1)
        for (let i = 0; i < 8; i++) {
          s.keys.press('fire')
          await s.run(STEP)
          s.keys.release('fire')
          await s.run(0.3)
        }
        expect(s.ctx.weapons.slots[0]!.mag).toBe(GUNS.sidearm.stats.mag - 8)
        expect(s.asked()).toBeLessThanOrEqual(3)
        s.screen('pause')
      })
})
