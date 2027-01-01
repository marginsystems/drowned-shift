import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx } from '../../src/contract.ts'
import { createLamps, FIRST_STROKE } from '../../src/world/lamps.ts'
import { ZONES } from '../../src/world/layout.ts'

/** Plays so many seconds at a height of the tide, with a new tide every 40 s, and gives back the most changes that the light of one
 *  room and of the sky make in any one second. A change is one that a pale wall could show: by an eighth of the full light. */
function changes(seconds: number, tide: number, calm: boolean, age = 0) {
  const heard: (() => void)[] = [],
    power = ZONES.map(() => new THREE.Vector3(1, 1, 1)),
    ctx = {
      now: 0,
      quality: 'high',
      settings: { fewerFlashes: calm },
      camera: new THREE.PerspectiveCamera(),
      bus: {
        on: (n: string, f: () => void) => {
          if (n === 'tide:start') heard.push(f)
        },
        emit() {},
      },
    }
  const lamps = createLamps(ctx as unknown as Ctx, power, {}, { now: age }),
    seen = ZONES.filter(z => z.id !== 'boiler').map(z => ({
      i: ZONES.indexOf(z),
      at: [] as number[],
      from: 1,
      way: 0,
    })),
    sky = { at: [] as number[], from: 0, way: 0 }
  const turn = (s: { at: number[]; from: number; way: number }, v: number) => {
    if (s.way >= 0 ? v > s.from : v < s.from) s.from = v
    if (Math.abs(v - s.from) > 0.125) {
      s.at.push(ctx.now)
      s.way = Math.sign(v - s.from)
      s.from = v
    } else if (!s.way && Math.abs(v - s.from) > 0) s.way = 0
  }
  let most = 0,
    flashes = 0,
    dark = 0
  for (let n = 0; n < seconds / STEP; n++) {
    ctx.now += STEP
    if (n % (40 / STEP) === 0) for (const f of heard) f()
    lamps.step(STEP, tide)
    lamps.frame(STEP, 'packing')
    const was = sky.at.length
    turn(sky, lamps.flash)
    flashes += sky.at.length - was
    for (const s of seen) {
      const had = s.at.length
      turn(s, power[s.i]!.x)
      dark += s.at.length - had
      const since = (v: number[]) => {
        while (v.length && v[0]! < ctx.now - 1) v.shift()
        return v.length
      }
      most = Math.max(most, since(s.at) + since(sky.at))
    }
  }
  return { most, flashes, dark }
}

describe('the lamps and the storm', () => {
  it('get worse with the night: more lightning, and lamps that fail more often', () => {
    const young = changes(1800, 0.5, false),
      old = changes(1800, 0.5, false, 1)
    expect(old.flashes).toBeGreaterThan(young.flashes * 1.15)
    expect(old.dark).toBeGreaterThan(young.dark * 1.1)
  })
  it('flash no more than three times in any second, together', () => {
    for (const [tide, age] of [
      [0, 0],
      [0.5, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const r = changes(1800, tide, false, age)
      expect(r.flashes, 'there is lightning').toBeGreaterThan(20)
      expect(r.dark, 'and lamps fail').toBeGreaterThan(100)
      expect(
        r.most,
        `changes in one second at height ${tide} of the ${age ? 'tenth' : 'first'} tide`,
      ).toBeLessThanOrEqual(6)
    }
  })
  it('flash not at all when that is asked for: they fade', () => {
    for (const age of [0, 1])
      for (const tide of [0, 1]) {
        const r = changes(1800, tide, true, age)
        expect(r.most, `height ${tide}, age ${age}`).toBeLessThanOrEqual(2)
      }
  })
  it('show the cannery in one stroke before the run, while nobody takes a step', () => {
    /** The light of the sky for every picture of the opening shot, and after the first step. */
    const seen = (calm: boolean) => {
      const ctx = {
          now: -5,
          quality: 'high',
          settings: { fewerFlashes: calm },
          camera: new THREE.PerspectiveCamera(),
          bus: { on: () => () => {}, emit() {} },
        },
        lamps = createLamps(
          ctx as unknown as Ctx,
          ZONES.map(() => new THREE.Vector3(1, 1, 1)),
          {},
        ),
        all: [number, number][] = []
      for (let n = 0; n < 300; n++) {
        ctx.now = -5 + n / 60
        lamps.frame(1 / 60, 'packing')
        all.push([ctx.now, lamps.sky])
      }
      ctx.now = 0
      lamps.step(STEP, 0)
      lamps.frame(STEP, 'packing')
      return { all, after: lamps.sky }
    }
    const { all, after } = seen(false),
      most = Math.max(...all.map(([, v]) => v)),
      peaks = all.filter(
        ([, v], i) => i > 0 && i < all.length - 1 && v > all[i - 1]![1] && v >= all[i + 1]![1] && v > 0.3,
      )
    expect(most).toBeGreaterThan(0.6)
    expect(peaks.length, 'a flash and its echo').toBe(2)
    expect(after).toBe(0)
    const swell = seen(true).all
    for (const [t, v] of [...all, ...swell])
      if (t < FIRST_STROKE - 1e-6 || t > FIRST_STROKE + 1.2 + 1e-6) expect(v, `at ${t.toFixed(2)} s`).toBe(0) // the camera is at the windows from -3 on
    const calm = swell.map(([, v]) => v)
    expect(Math.max(...calm)).toBeGreaterThan(0.05)
    expect(Math.max(...calm)).toBeLessThanOrEqual(0.1)
  })
  /** The lamps with a bus that keeps the time of every stroke it is told of. */
  const heard = (now: number, calm: boolean, age = 0) => {
    const told: number[] = [],
      on: Record<string, () => void> = {}
    const ctx = {
      now,
      quality: 'high',
      settings: { fewerFlashes: calm },
      camera: new THREE.PerspectiveCamera(),
      bus: {
        on: (n: string, f: () => void) => {
          on[n] = f
        },
        emit: (n: string) => {
          if (n === 'lightning') told.push(ctx.now)
        },
      },
    }
    return {
      told,
      on,
      ctx,
      lamps: createLamps(
        ctx as unknown as Ctx,
        ZONES.map(() => new THREE.Vector3(1, 1, 1)),
        {},
        { now: age },
      ),
    }
  }
  it('tell of every stroke once, when it is drawn first', () => {
    for (const calm of [false, true])
      for (const [tide, age] of [
        [0, 0],
        [1, 1],
      ] as const) {
        const { told, on, ctx, lamps } = heard(0, calm, age),
          drawn: number[] = []
        for (let n = 0, was = 0; n < 1800 / STEP; n++) {
          ctx.now += STEP
          if (n % (40 / STEP) === 0) on['tide:start']!()
          lamps.step(STEP, tide)
          lamps.frame(STEP, 'packing')
          if (lamps.flash > 0 && was === 0) drawn.push(ctx.now)
          was = lamps.flash
        }
        expect(drawn.length, 'there is lightning').toBeGreaterThan(20)
        expect(told, `height ${tide}, age ${age}, ${calm ? 'calm' : 'as it is'}`).toEqual(drawn)
      }
  })
  it('tell of the stroke in the opening shot, but not when somebody ends it before', () => {
    for (const calm of [false, true]) {
      const { told, ctx, lamps } = heard(-5, calm)
      const play = (till: number) => {
        lamps.reset()
        told.length = 0
        for (let n = 0; n < 300 && -5 + n / 60 < till; n++) {
          ctx.now = -5 + n / 60
          lamps.frame(1 / 60, 'packing')
        }
        ctx.now = 0
        lamps.step(STEP, 0)
        lamps.frame(STEP, 'packing')
      }
      for (let run = 0; run < 2; run++) {
        play(0)
        expect(told.length, `run ${run + 1}`).toBe(1)
        expect(told[0]! - FIRST_STROKE).toBeGreaterThanOrEqual(-1e-6)
        expect(told[0]! - FIRST_STROKE).toBeLessThan(2 / 60)
      }
      play(FIRST_STROKE - 0.1)
      expect(told).toEqual([])
    }
  })
})
