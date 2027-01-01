import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type Events, type Surface } from '../../src/contract.ts'
import { createDice } from '../../src/core/random.ts'
import { TILE } from '../../src/fx/atlas.ts'
import { createMarks } from '../../src/fx/marks.ts'
import type { Grain, Particles } from '../../src/fx/particles.ts'
import { createSplash, SPLASH } from '../../src/fx/splash.ts'

type Part = Events['zombie:land']['part']

interface Landing {
  speed?: number
  surface?: Surface
  id?: number
  x?: number
}

function set({ gore = true, quality = 'high' } = {}) {
  const air: (Grain & { vy: number; out: number })[] = [],
    marks: { size: number; life: number; spread: number }[] = [],
    ctx = { now: 0, quality, settings: { gore } },
    dice = createDice(3)
  const pool = createMarks(new THREE.Texture(), 220, () => ctx.now),
    lay = pool.add.bind(pool)
  pool.add = (at, n, size, angle, tile, r, g, b, life, spread, wait) => {
    marks.push({ size, life, spread })
    lay(at, n, size, angle, tile, r, g, b, life, spread, wait)
  }
  const splash = createSplash(
    ctx as unknown as Ctx,
    {
      add(_x: number, _y: number, _z: number, x: number, y: number, z: number, g: Grain) {
        air.push({ ...g, vy: y, out: Math.hypot(x, z) })
      },
    } as unknown as Particles,
    pool,
    () => dice.random(),
  )
  const land = (part: Part = 'body', { speed = 3, surface = 'concrete', id = 1, x = 1 }: Landing = {}) =>
    splash.land({ id, part, at: new THREE.Vector3(x, 0, 2), surface, speed })
  return {
    ctx,
    air,
    marks,
    pool,
    splash,
    land,
    drops: () => air.filter(g => g.stretch > 0),
    red: () => air.filter(g => g.g < g.r * 0.5),
  }
}

describe('what a body throws up when it comes down', () => {
  it('is more and faster with more speed, and next to nothing from one that is laid down', () => {
    const at = (speed: number) => {
      const s = set()
      s.land('body', { speed })
      const d = s.drops()
      return { n: d.length, out: d.reduce((m, g) => m + g.out, 0) / Math.max(1, d.length) }
    }
    expect(at(0.3).n).toBe(0)
    expect(at(4).n).toBeGreaterThan(at(1).n)
    expect(at(4).out).toBeGreaterThan(at(1).out * 1.4)
    expect(at(9)).toEqual(at(4))
  })

  it('begins with nothing: no jump between a body that slides down and one that falls', () => {
    const at = (speed: number) => {
      const s = set()
      s.land('body', { speed })
      return s
    }
    expect(at(0.5).marks).toEqual([])
    expect(at(0.55).air.length).toBeLessThan(3)
    expect(at(0.75).air.length).toBeLessThan(10)
    expect(
      at(0.99).air.filter(g => !(g.stretch > 0)),
      'no veil',
    ).toEqual([])
    let before = 0,
      wide = 0
    for (let v = 0.5; v < 4.2; v += 0.05) {
      const s = at(v),
        n = s.air.length,
        w = s.marks[0]?.size ?? 0
      expect(n - before, v.toFixed(2)).toBeLessThan(6)
      expect(w - wide, v.toFixed(2)).toBeLessThan(0.06)
      before = n
      wide = w
    }
  })

  it('flies flat along the floor, and is a lot for the trunk and little for a hand', () => {
    const s = set(),
      h = set()
    s.land()
    h.land('hand')
    const d = s.drops()
    expect(d.filter(g => g.out > g.vy).length).toBeGreaterThan(d.length * 0.6)
    expect(d.length).toBeGreaterThan(h.drops().length * 3)
    expect(h.air).toHaveLength(h.drops().length)
    expect(s.marks[0].size).toBeGreaterThan(h.marks[0].size * 4)
    expect(s.marks[0].spread).toBe(1)
    const k = set()
    k.land('knee')
    expect(k.marks).toEqual([])
  })

  it('leaves a wet place that stays, and no second one on top wherever and however often they fall', () => {
    const s = set(),
      next = (x: number, part: Part = 'body', speed = 3) => {
        s.ctx.now += STEP
        s.land(part, { x, speed })
        return s.marks.length
      }
    for (let i = 0; i < 30; i++) expect(next(1 + (i % 3) * 0.1)).toBe(1)
    expect(s.marks[0].life).toBe(0)
    expect(next(1.4, 'hand')).toBe(1)
    expect(next(2, 'hand')).toBe(2)
    expect(next(2.02, 'hand'), 'a hand on a hand').toBe(2)
    expect(next(3)).toBe(3)
    expect(next(1)).toBe(3)
    expect(next(6, 'body', 0.7), 'a small one').toBe(4)
    expect(next(6), 'does not keep a big one away').toBe(5)
    for (let i = 0; i < 40; i++) next(10 + i * 2)
    const n = s.marks.length
    for (let i = 0; i < 40; i++) next(10 + i * 2)
    expect(s.marks.length, 'forty places, twice').toBe(n)

    s.pool.clear()
    expect(next(1)).toBe(n + 1)
  })

  it('is a ring on water and no mark', () => {
    const s = set()
    s.land('body', { surface: 'water' })
    expect(s.marks).toEqual([])
    expect(s.air.filter(g => g.tile === TILE.ring)).toHaveLength(1)
  })

  it('has blood in it only from one that was hit, and never without gore', () => {
    const dry = set()
    dry.land()
    expect(dry.red()).toEqual([])
    const s = set()
    s.splash.hit(1)
    s.land()
    expect(s.red().length).toBeGreaterThan(2)
    expect(s.red().length).toBeLessThan(s.drops().length * 0.6)
    const clean = set({ gore: false })
    clean.splash.hit(1)
    clean.land()
    expect(clean.drops().length).toBeGreaterThan(10)
    expect(clean.red()).toEqual([])
    s.splash.reset()
    const n = s.red().length
    s.ctx.now += STEP
    s.land()
    expect(s.red().length, 'a new run').toBe(n)
    const many = set()
    for (let id = 1; id < 900; id++) many.splash.hit(id)
    many.land('body', { id: 1 })
    expect(many.red().length).toBeGreaterThan(2)
  })

  it('has a limit for each step, and half of it on low quality', () => {
    const s = set()
    for (let id = 0; id < 12; id++) for (const p of ['body', 'hand', 'knee'] as const) s.land(p, { id, speed: 5 })
    expect(SPLASH.drops).toBe(60)
    expect(s.drops()).toHaveLength(60)
    expect(s.marks.length).toBeLessThanOrEqual(SPLASH.marks)
    s.ctx.now += STEP
    s.land()
    expect(s.drops().length).toBeGreaterThan(SPLASH.drops)
    const a = set(),
      low = set({ quality: 'low' })
    a.land()
    low.land()
    expect(low.air.length).toBeLessThan(a.air.length * 0.65)
  })
})
