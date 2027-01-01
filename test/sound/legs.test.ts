// A living one that loses a leg: the bone, the tear, at the place of the shot, and only when the leg really came off.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, Gait } from '../../src/contract.ts'
import { bake } from '../../src/sound/bake.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createBus } from '../../src/core/bus.ts'
import type { Bank } from '../../src/sound/bank.ts'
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
  s: Strip | null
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
    heard.push({ name, at: at && { x: at.x, y: at.y, z: at.z }, s })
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
}
interface One {
  id: number
  position: THREE.Vector3
  yaw: number
  gait: Gait
  state: string
  health: number
}
const one = (id: number, gait: Gait = 'walk'): One => {
  const z: One = { id, position: v(id, 0, -4), yaw: 0, gait, state: 'chase', health: 100 }
  ;(ctx.zombies.list as unknown as One[]).push(z)
  return z
}
/** As the zombies do it: the hit is told first, and then the leg comes off, or does not. */
const shoot = (z: One, off: boolean, part = 'leg', lethal = false) => {
  ctx.bus.emit('zombie:hit', {
    id: z.id,
    part,
    damage: 60,
    point: v(z.id, 0.4, -4),
    dir: v(0, 0, -1),
    weapon: 'carbine',
    lethal,
  } as never)
  if (off) z.gait = 'crawl'
  if (lethal) z.state = 'dying'
}
const cuts = () => heard.filter(h => h.name === 'sever')

describe('a leg that is shot off', () => {
  it('is heard once, in the next step, where the shot went in', () => {
    const z = one(1)
    shoot(z, true)
    expect(cuts()).toEqual([])
    run(1 / 60)
    expect(cuts()).toHaveLength(1)
    expect(cuts()[0].at).toMatchObject({ x: 1, y: 0.4, z: -4 })
    expect(cuts()[0].s).not.toBeNull()
    run(2)
    expect(cuts()).toHaveLength(1)
  })
  it('is one leg, however many balls of one shot went into it', () => {
    const z = one(1)
    shoot(z, false)
    shoot(z, false)
    shoot(z, true)
    shoot(z, false)
    run(0.5)
    expect(cuts()).toHaveLength(1)
  })
  it('is not heard while the leg stays on, and a leg that goes later is heard then', () => {
    const z = one(1)
    shoot(z, false)
    run(1)
    expect(cuts()).toEqual([])
    shoot(z, true)
    run(0.1)
    expect(cuts()).toHaveLength(1)
  })
  it('is not heard for one that crawls anyway, one that dies of it, another part, or one that has gone', () => {
    shoot(one(1, 'crawl'), false)
    shoot(one(2), false, 'leg', true)
    shoot(one(3), false, 'arm')
    const z = one(4)
    shoot(z, true)
    z.state = 'gone'
    run(0.5)
    expect(cuts()).toEqual([])
    shoot(one(5), true)
    ;(ctx.zombies.list as unknown as One[]).splice(0)
    run(0.5)
    expect(cuts()).toEqual([])
  })
  it('says nothing for one that begins to crawl long after a hit', () => {
    const z = one(1)
    shoot(z, false)
    run(0.2)
    z.gait = 'crawl'
    run(1)
    expect(cuts()).toEqual([])
  })
  it('is heard for two in the same step, and twice at most when a blast takes many', () => {
    shoot(one(1), true)
    shoot(one(2), true)
    run(1 / 60)
    expect(cuts().length).toBe(2)
    heard = []
    for (let i = 3; i < 15; i++) shoot(one(i), true)
    run(1 / 60)
    expect(cuts().length).toBeGreaterThan(2)
    expect(cuts().filter(h => h.s).length).toBeLessThanOrEqual(2)
  })
  it('breaks first and tears after it, louder than a hit in the flesh and softer than one that is blown apart', () => {
    expect(CUES.sever.level).toBeGreaterThan(CUES.flesh.level)
    expect(CUES.sever.level).toBeLessThan(CUES.burst.level)
    expect(CUES.sever.max).toBe(2)
    for (let i = 0; i < CUES.sever.n; i++) {
      const {
        channels: [wave],
        rate,
      } = bake('sever', i)
      expect(rate).toBe(48000)
      let peak = 0,
        at = 0,
        late = 0
      for (let k = 0; k < wave.length; k++) {
        expect(Number.isFinite(wave[k])).toBe(true)
        const a = Math.abs(wave[k])
        if (a > peak) {
          peak = a
          at = k
        }
        if (k > 0.15 * 48000 && k < 0.4 * 48000) late += a * a
      }
      expect(at / 48000).toBeLessThan(0.06)
      expect(Math.sqrt(late / 12000) / peak).toBeGreaterThan(0.02)
    }
  })
})
