// A dead one goes down in stages: a knee, a hand, the weight of the body, the last air and the water. Each is heard when it happens.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, Surface } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { bake } from '../../src/sound/bake.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'
import type { Place, Strip } from '../../src/sound/mixer.ts'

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
  names = () => heard.map(h => h.name)
const die = (id = 1, part = 'torso', gibbed = false) =>
  ctx.bus.emit('zombie:die', {
    id,
    part,
    point: v(1, 1, -3),
    dir: v(0, 0, -1),
    weapon: 'smg',
    by: 'gun',
    gibbed,
  } as never)
const land = (part: 'knee' | 'hand' | 'body', surface: Surface = 'concrete', speed = 2.5, id = 1, at = v(1, 0, -3)) =>
  ctx.bus.emit('zombie:land', { id, part, at, surface, speed })

describe('a dead one that goes down', () => {
  it('makes no sound of a fall when it dies, only when a part of it comes down, there and at once', () => {
    die()
    expect(names().filter(n => /^(fall|knee|slap|flop|rest)/.test(n))).toEqual([])
    run(0.4)
    heard = []
    land('knee')
    expect(names()).toEqual(['knee.stone'])
    expect(heard[0].at).toMatchObject({ x: 1, z: -3 })
    expect(heard[0].t).toBeCloseTo(card.currentTime)
    run(0.1)
    land('hand')
    expect(names().at(-1)).toBe('slap.stone')
  })
  it('gives up its air and its water after the weight has come down, never before', () => {
    land('body')
    expect(names()).toEqual(['flop.stone', 'rest'])
    expect(heard[1].t - heard[0].t).toBeGreaterThan(0.1)
    expect(heard[1].t - heard[0].t).toBeLessThan(0.35)
  })
  it('loses its voice when the weight comes down, and nobody else does', () => {
    const list = ctx.zombies.list as unknown as object[]
    for (const id of [1, 2]) list.push({ id, position: v(id, 0, -3), yaw: 0, gait: 'walk', state: 'chase', health: 9 })
    run(0.5)
    const crowd = desk.crowd!,
      long = 2,
      take = crowd.find(1)!,
      other = crowd.find(2)!
    expect(take).not.toBeNull()
    expect(other).not.toBeNull()
    crowd.say(1, 'die', v(1, 1, -3))
    crowd.say(2, 'attack', v(2, 1, -3))
    const t = card.currentTime
    take.until = other.until = t + long
    land('knee')
    land('hand')
    expect(take.until).toBe(t + long)
    land('body')
    expect(take.until).toBeCloseTo(t + 0.15)
    expect(other.until).toBe(t + long)
  })
  it('that is blown apart bursts at once, and what is left of it still falls', () => {
    die(1, 'torso', true)
    expect(names()).toContain('burst')
    heard = []
    run(0.5)
    land('body', 'concrete', 4)
    expect(names()).toContain('flop.stone')
  })
  it('that lay on the floor already is heard to die, and nothing waits for a fall', () => {
    const say = desk.crowd!.say.bind(desk.crowd),
      said: string[] = []
    desk.crowd!.say = (id, mood, ...a) => {
      said.push(mood)
      return say(id, mood, ...a)
    }
    die()
    run(3)
    expect(said).toContain('die')
    expect(names().filter(n => /^(fall|knee|slap|flop|rest)/.test(n))).toEqual([])
  })
  it('sounds like what it comes down on, and outside everything is wet', () => {
    for (const [surface, floor] of [
      ['concrete', 'stone'],
      ['brick', 'stone'],
      ['ice', 'stone'],
      ['flesh', 'stone'],
      ['wood', 'wood'],
      ['metal', 'grate'],
      ['water', 'water'],
    ] as const) {
      heard = []
      land('knee', surface)
      land('body', surface)
      expect(names(), surface).toEqual([`knee.${floor}`, `flop.${floor}`, 'rest'])
      run(1)
    }
    heard = []
    land('knee', 'wood', 2, 1, v(0, -1, -3))
    expect(names()).toEqual(['knee.water'])
  })
  it('is louder the harder it comes down, within bounds, also for a speed that makes no sense, and the weight is never louder than the one fall was', () => {
    for (const [part, usual, top] of [
      ['knee', 2.4, 2],
      ['hand', 2.9, 2],
      ['body', 2.4, 0],
    ] as const) {
      const l = [0, 0.5, 1.5, usual, 3, 9, 80].map(speed => {
        heard = []
        land(part, 'concrete', speed)
        run(1)
        return heard[0].more
      })
      for (let i = 1; i < l.length; i++) expect(l[i], part).toBeGreaterThanOrEqual(l[i - 1])
      expect(l[0]).toBe(-9)
      expect(l[3]).toBeCloseTo(0)
      expect(l.at(-1)).toBe(top)
    }
    for (const f of ['stone', 'wood', 'grate', 'water']) expect(CUES[`flop.${f}`].level).toBe(-21)
  })
  it('leaves the ear free in a full tide: three limbs, three bodies and two that run out, however many fall', () => {
    for (let i = 0; i < 24; i++) {
      land('knee', i % 2 ? 'wood' : 'concrete', 2, i)
      land('hand', 'metal', 3, i)
      for (const floor of ['water', 'concrete', 'wood', 'metal'] as const) land('body', floor, 3, i)
      run(1 / 30)
      const up = (name: RegExp) =>
        (desk.mixer as unknown as { spots: Strip[] }).spots.filter(s => name.test(s.name) && s.until > card.currentTime)
          .length
      expect(up(/^(knee|slap)/)).toBeLessThanOrEqual(3)
      expect(up(/^flop/)).toBeLessThanOrEqual(3)
      expect(up(/^rest/)).toBeLessThanOrEqual(2)
    }
    expect(names().length).toBeGreaterThan(24)
  })
})
describe('the floors', () => {
  /** How much of a sound lies above some Hz, in dB of the whole. */
  const above = (name: string, hz: number) => {
    let sum = 0
    for (let i = 0; i < CUES[name].n; i++) {
      const {
          channels: [x],
          rate,
        } = bake(name, i),
        a = 1 - Math.exp((-2 * Math.PI * hz) / rate)
      let y = 0,
        z = 0,
        high = 0,
        all = 0
      for (const s of x) {
        y += a * (s - y)
        z += a * (y - z)
        high += (s - z) ** 2
        all += s * s
      }
      sum += high / all / CUES[name].n
    }
    return 10 * Math.log10(sum)
  }
  it('are told apart by ear: stone slaps, wood is hollow, a grating rings', () => {
    for (const part of ['knee', 'slap', 'flop']) {
      const [stone, wood] = ['stone', 'wood'].map(f => above(`${part}.${f}`, 1500))
      expect(stone - wood, part).toBeGreaterThan(3)
    }
  })
  it('a grating rings on when stone is long silent', () => {
    const left = (name: string) => {
      let sum = 0
      for (let i = 0; i < CUES[name].n; i++) {
        const {
          channels: [x],
          rate,
        } = bake(name, i)
        let late = 0,
          all = 0
        x.forEach((s, k) => {
          all += s * s
          if (k > 0.06 * rate && k < 0.1 * rate) late += s * s
        })
        sum += late / all
      }
      return sum
    }
    expect(left('knee.grate')).toBeGreaterThan(left('knee.stone') * 2)
  })
  it('are softer than a shot and the weight is the loudest of them', () => {
    for (const f of ['stone', 'wood', 'grate', 'water']) {
      expect(CUES[`flop.${f}`].level).toBeGreaterThan(CUES[`knee.${f}`].level)
      expect(CUES[`flop.${f}`].level).toBeLessThan(-18)
    }
    expect(CUES.rest.level).toBeLessThan(CUES['knee.stone'].level)
  })
})
