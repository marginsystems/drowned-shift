// What only a long run brings: a gun that has been overhauled, the last plank of a window, and what the drowned learn.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, Habit } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { bake } from '../../src/sound/bake.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'
import { BREATH } from '../../src/sound/lessons.ts'
import { loudest } from '../../src/sound/measure.ts'
import type { Place } from '../../src/sound/mixer.ts'

const param = () => {
  const p = {
    value: 0,
    setValueAtTime(v: number) {
      p.value = v
    },
    setTargetAtTime(v: number) {
      p.value = v
    },
    cancelScheduledValues() {},
  }
  return p
}
class Card {
  currentTime = 0
  sampleRate = 48000
  destination = {}
  listener = Object.fromEntries(
    ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map(k => [
      k,
      param(),
    ]),
  )
}
for (const kind of ['Gain', 'DynamicsCompressor', 'Convolver', 'BiquadFilter', 'Panner', 'BufferSource', 'WaveShaper'])
  (Card.prototype as unknown as Record<string, unknown>)['create' + kind] = () => {
    const n: Record<string, unknown> = { connect: (to: unknown) => to, disconnect() {}, start() {}, stop() {} }
    for (const k of [
      'gain',
      'frequency',
      'Q',
      'threshold',
      'ratio',
      'knee',
      'attack',
      'release',
      'playbackRate',
      'positionX',
      'positionY',
      'positionZ',
    ])
      n[k] = param()
    return n
  }
const bank = {
    get: (name: string) =>
      CUES[name] &&
      Array.from({ length: CUES[name].n }, () => ({ buffer: { duration: 0.1, sampleRate: 48000 }, gain: 1 })),
    start() {},
  } as unknown as Bank,
  v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
interface Heard {
  name: string
  at: Place | null
  more: number
  rate: number
  t: number
}
let ctx: Ctx, desk: Desk, card: Card, heard: Heard[]
beforeEach(() => {
  heard = []
  card = new Card()
  const window = { id: 'w', zone: 'a', outside: v(0, 0, -9), inside: v(0, 0, -7), position: v(0, 0, -8) }
  ctx = {
    now: 0,
    bus: createBus(),
    camera: new THREE.PerspectiveCamera(),
    settings: { volume: 1, music: 0.6, muted: false },
    random: () => {
      throw new Error('sound drew from the simulation')
    },
    world: { start: { zone: 'a' }, windows: [window], zones: [], zoneAt: () => 'a', ray: () => null },
    player: { position: v(), health: 100, maxHealth: 100, alive: true },
    weapons: { stats: { pump: { rpm: 60 }, smg: { rpm: 850 } }, slots: [{ id: 'pump' }, { id: 'smg' }], active: 0 },
    zombies: { list: [] },
    rules: { left: 5, boards: new Map() },
    fx: { timeScale: 1, shot: null },
  } as unknown as Ctx
  desk = createSound(ctx, { card: card as unknown as BaseAudioContext, bank })
  void desk.init()
  desk.wake()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (name, at = null, more = 0, rate = 1, delay = 0, cut) => {
    const s = play(name, at, more, rate, delay, cut)
    heard.push({ name, at: at && { x: at.x, y: at.y, z: at.z }, more, rate, t: s?.starts ?? card.currentTime + delay })
    return s
  }
  heard = []
})
const run = (sec: number) => {
    for (let i = 0; i < Math.round(sec * 60); i++) {
      card.currentTime += 1 / 60
      ;(ctx as { now: number }).now += 1 / 60
      desk.step(1 / 60)
      desk.frame(1 / 60, 0)
    }
  },
  names = () => heard.map(h => h.name),
  of = (name: string) => heard.filter(h => h.name === name)
const slot = (i: number) => ctx.weapons.slots[i]!,
  fire = (weapon: string) =>
    ctx.bus.emit('weapon:fire', { weapon, origin: v(), dir: v(0, 0, -1), muzzle: v() } as never)

describe('an overhaul', () => {
  const buy = (level?: number) => {
    heard = []
    ctx.bus.emit('buy', { kind: 'weapon', id: 'pump', cost: 5, at: v(0, 1, -1), ...(level ? { level } : {}) })
    return names()
  }
  it('sounds like work on the gun, a ring for each level, and a gun that is bought comes off its hook as before', () => {
    for (const k of [1, 2, 3]) expect(buy(k)).toEqual(['pay', `overhaul.${k}`])
    expect(buy(5)).toEqual(['pay', 'overhaul.3'])
    expect(buy()).toEqual(['pay', 'unhook'])
  })
  it('is over before the hands have turned the gun for a look at it, and has two blows for each ring', () => {
    for (const k of [1, 2, 3]) {
      const {
          channels: [x],
          rate,
        } = bake(`overhaul.${k}`, 0),
        pace = [0.46, 0.34, 0.27][k - 1]
      expect(x.length / rate).toBeGreaterThan(1.1)
      expect(x.length / rate).toBeLessThan(1.8)
      const power = (from: number) => {
        let e = 0
        const a = Math.round(from * rate),
          n = Math.round(0.012 * rate)
        for (let i = a; i < a + n; i++) e += x[i] * x[i]
        return e / n
      }
      for (let ring = 0; ring < k; ring++)
        for (const half of [0, 0.42]) {
          const at = 0.27 + pace * (ring + half)
          expect(power(at) / power(at - 0.016), `ring ${ring + 1} of ${k}`).toBeGreaterThan(4)
        }
    }
  })
})
describe('an overhauled gun', () => {
  const shot = (weapon: string) => {
    heard = []
    fire(weapon)
    return (['crack', 'body', 'thump'] as const).map(l => heard.find(h => h.name === `${l}.${weapon}`)!.rate)
  }
  it('goes down in pitch with each level, the body more than the crack, and the rings answer', () => {
    const plain = shot('pump')
    expect(plain).toEqual([1, 1, 1])
    expect(of('ring')).toEqual([])
    let was = plain
    for (const level of [1, 2, 3]) {
      run(1)
      slot(0).level = level
      const now = shot('pump')
      now.forEach((r, i) => expect(r).toBeLessThan(was[i]))
      expect(now[1]).toBeCloseTo(1 - 0.04 * level)
      expect(now[2]).toBe(now[1])
      expect(now[0]).toBeGreaterThan(now[1])
      expect(of('ring').length).toBe(1)
      was = now
    }
    run(1)
    slot(0).level = 9
    expect(shot('pump')[1]).toBeCloseTo(0.88)
  })
  it('is that gun and no other: not the one beside it, not after it was given up and bought again', () => {
    slot(0).level = 3
    expect(shot('pump')[1]).toBeLessThan(1)
    run(1)
    ctx.weapons.active = 1
    expect(shot('smg')).toEqual([1, 1, 1])
    run(1)
    expect(of('ring')).toEqual([])
    ctx.weapons.active = 0
    ctx.weapons.slots[0] = { id: 'pump', mag: 5, reserve: 5 }
    expect(shot('pump')).toEqual([1, 1, 1])
  })
  it('that fires by itself rings once, when the trigger is let go, however long it was held', () => {
    slot(1).level = 2
    ctx.weapons.active = 1
    for (let i = 0; i < 20; i++) {
      fire('smg')
      run(4 / 60)
    }
    expect(of('ring')).toEqual([])
    run(1)
    expect(of('ring').length).toBe(1)
    heard = []
    fire('smg')
    run(1)
    expect(of('ring').length).toBe(1)
  })
})
describe('the last plank', () => {
  const gone = (left: number) => {
    heard = []
    ctx.bus.emit('board:break', { window: 'w', left, at: v(0, 1, -7), dir: v(0, 0, 1) })
    return names()
  }
  it('has a sound of its own, and all others sound as before', () => {
    for (const left of [5, 3, 1]) {
      expect(gone(left)).toEqual(['board.break'])
      run(0.2)
    }
    expect(gone(0)).toEqual(['board.last'])
  })
  it('is louder than any other plank, and softer than any gun but the harpoon, which is softer than every plank', () => {
    // An automatic gun is heard as the burst it is: five rounds, four sixtieths of a second apart.
    const loud = (names: string[], rounds = 1) => {
      const l = names.map(n => bake(n, 0)),
        gap = Math.round((l[0].rate * 4) / 60),
        x = new Float32Array(Math.max(...l.map(b => b.channels[0].length)) + rounds * gap)
      for (let k = 0; k < rounds; k++)
        for (const b of l)
          b.channels[0].forEach((s, i) => {
            x[i + k * gap] += s * b.gain
          })
      return loudest([x], l[0].rate, 0.4)
    }
    const shot = (id: string) => loud([`crack.${id}`, `body.${id}`, `thump.${id}`], id === 'smg' ? 5 : 1),
      plank = loud(['board.break'])
    const last = loud(['board.last'])
    expect(last).toBeGreaterThan(plank + 1)
    expect(shot('harpoon')).toBeLessThan(plank)
    for (const id of ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'flare'])
      expect(last, id).toBeLessThan(shot(id))
  })
  it('gives at once, comes down after it, and the wind stands in the window for two seconds', () => {
    for (let i = 0; i < CUES['board.last'].n; i++) {
      const {
          channels: [x],
          rate,
        } = bake('board.last', i),
        power = (a: number, b: number) => {
          let e = 0
          for (let k = (a * rate) | 0; k < b * rate; k++) e += x[k] * x[k]
          return Math.sqrt(e / ((b - a) * rate))
        }
      let top = 0
      x.forEach((s, k) => {
        if (Math.abs(s) > Math.abs(x[top])) top = k
      })
      expect(top / rate).toBeLessThan(0.3)
      expect(power(0.02, 0.37)).toBeGreaterThan(power(0.9, 1.4) * 4)
      expect(power(1.6, 2)).toBeGreaterThan(power(0.02, 0.37) * 0.008)
      expect(power(1.6, 2)).toBeGreaterThan(power(2.66, 2.71) * 1.5)
    }
  })
})
describe('what they learn', () => {
  const learn = (learned?: Habit, slack = 14) => {
    heard = []
    ctx.bus.emit('tide:clear', { tide: 10, slack, ...(learned ? { learned } : {}) })
    const from = card.currentTime
    run(slack - 0.1)
    return from
  }
  it('begins with a breath, and then one hears the thing itself: each its own', () => {
    const found: Record<string, string[]> = {}
    run(0.1)
    learn()
    const usual = new Set(names()),
      own = {
        planks: ['board.break', 'board.break'],
        sides: ['crane.knock', 'crane.knock'],
        low: ['step.crawl', 'step.crawl', 'step.crawl', 'step.crawl'],
        rest: ['buoy', 'buoy', 'swash'],
      }
    for (const habit of ['planks', 'sides', 'low', 'rest'] as const) {
      const from = learn(habit),
        breath = of('learned')
      expect(breath.length, habit).toBe(1)
      const at = breath[0].t
      expect(at - from).toBeCloseTo(4.2, 1)
      const after = heard.filter(h => h.t >= at + BREATH - 0.03 && h.t < at + BREATH + 2)
      found[habit] = own[habit].filter(n => after.some(h => h.name === n))
      expect(found[habit], habit).toEqual(own[habit])
      expect(after.filter(h => h.name === own[habit][0]).length, habit).toBeGreaterThanOrEqual(
        own[habit].filter(n => n === own[habit][0]).length,
      )
    }
    expect(usual.has('learned')).toBe(false)
  })
  it('two ends: one knock from the left and one from the right, wherever one looks', () => {
    for (const yaw of [0, 0.7, 2.4, -1.9]) {
      ctx.camera.rotation.set(0, yaw, 0)
      ctx.camera.updateMatrixWorld()
      run(0.05)
      learn('sides')
      const [a, b] = of('crane.knock').map(h => h.at!),
        right = { x: Math.cos(yaw), z: -Math.sin(yaw) },
        side = (p: Place) => p.x * right.x + p.z * right.z
      expect(side(a)).toBeCloseTo(11)
      expect(side(b)).toBeCloseTo(-11)
    }
  })
  it('comes nearer on its hands, low down', () => {
    run(0.05)
    learn('low')
    const l = of('step.crawl').map(h => h.at!)
    for (let i = 1; i < 4; i++) expect(Math.hypot(l[i].x, l[i].z)).toBeLessThan(Math.hypot(l[i - 1].x, l[i - 1].z))
    expect(l.every(p => p.y < 0.2)).toBe(true)
  })
  it('is told before the horn, also when slack water is short', () => {
    run(0.05)
    const from = learn('rest', 7)
    expect(of('learned')[0].t - from).toBeCloseTo(2.1, 1)
    expect(
      Math.max(
        ...of('swash')
          .filter(h => h.more === 7)
          .map(h => h.t),
      ) - from,
    ).toBeLessThan(6)
  })
  it('steps back for the omen of a special tide, and leaves nothing for the next run', () => {
    run(0.05)
    heard = []
    ctx.bus.emit('tide:clear', { tide: 10, slack: 14, next: 'fog', learned: 'low' })
    run(9)
    expect(of('learned')).toEqual([])
    expect(of('omen.fog').length).toBe(1)
    ctx.bus.emit('tide:clear', { tide: 10, slack: 14, learned: 'low' })
    run(5)
    ctx.bus.emit('run:start', { seed: 2 })
    heard = []
    run(9)
    expect(of('step.crawl')).toEqual([])
  })
  it('keeps its order when the last kill brings a slow motion', () => {
    for (const habit of ['planks', 'sides', 'low', 'rest'] as const) {
      ctx.bus.emit('run:start', { seed: 1 })
      run(1)
      ;(ctx.fx as { timeScale: number }).timeScale = 0.35
      run(0.1)
      expect(desk.mixer!.slow).toBeLessThan(1)
      heard = []
      const from = card.currentTime
      ctx.bus.emit('tide:clear', { tide: 10, slack: 14, learned: habit })
      run(0.6)
      ;(ctx.fx as { timeScale: number }).timeScale = 1
      run(9)
      const at = of('learned')[0].t,
        first = heard.find(
          h =>
            ({
              planks: h.name === 'board.break',
              sides: h.name === 'crane.knock',
              low: h.name === 'step.crawl',
              rest: h.name === 'buoy' && h.more === 7,
            })[habit],
        )!
      expect(at - from, habit).toBeCloseTo(4.2, 1)
      expect(first.t - at, habit).toBeCloseTo(BREATH, 1)
    }
  })
  it('is broken off when the run is over, before the breath, in it and after it', () => {
    const m = desk.mixer!,
      stop = m.stop.bind(m)
    let stopped: string[] = []
    m.stop = (s, over) => {
      if (s) stopped.push(s.name)
      stop(s, over)
    }
    for (const after of [1, 4.25, 7])
      for (const habit of ['planks', 'sides', 'low', 'rest'] as const) {
        ctx.bus.emit('run:start', { seed: 1 })
        run(1)
        ctx.bus.emit('tide:clear', { tide: 10, slack: 14, learned: habit })
        run(after)
        stopped = []
        ctx.bus.emit('run:over', {} as never)
        if (after === 4.25) expect(stopped, habit).toContain('learned')
        heard = []
        run(9)
        for (const name of ['learned', 'board.break', 'crane.knock', 'step.crawl'])
          expect(of(name), `${habit} ${after}`).toEqual([])
        expect(
          of('buoy').filter(h => h.more === 7),
          habit,
        ).toEqual([])
      }
  })
})
