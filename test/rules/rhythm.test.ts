import { describe, expect, it } from 'vitest'
import type { WindowSpot } from '../../src/contract.ts'
import { BURST, HURRY, LEARN, SPECIAL, TIDE } from '../../src/rules/table.ts'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { clearTo, shoot } from './kit.ts'

const windowOf = (c: Cannery, at: { x: number; z: number }): WindowSpot => c.world.windows.find(w => Math.hypot(w.outside.x - at.x, w.outside.z - at.z) < 0.01)!
/** The seconds at which somebody came in during tide n. */
function arrivals(c: Cannery, n: number) {
  const from = c.log.findIndex(l => l.name === 'tide:start' && (l.e as { tide: number }).tide === n), to = c.log.findIndex((l, i) => i > from && l.name === 'tide:clear')
  return c.log.slice(from, to < 0 ? undefined : to).filter(l => l.name === 'zombie:spawn').map(l => l.now)
}

describe('rhythm', () => {
  it('has bursts and lulls while there are enough of them up', async () => {
    const c = await startCannery(4); c.player.hurt = () => {}; c.run(TIDE.first + 40)
    const at = arrivals(c, 1), gaps = at.slice(1).map((t, i) => t - at[i]!)
    // Nobody shoots, so three are up after the first burst and every lull is a whole one.
    expect(gaps.slice(0, 5).map(g => g > 3)).toEqual([false, false, true, false, false])
    expect(Math.max(...gaps.slice(0, 2))).toBeLessThan(BURST.gap(1) * 1.4)
  })
  it('does not leave a good player waiting', async () => {
    const c = await startCannery(4); c.player.hurt = () => {}
    while (c.rules.tide < 4) { c.step(); shoot(c) }
    for (const n of [1, 2, 3]) { const at = arrivals(c, n); expect(Math.max(...at.slice(1).map((t, i) => t - at[i]!))).toBeLessThan(BURST.breath + 0.1) }
  })
  it('brings in as many as it said', async () => {
    const c = await startCannery(2); clearTo(c, 12)
    for (const e of c.of('tide:start')) expect(arrivals(c, e.tide)).toHaveLength(e.total)
  })
})

describe('a player who has settled', () => {
  it('is attacked from two sides', async () => {
    for (let seed = 0; seed < 30; seed++) {
      const c = await startCannery(seed); c.player.hurt = () => {}
      c.rules.earn(9000, 'pickup')
      for (const d of ['freezer', 'shutter']) { const s = c.world.doors.find(x => x.id === d)!; c.player.position.copy(s.position); c.play.lookAt = s.position.clone(); c.play.use = true; c.step(); c.play.use = false; c.step() }
      expect(c.rules.openDoors.size).toBe(2)
      c.player.position.set(-2, 0, 2)
      for (let t = 0; t < 30 * 90; t++) { c.step(1 / 30); if (t % 15 === 0) shoot(c) }
      const p = c.player.position, angles = c.of('zombie:spawn').slice(-12).map(e => { const w = windowOf(c, e.at).inside; return Math.atan2(w.x - p.x, w.z - p.z) })
      let widest = 0
      for (const a of angles) for (const b of angles) widest = Math.max(widest, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))))
      expect(widest).toBeGreaterThan(Math.PI / 2)
    }
  })
})

describe('the last few', () => {
  it('hurry once a tide, and not before nobody is still to come', async () => {
    for (let seed = 0; seed < 8; seed++) {
      const c = await startCannery(seed); let calls = 0, tide = 0; const { hurry } = c.zombies
      c.zombies.hurry = () => {
        calls++; expect(tide).not.toBe(c.rules.tide); tide = c.rules.tide
        expect(c.zombies.alive).toBeGreaterThan(0); expect(c.zombies.alive).toBeLessThanOrEqual(HURRY.last); expect(arrivals(c, tide)).toHaveLength(c.of('tide:start').at(-1)!.total)
        hurry()
      }
      // On the first two tides they are shot before it is time. After that the last few are left alone until they hurry.
      c.player.hurt = () => {}
      for (let i = 0; c.rules.tide < 8 || c.rules.phase === 'rising'; i++) { c.step(1 / 30); if (i % 10 === 0 && (c.rules.tide < 3 || c.zombies.alive > HURRY.last || tide === c.rules.tide)) shoot(c) }
      expect(calls).toBe(6)
    }
  })
  it('are left alone for a while on the first two tides', async () => {
    const c = await startCannery(3); let at = 0; c.zombies.hurry = () => { at = c.ctx.now }; c.player.hurt = () => {}
    while (c.rules.left !== 2 || c.zombies.alive !== 2) { c.step(); if (c.rules.left > 2) shoot(c) }
    const came = c.log.findLast(l => l.name === 'zombie:spawn')!.now; c.run(25)
    expect(at - came).toBeGreaterThan(HURRY.wait - 0.02)
  })
})

describe('special tides', () => {
  it('come from tide 5 on, every four to six, always announced, with a longer slack water', async () => {
    const kinds = new Set<string>()
    for (let seed = 0; seed < 14; seed++) {
      const c = await startCannery(seed); clearTo(c, 17)
      const starts = c.of('tide:start'), clears = c.of('tide:clear')
      for (const e of clears) { const next = starts.find(s => s.tide === e.tide + 1); if (next) { expect(next.special).toBe(e.next); expect(e.slack).toBe(e.next ? SPECIAL.slack : clears.some(l => l.learned === 'rest' && l.tide <= e.tide) ? LEARN.rest : TIDE.slack(e.tide)) } }
      const special = starts.filter(s => s.special), tides = special.map(s => s.tide)
      expect(tides[0]).toBeGreaterThanOrEqual(5); expect(tides[0]).toBeLessThanOrEqual(7); expect(tides.length).toBeGreaterThan(1)
      for (let i = 1; i < tides.length; i++) { expect(tides[i]! - tides[i - 1]!).toBeGreaterThanOrEqual(4); expect(tides[i]! - tides[i - 1]!).toBeLessThanOrEqual(6) }
      for (const s of special) { kinds.add(s.special!); expect(s.total).toBe(Math.round(TIDE.count(s.tide) * SPECIAL.count[s.special!])) }
      // Nobody walks in a rush.
      let rush = false
      for (const l of c.log) { if (l.name === 'tide:start') rush = (l.e as { special?: string }).special === 'rush'; if (rush && l.name === 'zombie:spawn') expect((l.e as { gait: string }).gait).not.toBe('walk') } // and what crawls is in late.test.ts
    }
    expect(kinds).toEqual(new Set(['fog', 'rush']))
  })
  it.each([['inside', true], ['in the water', false]])('can be read in the slack water before, and leave a Full Crate at the end when the last one falls %s', async (_, inside) => {
    for (let seed = 0; seed < 6; seed++) {
      const c = await startCannery(seed)
      c.player.hurt = () => {}
      while (!c.of('tide:clear').at(-1)?.next) { c.step(); shoot(c, 1e9, 'torso', 'gun', true) }
      const { next } = c.of('tide:clear').at(-1)!; expect(c.rules.special).toBe(next); expect(c.rules.phase).toBe('slack')
      c.run(SPECIAL.slack + 0.1); expect(c.rules.special).toBe(next); expect(c.rules.phase).toBe('rising')
      while (c.rules.phase === 'rising') { c.step(); shoot(c, 1e9, 'torso', 'gun', inside) }
      const left = c.of('pickup:drop').at(-1)!; expect(left.pickup).toBe('fullcrate'); expect(c.world.zoneAt(left.at)).toBe('packing'); expect(c.rules.special).toBeNull()
    }
  })
})
