import { Vector4 } from 'three'
import { describe, expect, it } from 'vitest'
import { DEFAULTS } from '../../src/core/settings.ts'
import { createTaste, TASTE } from '../../src/fx/taste.ts'
import type { Ctx, PerkId } from '../../src/contract.ts'

const DT = 1 / 60
function set(fewerFlashes = false) {
  const ctx = { now: 10, settings: { ...DEFAULTS, fewerFlashes } },
    taste = createTaste(ctx as unknown as Ctx),
    wash = new Vector4(0, 0, 0, 0)
  /** Plays on and gives the strength of the wash in each picture. It fades as in src/fx/index.ts. */
  const run = (seconds: number, dt = DT) => {
    const all: number[] = []
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      ctx.now += dt
      wash.w = Math.max(0, wash.w - dt * 1.5 * (0.3 + wash.w))
      taste.frame(wash)
      all.push(wash.w)
    }
    return all
  }
  return { ctx, taste, wash, run }
}
describe('the taste of a tin', () => {
  it('lies over nothing until it works, then rises slowly, half as strong as it was, and fades', () => {
    const s = set()
    s.taste.ask('ironbelly')
    expect(Math.max(...s.run(TASTE.after - 0.05))).toBe(0)
    const all = s.run(1.5),
      top = all.indexOf(Math.max(...all)),
      from = all.findIndex(w => w > 0)
    expect(all[top]).toBeCloseTo(TASTE.peak, 2)
    expect(all[top]).toBeLessThanOrEqual(0.14)
    expect((top - from) * DT).toBeGreaterThan(0.2)
    expect(all.at(-1)).toBe(0)
    expect(Math.max(...s.run(3))).toBe(0)
  })
  it('has another colour for each tin', () => {
    const of = (p: PerkId) => {
      const s = set()
      s.taste.ask(p)
      s.run(1.9)
      return s.wash.toArray().slice(0, 3).join()
    }
    expect(new Set((['ironbelly', 'quickhands', 'sealegs', 'secondwind'] as const).map(of)).size).toBe(4)
  })
  it('does not come after a new run, for who wants fewer flashes, or over another wash', () => {
    const s = set()
    s.taste.ask('sealegs')
    s.run(1)
    s.taste.stop()
    expect(Math.max(...s.run(3))).toBe(0)
    const few = set(true)
    few.taste.ask('sealegs')
    expect(Math.max(...few.run(4))).toBe(0)
    const calm = set()
    calm.taste.ask('sealegs')
    calm.run(1.4)
    calm.wash.set(0.65, 0.95, 1.1, 0.8)
    const all = calm.run(4)
    expect(calm.wash.x).toBe(0.65)
    for (let i = 1; i < all.length; i++) expect(all[i]!).toBeLessThanOrEqual(all[i - 1]!)
  })
  it('gives way to a wash that comes while it rises', () => {
    const s = set()
    s.taste.ask('quickhands')
    s.run(TASTE.after + 0.1)
    expect(s.wash.w).toBeGreaterThan(0)
    expect(s.wash.w).toBeLessThan(TASTE.peak)
    s.wash.set(0.65, 0.95, 1.1, 0.8)
    const all = s.run(0.2)
    expect(s.wash.x).toBe(0.65)
    expect(all.at(-1)).toBeGreaterThan(0.4)
    s.run(4)
    expect(s.wash.w).toBe(0)
  })
  it('comes with slow pictures too', () => {
    const s = set()
    s.taste.ask('quickhands')
    expect(Math.max(...s.run(3, 0.4))).toBeCloseTo(TASTE.peak, 5)
  })
})
