// The opening shot by ear: out in the storm first, in the hall at its end, and in the hall at once when a press ends it.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { createBus } from '../../src/core/bus.ts'
import type { Ctx } from '../../src/contract.ts'
import { HERE, HOME, OUTSIDE } from '../../src/sound/air.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'
import type { Strip } from '../../src/sound/mixer.ts'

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
  heard: { name: string; more: number }[],
  stopped: string[]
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
  stopped = []
  const m = desk.mixer!,
    play = m.play.bind(m),
    stop = m.stop.bind(m)
  m.play = (name, at, more = 0, ...a) => {
    heard.push({ name, more })
    return play(name, at, more, ...a)
  }
  m.stop = (s, over) => {
    if (s?.name === 'horn' || s?.name === 'clap') stopped.push(`${s.name} ${over}`)
    stop(s, over)
  }
})
const F = 1 / 60,
  frame = () => {
    card.currentTime += F
    ctx.now += F
    desk.step(F)
    desk.frame(F, 0)
  },
  run = (sec: number) => {
    for (let i = 0; i < Math.round(sec / F); i++) frame()
  }
/** The shot from one place in it to another, at so many pictures a second. */
/** Where the stroke of lightning is, see FIRST_STROKE of the world. */
const STROKE = 0.12,
  strike = () => ctx.bus.emit('lightning', {})
const shot = (from: number, to: number, kind = 'opening', each = F / 5) => {
    for (let k = from; k < to; k += each) {
      ctx.fx.shot = { kind, seconds: 5, k }
      if (kind === 'opening' && k >= STROKE && k - each < STROKE) strike()
      frame()
    }
  },
  over = () => {
    ctx.fx.shot = null
  }
const line = (id: string) =>
    (desk.air as unknown as { lines: Map<string, { was: number; hz: number }> }).lines.get(id)!,
  hall = () => (desk.mixer as unknown as { hall: string }).hall,
  said = (n: string) => heard.filter(h => h.name === n)
const BEDS = ['sea', 'wind', 'rain', 'roof', 'lamps', 'boiler', 'frost'] as const,
  inside = () => {
    const l = BEDS.map(id => line(id).was)
    expect(l[4], 'lamps').toBeGreaterThan(HERE.floor.lamps[0] * 0.8)
    expect(l[3], 'roof').toBeGreaterThan(0.1)
    expect(l[0], 'sea').toBeLessThan(HERE.floor.sea[0] * 1.05)
    expect(line('sea').hz).toBeLessThan(HERE.floor.sea[1] * 1.1)
    expect(hall()).toBe('floor')
  }

describe('the opening shot', () => {
  it('is out in the storm at once, without a lamp or a roof, and in the open air', () => {
    run(1)
    inside()
    shot(0, 0.05)
    expect(line('sea').was).toBeGreaterThan(HERE.floor.sea[0] * 2.5)
    expect(line('sea').hz).toBeGreaterThan(9000)
    for (const id of ['lamps', 'roof', 'boiler'] as const) expect(line(id).was, id).toBeLessThan(0.03)
    expect(hall()).toBe('slip')
  })
  it('ends in the hall as it always sounds, so that nothing jumps when it is over', () => {
    run(1)
    shot(0, 1)
    inside()
    const was = BEDS.map(id => line(id).was)
    over()
    run(0.3)
    BEDS.forEach((id, i) => {
      if (id !== 'wind') expect(Math.abs(line(id).was - was[i]), id).toBeLessThan(0.08)
    })
  })
  it('closes the storm first and lights the lamps last, never by a step', () => {
    run(1)
    shot(0, 0.6)
    let sea = line('sea').was,
      lamps = line('lamps').was
    const most = (sea * F) / 0.06
    for (let k = 0.6; k < 1; k += F / 5) {
      shot(k, k + F / 10)
      expect(Math.abs(line('sea').was - sea)).toBeLessThan(most * 2.5)
      sea = line('sea').was
      lamps = line('lamps').was
      if (k < 0.68) expect(lamps).toBeLessThan(0.02)
    }
  })
  it('is in the lee of the building along the windows, and in the hall with the cut of the camera', () => {
    run(1)
    shot(0, 0.38)
    const sea = line('sea').was,
      hz = line('sea').hz
    shot(0.38, 0.6)
    const lee = line('sea').was,
      dull = line('sea').hz
    expect(lee).toBeLessThan(sea * 0.7)
    expect(lee).toBeGreaterThan(HERE.floor.sea[0] * 1.3)
    expect(dull).toBeLessThan(hz)
    expect(line('lamps').was).toBeLessThan(0.02)
    shot(0.6, 0.75)
    for (const id of ['sea', 'rain', 'roof'] as const)
      expect(Math.abs(line(id).was - HERE.floor[id][0]), id).toBeLessThan(0.25 * HERE.floor[id][0] + 0.1)
    expect(hall()).toBe('floor')
    shot(0.75, 0.84)
    inside()
  })
  it('hears the horn through the wall after the cut, and it goes on', () => {
    run(1)
    shot(0, 0.69)
    const horn = (desk.mixer as unknown as { spots: Strip[] }).spots.find(s => s.name === 'horn')!
    expect(horn.low.frequency.value).toBeGreaterThan(10000)
    shot(0.69, 0.72)
    expect(horn.low.frequency.value).toBe(700)
    expect(horn.name).toBe('horn')
    expect(stopped).toEqual([])
  })
  it('has the thunder of its stroke and the horn once each, also when frames are missing, and the horn is softer than that of a tide', () => {
    run(1)
    shot(0, 1, 'opening', 0.21)
    over()
    run(0.2)
    expect(said('clap').length).toBe(1)
    expect(said('horn')).toEqual([{ name: 'horn', more: -6 }])
    ctx.bus.emit('tide:start', { tide: 1, total: 6 })
    expect(said('horn')[1].more).toBe(0)
  })
  for (const k of [0.1, 0.15, 0.25, 0.5, 0.8, 0.94, 0.97, 0.99])
    it(`is in the hall 0.3 s after a press at ${k}, and thunder and horn are gone`, () => {
      run(1)
      shot(0, k)
      over()
      run(0.3)
      inside()
      expect(stopped).toEqual(k > 0.3 ? ['clap 0.2', 'horn 0.2'] : k > 0.22 ? ['clap 0.2'] : [])
      run(2)
      expect(said('clap').length).toBe(k > 0.22 ? 1 : 0)
    })
  it('lets the horn ring out when it has come to its end, at any number of pictures a second', () => {
    for (const fps of [240, 60, 24]) {
      ctx.bus.emit('run:start', { seed: 1 })
      run(1)
      stopped = []
      for (let k = 0; k < 1; k += 1 / fps / 5) {
        ctx.fx.shot = { kind: 'opening', seconds: 5, k }
        if (k >= STROKE && k - 1 / fps / 5 < STROKE) strike()
        card.currentTime += 1 / fps
        desk.frame(1 / fps, 0)
      }
      over()
      desk.frame(1 / fps, 0)
      expect(stopped, `${fps}`).toEqual(['clap 1.4', 'horn 1.4'])
    }
  })
  it('tells a press from the end to the picture, also on a slow machine', () => {
    for (const fps of [144, 60, 24, 12])
      for (const left of [1.1, 1.3, 2, 5]) {
        ctx.bus.emit('run:start', { seed: 1 })
        run(1)
        stopped = []
        for (const k of [0.1, 0.4, 1 - left / fps / 5]) {
          ctx.fx.shot = { kind: 'opening', seconds: 5, k }
          if (k === 0.4) strike()
          if (k >= STROKE && k - 1 / fps / 5 < STROKE) strike()
          card.currentTime += 1 / fps
          desk.frame(1 / fps, 0)
        }
        over()
        desk.frame(1 / fps, 0)
        expect(stopped, `${left} pictures left at ${fps}`).toEqual(['clap 0.2', 'horn 0.2'])
      }
  })
  it('needs no step of the simulation: fx plays it before the run, with a clock that comes up to 0', () => {
    ctx.bus.emit('run:start', { seed: 1 })
    heard = []
    const still = (now: number) => {
        card.currentTime += F
        ;(ctx as { now: number }).now = now
        ctx.fx.shot = now < 0 ? { kind: 'opening', seconds: 5, k: 1 + now / 5 } : null
        if (now >= -4.4 && now - F < -4.4) strike()
        desk.frame(F, 0)
      },
      first = -5
    let now = first
    for (; now < -4; now += F) still(now)
    const sea = line('sea').was
    expect(sea).toBeGreaterThan(HERE.floor.sea[0] * 3)
    for (; now < -0.9; now += F) still(now)
    inside()
    stopped = []
    for (; now < 0; now += F) still(now)
    still(0)
    expect(heard.filter(h => /^(thunder|clap|horn)$/.test(h.name)).map(h => h.name)).toEqual(['clap', 'horn'])
    expect(stopped).toEqual(['clap 1.4', 'horn 1.4'])
  })
  it('has nothing of the rooms in it, no buoy and no groaning, and makes up for none of it afterwards', () => {
    run(1)
    heard = []
    for (let i = 0; i < 12; i++) shot(0, 0.8)
    const own = Object.values(HOME)
      .flat()
      .map(h => h[0])
      .concat('buoy', 'groan', 'swash')
    expect(heard.filter(h => own.includes(h.name))).toEqual([])
    over()
    run(0.5)
    expect(heard.filter(h => own.includes(h.name)).length).toBeLessThan(3)
  })
  it('another shot changes nothing, and neither does a run without one', () => {
    run(1)
    shot(0, 1, 'last')
    inside()
    over()
    run(5)
    inside()
    expect(said('horn')).toEqual([])
  })
  it('does not go on in the menu, nor in the next run', () => {
    run(1)
    shot(0, 0.5)
    over()
    ctx.bus.emit('screen', { screen: 'menu', from: 'play' })
    expect(stopped.length).toBeGreaterThan(1)
    run(1)
    inside()
    ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
    heard = []
    shot(0, 0.4)
    expect(said('horn').length).toBe(1)
  })
  it('OUTSIDE has a value for each bed', () => {
    for (const id of BEDS) expect(OUTSIDE[id].length).toBe(2)
  })
})
