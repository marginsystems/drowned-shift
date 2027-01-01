// The empty case: where it comes down, when, and on what. And the bolt that gets caught.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, Hit, Surface } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { bake } from '../../src/sound/bake.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { Cases } from '../../src/sound/cases.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'
import { FLOORS } from '../../src/sound/make/dead.ts'
import { JAMS, QUICK, RACK } from '../../src/sound/make/guns.ts'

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
    const n: Record<string, unknown> = { kind, connect: (to: unknown) => to, disconnect() {}, start() {}, stop() {} }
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

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
type Heard = { name: string; x: number; y: number; z: number; delay: number }

describe('an empty case', () => {
  let floor: Surface | null, wall: number, rays: number, heard: Heard[]
  const velocity = v()
  const hit = (point: THREE.Vector3, distance: number, surface: Surface): Hit =>
    ({ point, distance, surface, normal: v(0, 1, 0) }) as Hit
  const world = {
    ray(from: THREE.Vector3, dir: THREE.Vector3, max: number) {
      rays++
      if (dir.y < -0.5) return floor === null ? null : hit(v(from.x, 0, from.z), from.y, floor)
      return wall < max ? hit(from.clone().addScaledVector(dir, wall), wall, 'brick') : null
    },
  }
  const cases = new Cases(
    { world, player: { velocity } } as unknown as Ctx,
    s => (s === 'metal' ? 'grate' : s === 'wood' || s === 'water' ? s : 'stone'),
    (name, at, _more, _rate, delay = 0) => {
      heard.push({ name, x: at.x, y: at.y, z: at.z, delay })
      return null
    },
  )
  beforeEach(() => {
    floor = 'concrete'
    wall = 99
    rays = 0
    heard = []
    velocity.set(0, 0, 0)
  })

  it('comes down at the right hand, on the floor, after the time that it falls', () => {
    cases.fly('sidearm', v(0, 1.5, 0), v(0, 0, -1))
    const [h] = heard
    expect(h.name).toBe('case.stone')
    expect(h.y).toBe(0)
    expect(h.x).toBeGreaterThan(1)
    expect(h.x).toBeLessThan(1.8)
    expect(Math.abs(h.z)).toBeLessThan(1e-6)
    expect(h.delay).toBeGreaterThan(0.6)
    expect(h.delay).toBeLessThan(0.85)
    expect(rays).toBe(2)
    cases.fly('sidearm', v(0, 1.5, 0), v(1, 0, 0))
    expect(heard[1].z).toBeGreaterThan(1)
  })
  it('lands sooner on a table, and is carried along by somebody who runs', () => {
    cases.fly('smg', v(0, 1.5, 0), v(0, 0, -1))
    cases.fly('smg', v(0, 0.6, 0), v(0, 0, -1))
    expect(heard[1].delay).toBeLessThan(heard[0].delay - 0.1)
    velocity.set(0, 0, -5)
    cases.fly('smg', v(0, 1.5, 0), v(0, 0, -1))
    expect(heard[2].z).toBeLessThan(-3)
  })
  it('does not fly through a wall, and says nothing where there is no floor', () => {
    wall = 0.5
    cases.fly('lmg', v(0, 1.5, 0), v(0, 0, -1))
    expect(heard[0].x).toBeCloseTo(0.4, 5)
    floor = null
    cases.fly('lmg', v(0, 1.5, 0), v(0, 0, -1))
    expect(heard).toHaveLength(1)
  })
  it('tells what it falls on, and what it is', () => {
    for (const [s, name] of [
      ['concrete', 'stone'],
      ['metal', 'grate'],
      ['wood', 'wood'],
      ['water', 'water'],
    ] as const) {
      floor = s
      for (const [gun, kind] of [
        ['carbine', 'case'],
        ['pump', 'hull'],
      ] as const) {
        cases.fly(gun, v(0, 1.5, 0), v(0, 0, -1))
        expect(heard.at(-1)!.name).toBe(`${kind}.${name}`)
        expect(CUES[`${kind}.${name}`]).toBeDefined()
      }
    }
    const n = heard.length
    cases.fly('harpoon', v(0, 1.5, 0), v(0, 0, -1))
    cases.fly('flare', v(0, 1.5, 0), v(0, 0, -1))
    expect(heard).toHaveLength(n)
  })
  it('rings on stone and metal, not on wood, and plops in water; a hull is duller', () => {
    const all = Object.fromEntries(
      ['case', 'hull'].flatMap(k =>
        FLOORS.map(f => {
          const b = bake(`${k}.${f}`, 0),
            x = b.channels[0],
            total = x.reduce((s, y) => s + y * y, 0)
          let sum = 0,
            long = 0
          while (sum < total * 0.97) {
            sum += x[long] ** 2
            long++
          }
          let edge = 0
          for (let j = 1; j < x.length; j++) edge += (x[j] - x[j - 1]) ** 2
          return [`${k}.${f}`, { bright: 10 * Math.log10(edge / total), long: long / b.rate }]
        }),
      ),
    )
    expect(all['case.stone'].bright).toBeGreaterThan(all['case.wood'].bright + 3)
    expect(all['case.stone'].bright).toBeGreaterThan(all['case.grate'].bright + 3)
    expect(all['case.stone'].bright).toBeGreaterThan(all['hull.stone'].bright + 3)
    expect(all['case.stone'].bright).toBeGreaterThan(all['case.water'].bright + 3)
    expect(all['case.wood'].long).toBeLessThan(all['case.stone'].long)
  })
})

describe('a gun that jams', () => {
  let ctx: Ctx, desk: Desk, heard: [string, number][], cut: string[], perks: Set<string>
  const bank = {
    get: (name: string) =>
      CUES[name] &&
      Array.from({ length: CUES[name].n }, () => ({ buffer: { duration: 1, sampleRate: 48000 }, gain: 1 })),
    start() {},
  } as unknown as Bank
  beforeEach(() => {
    const card = new Card()
    perks = new Set()
    ctx = {
      bus: createBus(),
      camera: new THREE.PerspectiveCamera(),
      settings: { volume: 1, music: 0.6, muted: false },
      random: () => {
        throw new Error('sound drew from the simulation')
      },
      world: { start: { zone: 'a' }, windows: [], zones: [], zoneAt: () => 'a', ray: () => null },
      player: { position: v(), velocity: v(), health: 100, maxHealth: 100, alive: true },
      weapons: { stats: { smg: { rpm: 600 }, lmg: { rpm: 500 }, sidearm: { rpm: 300 }, carbine: { rpm: 300 } } },
      zombies: { list: [] },
      fx: { shot: null },
      rules: { left: 5, boards: new Map(), perks },
    } as unknown as Ctx
    desk = createSound(ctx, { card: card as unknown as BaseAudioContext, bank })
    void desk.init()
    desk.wake()
    ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
    heard = []
    cut = []
    const m = desk.mixer!,
      play = m.play.bind(m),
      stop = m.stop.bind(m)
    m.play = (name, at, more = 0, rate = 1, delay = 0, ...a) => {
      heard.push([name, delay])
      return play(name, at, more, rate, delay, ...a)
    }
    m.stop = (s, over) => {
      if (s) cut.push(s.name)
      stop(s, over)
    }
    run = (sec: number) => {
      for (let i = 0; i < sec * 60; i++) {
        card.currentTime += 1 / 60
        desk.step(1 / 60)
        desk.frame(1 / 60, 0)
      }
    }
  })
  let run: (sec: number) => void
  const fire = (weapon: (typeof JAMS)[number]) =>
      ctx.bus.emit('weapon:fire', { weapon, origin: v(), dir: v(0, 0, -1), muzzle: v() }),
    jam = (weapon: (typeof JAMS)[number], what: 'stops' | 'racks' | 'clears') =>
      ctx.bus.emit('weapon:jam', { weapon, what }),
    of = (re: RegExp) => heard.map(([n]) => n).filter(n => re.test(n))

  it('is caught instead of closing, clicks, and is torn back and let go', () => {
    for (const id of JAMS) {
      heard = []
      cut = []
      fire(id)
      jam(id, 'stops')
      expect(cut).toEqual([`action.${id}`])
      expect(of(/^jam/)).toEqual([`jam.stops.${id}`])
      run(1)
      expect(of(/^action/), 'the bolt never closes').toHaveLength(1)
      ctx.bus.emit('weapon:dry', { weapon: id })
      expect(of(/^dry/)).toEqual([`dry.${id}`])
      jam(id, 'racks')
      jam(id, 'clears')
      expect(of(/^jam/)).toEqual([`jam.stops.${id}`, `jam.back.${id}`, `jam.home.${id}`])
    }
  })
  it('at the end of a burst the bolt stays silent as well, and the next burst closes again', () => {
    for (let i = 0; i < 4; i++) {
      fire('smg')
      run(0.1)
    }
    jam('smg', 'stops')
    heard = []
    run(1)
    expect(of(/^action/)).toEqual([])
    jam('smg', 'racks')
    jam('smg', 'clears')
    for (let i = 0; i < 4; i++) {
      fire('smg')
      run(0.1)
    }
    heard = []
    run(1)
    expect(of(/^action/)).toEqual(['action.smg'])
  })
  it('with nobody at the bolt there is nothing to hear when it is cleared', () => {
    fire('lmg')
    jam('lmg', 'stops')
    jam('lmg', 'clears')
    expect(of(/^jam/)).toEqual(['jam.stops.lmg'])
  })
  it('the bolt is heard right back when it is, also with quick hands', () => {
    for (const id of JAMS) {
      const {
          channels: [x],
          rate,
        } = bake(`jam.back.${id}`, 0),
        w = Math.round(rate * 0.004)
      let sum = 0,
        most = 0,
        at = 0
      for (let k = 0; k < x.length; k++) {
        sum += x[k] ** 2 - (k >= w ? x[k - w] ** 2 : 0)
        if (sum > most) {
          most = sum
          at = k / rate
        }
      }
      for (const quick of [false, true]) {
        if (quick) perks.add('quickhands')
        else perks.clear()
        heard = []
        jam(id, 'racks')
        expect(heard[0][1] + at, `${id} ${quick}`).toBeGreaterThan(RACK[id] / (quick ? QUICK : 1) - 0.015)
        expect(heard[0][1] + at).toBeLessThan(RACK[id] / (quick ? QUICK : 1) + 0.02)
      }
    }
  })
})
