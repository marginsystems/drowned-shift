// What the hands do with the gun between the stages of a reload, each at its moment and none of it twice.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, Events } from '../../src/contract.ts'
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
  s: Strip | null
  t: number
}
let floor: string | null, ctx: Ctx, desk: Desk, card: Card, heard: Heard[]
beforeEach(() => {
  heard = []
  floor = 'concrete'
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
    world: {
      start: { zone: 'a' },
      windows: [window],
      zones: [],
      zoneAt: () => 'a',
      ray: (o: THREE.Vector3) => floor && { point: v(o.x, 0, o.z), normal: v(0, 1, 0), distance: 1, surface: floor },
    },
    player: { position: v(), look: (o: THREE.Vector3) => o.set(0, 0, -1), health: 100, maxHealth: 100, alive: true },
    weapons: {
      stats: { pump: { rpm: 160, mag: 2 }, smg: { rpm: 850 } },
      slots: [{ id: 'pump' }, { id: 'smg' }],
      active: 0,
    },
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
    heard.push({ name, at: at && { x: at.x, y: at.y, z: at.z }, s, t: delay })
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
const stage = (weapon: string, s: Events['weapon:reload']['stage']) =>
    ctx.bus.emit('weapon:reload', { weapon, seconds: 2, stage: s }),
  handle = (weapon: string, what: Events['weapon:handle']['what']) => ctx.bus.emit('weapon:handle', { weapon, what })
const names = () => heard.map(h => h.name),
  slot = (id: string, level?: number) => {
    ;(ctx.weapons as unknown as { slots: unknown[]; active: number }).slots = [{ id, level }]
  }

describe('a magazine', () => {
  it('that is carried away sounds as it always did', () => {
    for (const s of ['start', 'out', 'in', 'done'] as const) stage('smg', s)
    expect(names()).toEqual(['start.smg', 'out.smg', 'in.smg', 'done.smg'])
  })
  it('that flies is heard when it leaves, not once more at the end of the stage, and lands half a second later beside the player', () => {
    stage('smg', 'start')
    handle('smg', 'drop')
    expect(names()).toEqual(['start.smg', 'out.smg', 'magazine.stone'])
    const m = heard[2]
    expect(m.t).toBeCloseTo(0.5)
    expect(m.at!.y).toBeCloseTo(0)
    expect(m.at!.x).toBeLessThan(0)
    expect(Math.hypot(m.at!.x, m.at!.z)).toBeLessThan(1)
    heard = []
    stage('smg', 'out')
    expect(names()).toEqual([])
    stage('smg', 'in')
    stage('smg', 'rack')
    expect(names()).toEqual(['in.smg', 'rack.smg'])
  })
  it('is forgotten with the next reload', () => {
    stage('smg', 'start')
    handle('smg', 'drop')
    heard = []
    stage('smg', 'start')
    stage('smg', 'out')
    expect(names()).toEqual(['start.smg', 'out.smg'])
  })
  it('lands on what is there', () => {
    for (const [on, name] of [
      ['concrete', 'stone'],
      ['wood', 'wood'],
      ['metal', 'grate'],
      ['water', 'water'],
      ['brick', 'stone'],
      [null, 'stone'],
    ] as const) {
      floor = on
      heard = []
      handle('smg', 'drop')
      expect(names().at(-1)).toBe(`magazine.${name}`)
      run(1)
    }
    ctx.world.zoneAt = () => null
    floor = 'concrete'
    heard = []
    handle('smg', 'drop')
    expect(names().at(-1)).toBe('magazine.water')
  })
  it('sounds different on each floor, and never louder than the hands', () => {
    const low = (n: string) => {
      let sum = 0
      for (let i = 0; i < CUES[n].n; i++) {
        const {
            channels: [x],
            rate,
          } = bake(n, i),
          a = 1 - Math.exp((-2 * Math.PI * 600) / rate)
        let y = 0,
          l = 0,
          all = 0
        for (const s of x) {
          y += a * (s - y)
          l += y * y
          all += s * s
        }
        sum += l / all
      }
      return sum / CUES[n].n
    }
    expect(low('magazine.wood')).toBeGreaterThan(low('magazine.stone') * 3)
    for (const f of ['stone', 'wood', 'grate', 'water'])
      expect(CUES[`magazine.${f}`].level).toBeLessThan(CUES['out.smg'].level)
    // Between the first bounce and the second a grating still rings, and stone does not.
    const rings = (n: string) => {
      let sum = 0
      for (let i = 0; i < CUES[n].n; i++) {
        const {
          channels: [x],
          rate,
        } = bake(n, i)
        let first = 0,
          after = 0
        for (let k = 0; k < 0.075 * rate; k++)
          if (k < 0.02 * rate) first += x[k] * x[k]
          else if (k > 0.045 * rate) after += x[k] * x[k]
        sum += after / first
      }
      return sum / CUES[n].n
    }
    expect(rings('magazine.grate')).toBeGreaterThan(rings('magazine.stone') * 3)
  })
})
describe('the double barrel', () => {
  it('plays one soft flick per toss and waits for the shell to land', () => {
    handle('pump', 'spin')
    expect(names()).toEqual(['spin.pump'])
    expect(heard[0].t).toBe(0)
    run(0.18)
    stage('pump', 'in')
    run(0.54)
    handle('pump', 'spin')
    expect(names().filter(name => CUES[name].bus === 'gun')).toEqual(['spin.pump', 'in.pump', 'spin.pump'])
    const cue = CUES['spin.pump']
    expect(cue.loop).toBe(false)
    expect(cue.level).toBeLessThan(CUES['in.pump'].level)
    for (let i = 0; i < cue.n; i++) {
      const { channels, rate } = bake('spin.pump', i)
      expect(channels[0].length / rate).toBeLessThan(0.11)
    }
  })
  it('keeps the action shut through both shots and only extracts on opening', () => {
    for (let i = 0; i < 2; i++) {
      ctx.bus.emit('weapon:fire', { weapon: 'pump', origin: v(), dir: v(0, 0, -1), muzzle: v() })
      run(0.38)
    }
    expect(names().filter(n => n === 'crack.pump')).toHaveLength(2)
    expect(names().filter(n => n === 'action.pump' || n.startsWith('hull.'))).toEqual([])
    heard = []
    stage('pump', 'start')
    handle('pump', 'knock')
    handle('pump', 'drop')
    stage('pump', 'out')
    expect(names()).toEqual(['start.pump', 'knock.pump', 'action.pump', 'hull.stone', 'out.pump'])
    expect(heard[3].t).toBeCloseTo(0.5)
    heard = []
    stage('pump', 'in')
    run(0.72)
    stage('pump', 'in')
    handle('pump', 'throw')
    stage('pump', 'rack')
    stage('pump', 'done')
    expect(names().filter(n => n.endsWith('.pump'))).toEqual(['in.pump', 'in.pump', 'throw.pump', 'done.pump'])
  })
  it('seats only the shells that made it in, even after a swap and a fresh opening', () => {
    stage('pump', 'start')
    handle('pump', 'knock')
    handle('pump', 'drop')
    stage('pump', 'out')
    stage('pump', 'in')
    ctx.bus.emit('weapon:swap', { from: 'pump', to: 'smg' })
    run(2)
    expect(names().filter(n => n === 'in.pump' || n === 'throw.pump')).toEqual(['in.pump'])
    ctx.bus.emit('weapon:swap', { from: 'smg', to: 'pump' })
    heard = []
    stage('pump', 'start')
    handle('pump', 'knock')
    stage('pump', 'out')
    stage('pump', 'in')
    handle('pump', 'throw')
    stage('pump', 'rack')
    stage('pump', 'done')
    expect(names()).toEqual(['start.pump', 'knock.pump', 'out.pump', 'in.pump', 'throw.pump', 'done.pump'])
  })
})
describe('an overhauled gun', () => {
  it('gets its second knock, each gun its own', () => {
    const guns = ['carbine', 'smg', 'lmg', 'harpoon']
    for (const id of guns) {
      heard = []
      handle(id, 'knock')
      expect(names()).toEqual([`knock.${id}`])
    }
    // Not only by name: laid over each other, no two of them are the same.
    const like = (a: string, b: string) => {
      const x = bake(`knock.${a}`, 0).channels[0],
        y = bake(`knock.${b}`, 0).channels[0]
      let s = 0,
        p = 0,
        q = 0
      for (let i = 0; i < Math.min(x.length, y.length); i++) {
        s += x[i] * y[i]
        p += x[i] * x[i]
        q += y[i] * y[i]
      }
      return Math.abs(s) / Math.sqrt(p * q)
    }
    for (const a of guns) for (const b of guns) if (a < b) expect(like(a, b), `${a} and ${b}`).toBeLessThan(0.75)
  })
  it('that is thrown shut is heard then, and the double or the lever not once more after it', () => {
    for (const id of ['pump', 'lever']) {
      stage(id, 'start')
      stage(id, 'in')
      heard = []
      handle(id, 'throw')
      stage(id, 'rack')
      stage(id, 'done')
      expect(names()).toEqual([`throw.${id}`, `done.${id}`])
      heard = []
      stage(id, 'start')
      stage(id, 'rack')
      expect(names()).toEqual([`start.${id}`, `rack.${id}`])
    }
  })
  it('the flare gun shuts by hand until it is overhauled, and then with the throw that comes after', () => {
    slot('flare')
    stage('flare', 'start')
    stage('flare', 'rack')
    expect(names()).toContain('rack.flare')
    heard = []
    slot('flare', 1)
    stage('flare', 'start')
    stage('flare', 'rack')
    expect(names()).toEqual(['start.flare'])
    handle('flare', 'throw')
    expect(names().at(-1)).toBe('throw.flare')
  })
  it('turns around the finger, and a shot, another gun or a reload ends the sound of it', () => {
    for (const end of [
      () => ctx.bus.emit('weapon:fire', { weapon: 'sidearm', origin: v(), dir: v(0, 0, -1), muzzle: v(0, 1, -1) }),
      () => ctx.bus.emit('weapon:swap', { from: 'sidearm', to: 'smg' }),
      () => stage('sidearm', 'start'),
    ]) {
      heard = []
      handle('sidearm', 'spin')
      const s = heard[0].s!
      expect(s.name).toBe('spin')
      const stopped: unknown[] = [],
        stop = desk.mixer!.stop.bind(desk.mixer)
      desk.mixer!.stop = (x, over) => {
        stopped.push(x)
        stop(x, over)
      }
      end()
      expect(stopped).toContain(s)
      desk.mixer!.stop = stop
      run(1)
    }
  })
  it('makes no sound for what its gun does not have, and none for a gun nobody knows', () => {
    handle('lever', 'knock')
    handle('sidearm', 'throw')
    expect(names()).toEqual([])
    expect(() => handle('something new', 'drop')).not.toThrow()
  })
})
