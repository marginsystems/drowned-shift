// The engine of the saw against a sound card that only takes notes: it runs while the motor does, it follows the trigger, and slow motion, the pause and the end of a run reach it.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, Motor } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import type { Strip } from '../../src/sound/mixer.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'

interface Param {
  value: number
  [k: string]: unknown
}
interface Note {
  kind: string
  stopped?: number
  started?: number
  loop?: boolean
  playbackRate: Param
  [k: string]: unknown
}
const made: Note[] = [],
  param = (): Param => {
    const p: Param = {
      value: 0,
      setValueAtTime(v: number) {
        p.value = v
      },
      setTargetAtTime(v: number) {
        p.value = v
      },
      linearRampToValueAtTime(v: number) {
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
    const n: Note = {
      kind,
      connect: (to: unknown) => to,
      disconnect() {},
      start(t: number) {
        n.started = t
      },
      stop(t: number) {
        n.stopped = t
      },
      playbackRate: param(),
    }
    for (const k of [
      'gain',
      'frequency',
      'Q',
      'threshold',
      'ratio',
      'knee',
      'attack',
      'release',
      'positionX',
      'positionY',
      'positionZ',
    ])
      n[k] = param()
    made.push(n)
    return n
  }
const bank = {
    get: (name: string) =>
      CUES[name] &&
      Array.from({ length: CUES[name].n }, () => ({ buffer: { duration: 1, sampleRate: 48000 }, gain: 1 })),
    start() {},
  } as unknown as Bank,
  v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
let ctx: Ctx, desk: Desk, card: Card, motor: Motor, said: string[]
beforeEach(() => {
  made.length = 0
  said = []
  card = new Card()
  motor = { weapon: 'saw', on: false, rev: 0, load: 0, starts: 0 }
  ctx = {
    bus: createBus(),
    camera: new THREE.PerspectiveCamera(),
    settings: { volume: 1, music: 0.6, muted: false },
    random: () => {
      throw new Error('sound drew from the simulation')
    },
    world: { start: { zone: 'a' }, windows: [], zones: [], zoneAt: () => 'a', ray: () => null, tideLevel: 0 },
    zombies: { list: [], alive: 0 },
    player: {
      position: v(),
      velocity: v(),
      yaw: 0,
      health: 100,
      maxHealth: 100,
      alive: true,
      eye: (o: THREE.Vector3) => o,
    },
    rules: { tide: 1, phase: 'slack', buffs: new Map(), boards: new Map() },
    weapons: {
      motor,
      stats: { machete: { kind: 'melee' }, saw: { kind: 'melee', fuel: true }, lmg: { kind: 'lmg' } },
      slots: [null, null],
      active: 0,
      reloading: 0,
    },
    fx: { timeScale: 1 },
  } as unknown as Ctx
  desk = createSound(ctx, { card: card as unknown as BaseAudioContext, bank })
  void desk.init()
  desk.wake()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const play = desk.mixer!.play.bind(desk.mixer!)
  desk.mixer!.play = (name, ...a) => {
    said.push(name)
    return play(name, ...a)
  }
})
const run = (sec: number) => {
  for (let i = 0; i < sec * 60; i++) {
    card.currentTime += 1 / 60
    desk.step(1 / 60)
    desk.frame(1 / 60, 0)
  }
}
const loops = () =>
    (desk.mixer as unknown as { flats: Strip[] }).flats
      .filter(s => s.src && s.name.startsWith('saw.') && s.until === Infinity)
      .map(s => s.name)
      .sort(),
  strip = (name: string) => (desk.mixer as unknown as { flats: Strip[] }).flats.find(s => s.name === name && s.src)!
const go = (o: Partial<Motor>) => Object.assign(motor, o)

describe('the engine of the saw', () => {
  it('catches once with its start, idles, howls with the trigger, chews in somebody and dies with one last turn', () => {
    run(1)
    expect(said.filter(n => n.startsWith('saw'))).toEqual([])
    go({ on: true, starts: 1 })
    run(1)
    expect(said.filter(n => n === 'saw.start')).toHaveLength(1)
    expect(loops()).toEqual(['saw.idle'])
    const idle = strip('saw.idle').gain.gain.value
    expect(idle).toBeGreaterThan(0.3)
    go({ rev: 1 })
    run(1)
    expect(loops()).toContain('saw.run')
    expect(strip('saw.run').gain.gain.value).toBeGreaterThan(0.5)
    expect(strip('saw.idle').gain.gain.value).toBeLessThan(0.05)
    const free = (strip('saw.run').src as unknown as Note).playbackRate.value
    go({ load: 1 })
    run(0.5)
    expect((strip('saw.run').src as unknown as Note).playbackRate.value, 'it has it hard').toBeLessThan(free * 0.9)
    expect(strip('saw.chew').gain.gain.value).toBeGreaterThan(0.5)
    go({ on: false, rev: 0, load: 0 })
    run(1)
    expect(loops()).toEqual([])
    expect(said.filter(n => n === 'saw.stop')).toHaveLength(1)
  })
  it('says nothing of a start when it was running already, and starts again after it stood', () => {
    go({ on: true, starts: 1 })
    run(1)
    go({ on: false })
    run(1)
    go({ on: true, starts: 2 })
    run(1)
    expect(said.filter(n => n === 'saw.start')).toHaveLength(2)
  })
  it('turns slower in slow motion, also when it only starts to run there', () => {
    go({ on: true, starts: 1, rev: 1 })
    run(1)
    const rate = () => (strip('saw.run').src as unknown as Note).playbackRate.value,
      was = rate()
    ;(ctx.fx as { timeScale: number }).timeScale = 0.3
    run(1)
    expect(rate()).toBeLessThan(was * 0.85)
    go({ rev: 0.8 })
    run(0.5)
    expect(rate()).toBeLessThan(was * 0.85)
    ;(ctx.fx as { timeScale: number }).timeScale = 1
    go({ rev: 1 })
    run(1)
    expect(rate()).toBeCloseTo(was, 1)
  })
  it('is behind the gate in the pause, and gone when the run is over', () => {
    go({ on: true, starts: 1, rev: 1 })
    run(1)
    ctx.bus.emit('screen', { screen: 'pause', from: 'play' })
    expect(desk.mixer!.gate.gain.value).toBe(0)
    ctx.bus.emit('screen', { screen: 'play', from: 'pause' })
    run(0.5)
    expect(desk.mixer!.gate.gain.value).toBe(1)
    expect(loops()).toContain('saw.run')
    ctx.bus.emit('screen', { screen: 'over', from: 'play' })
    go({ on: false })
    run(1)
    expect(loops()).toEqual([])
  })
  it('makes no new nodes but its own sources, and never too many', () => {
    go({ on: true, starts: 1 })
    run(1)
    go({ rev: 1, load: 1 })
    run(1)
    const nodes = made.filter(n => n.kind !== 'BufferSource').length
    for (let i = 0; i < 600; i++) {
      go({ rev: i % 60 < 30 ? 1 : 0, load: i % 20 < 10 ? 1 : 0 })
      if (i % 6 === 0)
        ctx.bus.emit('zombie:hit', {
          id: 1,
          part: 'torso',
          damage: 60,
          point: v(0, 1, -1),
          dir: v(0, 0, -1),
          weapon: 'saw',
          lethal: false,
        })
      run(1 / 60)
      expect(desk.mixer!.voices).toBeLessThanOrEqual(44)
    }
    expect(made.filter(n => n.kind !== 'BufferSource')).toHaveLength(nodes)
    expect(loops().length).toBeLessThanOrEqual(4)
  })
})
describe('the machete', () => {
  it('has a sound for a blow, for a harder one, for what it goes through and for what stops it', () => {
    const last = (f: () => void) => {
        said.length = 0
        f()
        return said.filter(n => n.startsWith('blade'))
      },
      hit = (part: 'head' | 'torso', lethal: boolean) =>
        ctx.bus.emit('zombie:hit', {
          id: 1,
          part,
          damage: 170,
          point: v(0, 1, -1),
          dir: v(0, 0, -1),
          weapon: 'machete',
          lethal,
        })
    expect(last(() => ctx.bus.emit('weapon:swing', { weapon: 'machete', heavy: false, side: 1 }))).toEqual([
      'blade.swing',
    ])
    run(1)
    expect(last(() => ctx.bus.emit('weapon:swing', { weapon: 'machete', heavy: true, side: 1 }))).toEqual([
      'blade.hard',
    ])
    run(1)
    expect(last(() => hit('torso', false))).toEqual(['blade.cut'])
    run(1)
    expect(last(() => hit('head', true))).toEqual(['blade.deep'])
    run(1)
    expect(
      last(() =>
        ctx.bus.emit('weapon:impact', { point: v(0, 1, -1), normal: v(0, 0, 1), surface: 'metal', weapon: 'machete' }),
      ),
    ).toEqual(['blade.clang'])
    run(1)
    expect(
      last(() =>
        ctx.bus.emit('weapon:impact', { point: v(0, 1, -1), normal: v(0, 0, 1), surface: 'wood', weapon: 'machete' }),
      ),
    ).toEqual([])
  })
})
