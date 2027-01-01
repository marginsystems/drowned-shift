// Thunder belongs to its lightning: in a run it follows a stroke that one could see, and never comes without one.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { createBus } from '../../src/core/bus.ts'
import type { Ctx } from '../../src/contract.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'

const param = () => {
  const p = {
    value: 0,
    setValueAtTime() {},
    setTargetAtTime(v: number) {
      p.value = v
    },
    cancelScheduledValues() {},
    linearRampToValueAtTime() {},
  }
  return p
}
const node = (): Record<string, unknown> =>
  new Proxy({ connect: (to: unknown) => to, disconnect() {}, start() {}, stop() {} } as Record<string, unknown>, {
    get: (o, k: string) =>
      k in o
        ? o[k]
        : /^(gain|frequency|Q|playbackRate|threshold|knee|ratio|attack|release|position[XYZ]|pan|detune)$/.test(k)
          ? (o[k] = param())
          : undefined,
    set: (o, k: string, v) => {
      o[k] = v
      return true
    },
  })
const bank = {
    get: (name: string) =>
      CUES[name] &&
      Array.from({ length: CUES[name].n }, () => ({
        buffer: {
          duration: 5,
          sampleRate: 48000,
          numberOfChannels: 1,
          length: 10,
          getChannelData: () => new Float32Array(10),
        },
        gain: 1,
      })),
    start() {},
  } as unknown as Bank,
  v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
let ctx: Ctx,
  desk: Desk,
  card: Record<string, unknown> & { currentTime: number },
  heard: { name: string; more: number; far: number; hz: number; t: number }[]
beforeEach(() => {
  card = {
    currentTime: 0,
    sampleRate: 48000,
    destination: {},
    listener: Object.fromEntries(
      ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map(k => [
        k,
        { value: 0 },
      ]),
    ),
    createBuffer: (_: number, length: number, sampleRate: number) => ({
      length,
      sampleRate,
      duration: length / sampleRate,
      copyToChannel() {},
      getChannelData: () => new Float32Array(length),
    }),
  }
  for (const k of [
    'Gain',
    'DynamicsCompressor',
    'Convolver',
    'BiquadFilter',
    'Panner',
    'WaveShaper',
    'BufferSource',
    'StereoPanner',
  ])
    card['create' + k] = node
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(60, 20, 60)
  camera.updateMatrixWorld(true)
  ctx = {
    now: 0,
    bus: createBus(),
    camera,
    settings: { volume: 1, music: 0.6, muted: false },
    random: () => {
      throw new Error('sound drew from the simulation')
    },
    fx: { timeScale: 1, shot: null },
    world: { start: { zone: 'a' }, windows: [], zones: [], zoneAt: () => 'a', ray: () => null },
    zombies: { list: [] },
    rules: { left: 0, tide: 0, phase: 'slack', boards: new Map() },
    weapons: { stats: {} },
    player: {
      position: v(),
      health: 100,
      maxHealth: 100,
      alive: true,
      eye: (o: THREE.Vector3) => o.set(0, 1.65, 0),
      look: (o: THREE.Vector3) => o.set(0, 0, -1),
    },
  } as unknown as Ctx
  desk = createSound(ctx, { card: card as unknown as BaseAudioContext, bank })
  void desk.init()
  desk.wake()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  heard = []
  const m = desk.mixer!,
    play = m.play.bind(m)
  m.play = (name, at, more = 0, rate, delay, cut = 0) => {
    if (name === 'thunder' || name === 'clap')
      heard.push({ name, more, far: Math.hypot(at!.x - m.at.x, at!.z - m.at.z), hz: cut, t: card.currentTime })
    return play(name, at, more, rate, delay, cut)
  }
})
const F = 1 / 30,
  frame = () => {
    card.currentTime += F
    ctx.now += F
    desk.step(F)
    desk.frame(F, 0)
  },
  run = (sec: number) => {
    for (let i = 0; i < Math.round(sec / F); i++) frame()
  },
  strike = () => ctx.bus.emit('lightning', {})
/** A stroke every so many seconds. Gives back when each was. */
const storm = (sec: number, every: number) => {
  const at: number[] = []
  for (let t = 0; t < sec; t += every) {
    at.push(card.currentTime)
    strike()
    run(every)
  }
  return at
}

describe('thunder in a run', () => {
  it('never comes without a stroke', () => {
    run(400)
    expect(heard).toEqual([])
  })
  it('follows one, by a second or a few', () => {
    run(40)
    const at = storm(1800, 9)
    expect(heard.length).toBeGreaterThan(15)
    for (const h of heard) {
      const since = h.t - at.filter(t => t < h.t).at(-1)!
      expect(since).toBeGreaterThan(0.85)
      expect(since).toBeLessThan(3.9)
    }
  })
  it('stays rare, however often it flashes', () => {
    run(40)
    storm(1200, 4)
    expect(heard.length).toBeGreaterThan(10)
    heard.forEach((h, i) => {
      if (i) expect(h.t - heard[i - 1].t).toBeGreaterThan(25)
    })
  })
  it('is sooner, louder, nearer and brighter the closer the stroke was, and only then one hears it tear', () => {
    run(40)
    const at = storm(3600, 9),
      late = heard.map(h => ({ ...h, late: h.t - at.filter(t => t < h.t).at(-1)! })).sort((a, b) => a.late - b.late)
    for (let i = 1; i < late.length; i++)
      if (late[i].late - late[i - 1].late > 2 * F) {
        expect(late[i].more).toBeLessThan(late[i - 1].more)
        expect(late[i].hz).toBeLessThan(late[i - 1].hz)
        expect(late[i].far).toBeGreaterThan(late[i - 1].far)
      }
    expect(late[0].name).toBe('clap')
    expect(late.at(-1)!.name).toBe('thunder')
    expect(late.filter(h => h.name === 'clap').length).toBeLessThan(late.length / 2)
  })
  it('waits for the slow swell of those who want fewer flashes', () => {
    ctx.settings.fewerFlashes = true
    run(40)
    const at = storm(1800, 9)
    expect(heard.length).toBeGreaterThan(15)
    for (const h of heard) {
      const since = h.t - at.filter(t => t < h.t).at(-1)!
      expect(since).toBeGreaterThan(1.95)
      expect(since).toBeLessThan(5)
    }
  })
  it('does not break the silence before a tide, and comes with a later stroke', () => {
    run(40)
    strike()
    desk.air!.hush = desk.air!.hushTo = 1
    run(6)
    expect(heard).toEqual([])
    desk.air!.hush = desk.air!.hushTo = 0
    run(6)
    expect(heard).toEqual([])
    strike()
    run(6)
    expect(heard.length).toBe(1)
  })
  it('is forgotten with the run', () => {
    run(40)
    strike()
    run(0.3)
    ctx.bus.emit('run:start', { seed: 2 })
    run(20)
    expect(heard).toEqual([])
  })
  it('has its first stroke heard after 25 s, however lately it has rolled in the menu', () => {
    for (let n = 0; n < 6; n++) {
      ctx.bus.emit('screen', { screen: 'menu', from: 'play' })
      heard = []
      while (!heard.length) run(1)
      ctx.bus.emit('run:start', { seed: 2 })
      ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
      heard = []
      run(20)
      strike()
      run(5)
      expect(heard).toEqual([])
      run(1)
      strike()
      run(5)
      expect(heard.length).toBe(1)
    }
  })
  it('rolls by itself in the menu, where nobody takes a step and there is no lightning', () => {
    ctx.bus.emit('screen', { screen: 'menu', from: 'play' })
    run(300)
    expect(heard.length).toBeGreaterThan(1)
    expect(heard.every(h => h.name === 'thunder')).toBe(true)
  })
})
describe('thunder in the opening shot', () => {
  const shot = (from: number, to: number, stroke: number) => {
    for (let k = from; k < to; k += F / 5) {
      ctx.fx.shot = { kind: 'opening', seconds: 5, k }
      if (k >= stroke && k - F / 5 < stroke) {
        strike()
        struck = card.currentTime
      }
      desk.frame(F, 0)
      card.currentTime += F
    }
  }
  let struck = 0
  it('comes half a second after the stroke, once', () => {
    shot(0, 0.9, 0.12)
    expect(heard.map(h => h.name)).toEqual(['clap'])
    expect(heard[0].t - struck).toBeGreaterThan(0.4)
    expect(heard[0].t - struck).toBeLessThan(0.5)
  })
  it('comes later with fewer flashes, and not at all without a stroke', () => {
    ctx.settings.fewerFlashes = true
    shot(0, 0.9, 0.12)
    expect(heard[0].t - struck).toBeGreaterThan(1)
    expect(heard[0].t - struck).toBeLessThan(1.1)
    ctx.fx.shot = null
    run(1)
    heard = []
    shot(0, 0.9, 2)
    expect(heard).toEqual([])
  })
  it('is heard once, also when it flashes twice', () => {
    run(40)
    shot(0, 0.5, 0.12)
    strike()
    shot(0.5, 0.9, 2)
    ctx.fx.shot = null
    run(20)
    expect(heard.map(h => h.name)).toEqual(['clap'])
  })
  it('does not follow into the run when somebody presses a key right after it', () => {
    run(40)
    shot(0, 0.25, 0.12)
    expect(heard.length).toBe(1)
    ctx.fx.shot = null
    run(20)
    expect(heard.length).toBe(1)
  })
  it('leaves no roll for the run after it, nor for the next shot', () => {
    shot(0, 0.15, 0.12)
    ctx.fx.shot = null
    run(20)
    expect(heard).toEqual([])
    shot(0, 0.9, 2)
    expect(heard).toEqual([])
  })
})
