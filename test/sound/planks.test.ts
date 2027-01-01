// The drowned at the planks: hands that close, a creak for each heave, and a crack that comes when the plank goes.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { bake } from '../../src/sound/bake.ts'
import { CUES } from '../../src/sound/cues.ts'
import type { Place } from '../../src/sound/mixer.ts'
import { Planks } from '../../src/sound/planks.ts'

const STEP = 1 / 60,
  v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** One at a window, whose plank lies along the wall, turned by yaw. off: how far the plank is off the wall, slide: how far the hand has gone along it. */
class Puller {
  state = 'window'
  on: [number, number] = [0, 0]
  off = 0
  slide = 0
  at = [v(), v()] as const
  turn = [new THREE.Quaternion(), new THREE.Quaternion()] as const
  away = false
  readonly id: number
  readonly x: number
  readonly yaw: number
  readonly z: number
  constructor(id: number, x = 0, yaw = 0, z = -4) {
    this.id = id
    this.x = x
    this.yaw = yaw
    this.z = z
  }
  grip() {
    if (this.away || !(this.on[0] + this.on[1])) return null
    const q = new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), this.yaw)
    for (const s of [0, 1]) {
      this.at[s]
        .set((s ? -0.16 : 0.16) + this.slide, 1.5 + this.off * 0.5, this.off * 0.866)
        .applyQuaternion(q)
        .add(v(this.x, 0, this.z))
      this.turn[s].copy(q)
    }
    return { on: this.on, at: this.at, turn: this.turn }
  }
}
let all: Puller[],
  heard: { name: string; at: Place; more: number; t: number }[],
  now: number,
  planks: Planks,
  grip: ((id: number) => ReturnType<Puller['grip']>) | undefined
beforeEach(() => {
  all = [new Puller(5)]
  heard = []
  now = 0
  grip = id => all.find(p => p.id === id)?.grip() ?? null
  const ctx = {
    zombies: {
      get list() {
        return all
      },
    },
    stations: {
      get grip() {
        return grip
      },
    },
  } as unknown as Ctx
  planks = new Planks(
    ctx,
    (name, at, more = 0) => {
      heard.push({ name, at: { x: at.x, y: at.y, z: at.z }, more, t: now })
    },
    at => Math.hypot(at.x, at.z),
  )
})
const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      now += STEP
      planks.step(STEP)
    }
  },
  names = () => heard.map(h => h.name.replace('plank.', '')),
  smooth = (u: number) => u * u * (3 - 2 * u)
/** Out by so many metres in a tenth of a second, and halfway back in the rest of 0.6 s, as a walker does. */
const heave = (by: number, p = all[0]) => {
  const from = p.off
  for (let i = 1; i <= 6; i++) {
    p.off = from + by * smooth(i / 6)
    step()
  }
  for (let i = 1; i <= 30; i++) {
    p.off = from + by * (1 - 0.5 * smooth(i / 30))
    step()
  }
}

describe('hands at a plank', () => {
  it('are heard when they arrive, once each, where they lie, the second one softer', () => {
    all[0].on = [0.5, 0]
    step(5)
    expect(heard).toEqual([])
    all[0].on = [1, 0]
    step(20)
    expect(names()).toEqual(['hand'])
    expect(heard[0].at.x).toBeCloseTo(0.16)
    expect(heard[0].at.y).toBeCloseTo(1.5)
    expect(heard[0].more).toBe(0)
    all[0].on = [1, 0.8]
    step(5)
    all[0].on = [1, 1]
    step(20)
    expect(names()).toEqual(['hand', 'hand'])
    expect(heard[1].at.x).toBeCloseTo(-0.16)
    expect(heard[1].more).toBeLessThan(0)
  })
  it('give a creak for every heave, at its start, and none while the plank eases back', () => {
    all[0].on = [1, 0]
    step(20)
    heard = []
    const from = now
    for (let i = 0; i < 4; i++) heave(0.06)
    expect(names().length).toBe(4)
    heard.forEach((h, i) => {
      expect(h.t - from - i * 0.6).toBeGreaterThan(0)
      expect(h.t - from - i * 0.6).toBeLessThan(0.07)
    })
  })
  it('make it worse from one to the next, until it splits, and begin anew with another plank', () => {
    const plank = () => {
      heard = []
      all[0].off = 0
      all[0].on = [1, 0]
      step(10)
      for (const by of [0.09, 0.09, 0.12, 0.06]) heave(by)
      all[0].on = [0, 0]
      step(20)
      return names()
    }
    expect(plank()).toEqual(['hand', 'creak.0', 'creak.1', 'creak.2', 'creak.2'])
    expect(plank()).toEqual(['hand', 'creak.0', 'creak.1', 'creak.2', 'creak.2'])
  })
  it('that only slide along the wood do not make it creak, at a window of any direction', () => {
    for (const yaw of [0, 1, 1.6, 4]) {
      all = [new Puller(20 + yaw * 10, 0, yaw)]
      all[0].on = [1, 0]
      step(10)
      heard = []
      for (let i = 1; i <= 6; i++) {
        all[0].slide = (0.1 * i) / 6
        step()
      }
      step(30)
      expect(names(), `${yaw}`).toEqual([])
      heave(0.06)
      expect(names().length).toBe(1)
    }
  })
  it('that hold still, let go, are shot or are gone make no sound', () => {
    const p = all[0]
    p.on = [1, 1]
    step(60)
    heard = []
    for (let i = 0; i < 60; i++) {
      p.off = 0.004 * Math.sin(i / 3)
      step()
    }
    expect(names()).toEqual([])
    p.on = [0.9, 0.9]
    heave(0.06)
    expect(names()).toEqual([])
    p.on = [1, 1]
    step(5)
    heard = []
    p.state = 'dying'
    heave(0.06)
    expect(names()).toEqual([])
    p.state = 'window'
    p.away = true
    heave(0.06)
    expect(names()).toEqual([])
    all = []
    step(5)
    expect(names()).toEqual([])
  })
  it('at two windows do not take each other for one, and those far off are not heard', () => {
    all = [new Puller(5), new Puller(9, 3), new Puller(11, 0, 0, -30)]
    for (const p of all) p.on = [1, 0]
    step(10)
    expect(names()).toEqual(['hand', 'hand'])
    heard = []
    heave(0.05, all[1])
    expect(heard.length).toBe(1)
    expect(heard[0].at.x).toBeCloseTo(3.16)
    heave(0.05, all[2])
    expect(heard.length).toBe(1)
    heave(0.1, all[1])
    heave(0.1, all[0])
    expect(names()).toEqual(['creak.0', 'creak.1', 'creak.0'])
  })
  it('a run that starts anew knows nothing of the last one, and nothing is heard or fails without a grip', () => {
    all[0].on = [1, 0]
    step(5)
    planks.reset()
    heard = []
    step()
    expect(names()).toEqual(['hand'])
    grip = undefined
    heard = []
    heave(0.1)
    expect(heard).toEqual([])
  })
  it('a hundred that come and go leave a place for the next one', () => {
    for (let i = 0; i < 100; i++) {
      all = Array.from({ length: 24 }, (_, k) => new Puller(100 + i * 24 + k))
      for (const p of all) p.on = [1, 0]
      heard = []
      step(3)
      expect(heard.length).toBe(24)
    }
  })
})
describe('the wood', () => {
  const loud = (name: string, i: number) => {
    const {
      channels: [x],
      rate,
    } = bake(name, i)
    let top = 0
    for (const s of x) top = Math.max(top, Math.abs(s))
    return x.findIndex(s => Math.abs(s) > top / 2) / rate
  }
  it('cracks as soon as a plank goes, and so does the last one', () => {
    for (const name of ['board.break', 'board.last'])
      for (let i = 0; i < CUES[name].n; i++) expect(loud(name, i), `${name} ${i}`).toBeLessThan(0.06)
  })
  it('creaks as long as a heave, and higher and more broken from one kind to the next', () => {
    const bright = [0, 1, 2].map(k => {
      let sum = 0
      for (let i = 0; i < 5; i++) {
        const {
          channels: [x],
          rate,
        } = bake(`plank.creak.${k}`, i)
        expect(x.length / rate).toBeGreaterThan(0.25)
        expect(x.length / rate).toBeLessThan(0.75)
        let a = 0,
          b = 0
        for (let n = 1; n < x.length; n++) {
          a += x[n] * x[n]
          b += (x[n] - x[n - 1]) ** 2
        }
        sum += (Math.sqrt(b / a) * rate) / 2 / Math.PI / 5
      }
      return sum
    })
    expect(bright[1]).toBeGreaterThan(bright[0] * 1.15)
    expect(bright[2]).toBeGreaterThan(bright[0] * 1.15)
  })
  it('sits below the plank that breaks, and the three creaks share three voices', () => {
    const at = CUES['board.break'].level
    expect(at - CUES['plank.hand'].level).toBeCloseTo(12, 0)
    for (const k of [0, 1, 2]) {
      const c = CUES[`plank.creak.${k}`]
      expect(at - c.level).toBeGreaterThanOrEqual(6)
      expect(at - c.level).toBeLessThanOrEqual(11)
      expect(c.kin).toBe('plank.creak')
      expect(c.max).toBe(3)
    }
  })
})
it('costs next to nothing with twenty-four at the windows', () => {
  all = Array.from({ length: 24 }, (_, k) => new Puller(k, (k % 6) * 2))
  for (const p of all) p.on = [1, 1]
  const views = all.map(p => p.grip()!)
  grip = id => views[id]
  step(60)
  const from = performance.now()
  for (let i = 0; i < 2000; i++) {
    for (const w of views) w.at[0].z += 0.0001
    planks.step(STEP)
  }
  expect((performance.now() - from) / 2000).toBeLessThan(0.1)
})
