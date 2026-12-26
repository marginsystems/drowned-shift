import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { BREATH, createBreath, createMoments, createRare, MOMENTS, RARE, TIMES, type Kind } from '../../src/fx/moments.ts'

const DT = 1 / 60
describe('moments', () => {
  const play = (kind: Kind, fps = 60) => { const m = createMoments(), seen: number[] = []; expect(m.start(kind)).toBe(true); for (let i = 0; i < fps * 3; i++) { m.frame(1 / fps); seen.push(m.scale) } return seen }
  it('go down fast, stay, and come back to full speed, without a leap', () => {
    for (const kind of Object.keys(MOMENTS) as Kind[]) for (const fps of [30, 60, 144]) {
      const seen = play(kind, fps), { to, hold } = MOMENTS[kind], low = seen.filter(s => s < to + 1e-6).length / fps
      expect(Math.min(...seen), kind).toBeCloseTo(to); expect(Math.abs(low - hold), kind).toBeLessThan(2.5 / fps)
      expect(seen.findIndex(s => s < to + 1e-6) / fps, kind).toBeLessThanOrEqual(TIMES.in + 1 / fps)
      expect(seen.at(-1)).toBe(1); expect(seen.filter(s => s < 1).length / fps).toBeLessThan(TIMES.in + hold + TIMES.out + 1.5 / fps)
      if (fps === 144) for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]! - seen[i - 1]!), `${kind} ${i}`).toBeLessThan(0.09)
    }
  })
  it('leave the player 15 to 21 steps a second, and last 0.6 to 1.2 s', () => {
    for (const { to, hold } of Object.values(MOMENTS)) { expect(60 * to).toBeGreaterThanOrEqual(15); expect(60 * to).toBeLessThanOrEqual(21); expect(hold).toBeGreaterThanOrEqual(0.6); expect(hold).toBeLessThanOrEqual(1.2) }
  })
  it('come once in twelve seconds at most, and none is kept for later', () => {
    const m = createMoments(); let began = 0, low = 0
    for (let i = 0; i < 60 * 60; i++) { if (m.start('multi')) began++; m.frame(DT); if (m.scale < 1) low++ }
    expect(began).toBe(5); expect(low * DT).toBeLessThan(5 * 1.6)
    const one = createMoments(); one.start('close'); for (let i = 0; i < 60 * 3; i++) one.frame(DT)
    expect(one.start('last')).toBe(false); one.frame(DT); expect(one.scale).toBe(1)
  })
  it('can be made longer for a shot, and still come back without a leap', () => {
    const m = createMoments(), seen: number[] = []; m.start('last'); for (let i = 0; i < 15; i++) m.frame(DT); m.stretch(0.85, 1.7); for (let i = 15; i < 180; i++) { m.frame(DT); seen.push(m.scale) }
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]! - seen[i - 1]!)).toBeLessThan(0.03)
    expect(seen.filter(s => s < 1).length * DT).toBeCloseTo(2.55 - 0.25, 1); expect(m.start('last')).toBe(false)
  })
  it('can be ended at once, which does not bring the next one closer, and are gone with a new run', () => {
    const m = createMoments(); m.start('combo'); for (let i = 0; i < 20; i++) m.frame(DT)
    expect(m.scale).toBeLessThan(0.4); expect(m.depth).toBe(1); m.stop(); expect(m.scale).toBe(1); expect(m.depth).toBe(0); expect(m.start('combo')).toBe(false)
    m.reset(); expect(m.scale).toBe(1); expect(m.start('combo')).toBe(true)
  })
})

const game = () => {
  const ctx = { bus: createBus(), now: 0, settings: { cinematic: true }, player: { alive: true, health: 100, maxHealth: 100 }, zombies: { list: [] as { state: string }[] } }, c = ctx as unknown as Ctx, rare = createRare(c), moments = createMoments(); rare.listen()
  const tide = (n: number, special?: string) => ctx.bus.emit('tide:start', { tide: n, total: 9, ...(special ? { special } : {}) } as never)
  return { ctx, c, rare, moments, tide, clear: (n: number, slack: number) => ctx.bus.emit('tide:clear', { tide: n, slack }), hurt: (health: number) => { ctx.player.health = health; ctx.bus.emit('player:hurt', { damage: 20, health, from: null } as never) } }
}
describe('when the camera may leave', () => {
  it('knows a hard tide: a special one, or one that nearly killed', () => {
    const g = game(); g.tide(1); expect(g.rare.hard).toBe(false); g.hurt(60); expect(g.rare.hard).toBe(false); g.hurt(30); g.ctx.player.health = 100; expect(g.rare.hard).toBe(true); g.clear(1, 7); expect(g.rare.hard).toBe(true)
    g.tide(2); expect(g.rare.hard).toBe(false); g.tide(5, 'fog'); expect(g.rare.hard).toBe(true); g.rare.reset(); expect(g.rare.hard).toBe(false)
  })
  it('is quiet in slack water only, with time to spare and nobody up', () => {
    const g = game(); expect(g.rare.quiet(1)).toBe(false); g.tide(2); expect(g.rare.quiet(1)).toBe(false); g.clear(2, 8); expect(g.rare.quiet(8 - RARE.spare)).toBe(true); expect(g.rare.quiet(8.1 - RARE.spare)).toBe(false)
    g.ctx.zombies.list = [{ state: 'dying' }]; expect(g.rare.quiet(3)).toBe(true); g.ctx.zombies.list = [{ state: 'outside' }]; expect(g.rare.quiet(3)).toBe(false); g.ctx.zombies.list = []
    g.ctx.now = 5; expect(g.rare.quiet(3)).toBe(false); g.ctx.now = 0; g.ctx.player.health = 0; expect(g.rare.quiet(3)).toBe(false); g.ctx.player.health = 9; g.tide(3); expect(g.rare.quiet(1)).toBe(false)
  })
  it('is free again two tides later', () => {
    const g = game(); g.tide(4); expect(g.rare.free).toBe(true); g.rare.take(); expect(g.rare.free).toBe(false); g.tide(5); expect(g.rare.free).toBe(false); g.tide(6); expect(g.rare.free).toBe(true); g.rare.take(); g.rare.reset(); g.tide(1); expect(g.rare.free).toBe(true)
  })
})
describe('back from nearly dead', () => {
  /** Down to so much health, three seconds of nothing, and back to full within one, as the player does it. what(t): something that happens meanwhile. */
  const play = (least: number, what: (g: ReturnType<typeof game>, t: number) => void = () => {}) => {
    const g = game(), breath = createBreath(g.c, g.rare, g.moments), out: { t: number; low: number; plain: number; light: number }[] = []; let low = 0, health = 1; g.tide(3)
    for (let i = 0; i < 60 * 9; i++) { const t = i * DT; health = t < 1 ? 1 : t < 4 ? least : Math.min(1, least + (1 - least) * (t - 4)); g.ctx.player.health = health * 100; g.ctx.now = t; g.moments.frame(DT); what(g, t)
      const want = Math.min(1, Math.max(0, (0.55 - health) / 0.43)); low += (want - low) * (1 - Math.exp(-DT * (want > low ? 9 : 2.2))); out.push({ t, plain: low, low: breath.frame(DT, health, low), light: breath.light }) }
    return out
  }
  it('takes one long breath: colour comes back slowly, and the light swells once', () => {
    const s = play(0.15), on = s.filter(f => f.light > 1); expect(on.length * DT).toBeGreaterThan(BREATH.seconds - 0.2); expect(on.length * DT).toBeLessThan(3); expect(Math.max(...s.map(f => f.light))).toBeCloseTo(1 + BREATH.light, 2)
    let turns = 0; for (let i = 2; i < s.length; i++) { expect(Math.abs(s[i]!.low - s[i - 1]!.low)).toBeLessThan(0.15); expect(s[i]!.low).toBeGreaterThanOrEqual(s[i]!.plain); expect(Math.abs(s[i]!.light - s[i - 1]!.light)).toBeLessThan(0.006); if ((s[i]!.light - s[i - 1]!.light) * (s[i - 1]!.light - s[i - 2]!.light) < 0) turns++ }
    expect(turns).toBeLessThanOrEqual(1); expect(s.some(f => f.low > f.plain + 0.1)).toBe(true); expect(s.at(-1)!.low).toBeLessThan(0.02)
  })
  it('is not for a scratch, not in a fight, not without moments and not soon after another', () => {
    const none = (least: number, what?: Parameters<typeof play>[1]) => { for (const f of play(least, what)) { expect(f.light).toBe(1); expect(f.low).toBe(f.plain) } }
    none(0.3); none(0.15, g => { g.ctx.zombies.list = [{ state: 'chase' }] }); none(0.15, g => { g.ctx.settings.cinematic = false }); none(0.15, (g, t) => { if (Math.abs(t - 2) < DT / 2) g.moments.start('close') }); none(0.15, g => g.rare.take())
  })
  it('makes way within a third of a second when somebody comes', () => {
    const s = play(0.15, (g, t) => { if (t > 5) g.ctx.zombies.list = [{ state: 'window' }] }); expect(s.some(f => f.light > 1.1)).toBe(true)
    for (const f of s) if (f.t > 5 + BREATH.leave + DT) { expect(f.light).toBe(1); expect(f.low).toBe(f.plain) } for (let i = 1; i < s.length; i++) if (s[i]!.t > 1.2) expect(Math.abs(s[i]!.low - s[i - 1]!.low)).toBeLessThan(0.06)
  })
})
