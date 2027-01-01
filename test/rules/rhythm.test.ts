import { describe, expect, it } from 'vitest'
import type { WindowSpot } from '../../src/contract.ts'
import { BURST, CREST, DIRECTOR, HURRY, LEARN, SPECIAL, STRAGGLER, TIDE } from '../../src/rules/table.ts'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { clearTo, shoot } from './kit.ts'

const windowOf = (c: Cannery, at: { x: number; z: number }): WindowSpot =>
  c.world.windows.find(w => Math.hypot(w.outside.x - at.x, w.outside.z - at.z) < 0.01)!
/** The seconds at which somebody came in during tide n. */
function arrivals(c: Cannery, n: number) {
  const from = c.log.findIndex(l => l.name === 'tide:start' && (l.e as { tide: number }).tide === n),
    to = c.log.findIndex((l, i) => i > from && l.name === 'tide:clear')
  return c.log
    .slice(from, to < 0 ? undefined : to)
    .filter(l => l.name === 'zombie:spawn')
    .map(l => l.now)
}

describe('rhythm', () => {
  it('has bursts and lulls while there are enough of them up', async () => {
    const c = await startCannery(4)
    c.player.hurt = () => {}
    c.run(TIDE.first + 40)
    const at = arrivals(c, 1),
      gaps = at.slice(1).map((t, i) => t - at[i]!)
    // Nobody shoots, so three are up after the first burst and every lull is a whole one.
    expect(gaps.slice(0, 5).map(g => g > 3)).toEqual([false, false, true, false, false])
    expect(Math.max(...gaps.slice(0, 2))).toBeLessThan(BURST.gap(1) * 1.4)
  })
  it('does not leave a good player waiting', async () => {
    const c = await startCannery(4)
    c.player.hurt = () => {}
    while (c.rules.tide < 4) {
      c.step()
      shoot(c)
    }
    for (const n of [1, 2, 3]) {
      const at = arrivals(c, n)
      expect(Math.max(...at.slice(1).map((t, i) => t - at[i]!))).toBeLessThan(BURST.breath + 0.1)
    }
  })
  it('brings in as many as it said', async () => {
    const c = await startCannery(2)
    clearTo(c, 12)
    for (const e of c.of('tide:start')) expect(arrivals(c, e.tide)).toHaveLength(e.total)
  })
})

describe('a player who has settled', () => {
  it('is attacked from two sides', async () => {
    for (let seed = 0; seed < 30; seed++) {
      const c = await startCannery(seed)
      c.player.hurt = () => {}
      c.rules.earn(9000, 'pickup')
      for (const d of ['freezer', 'shutter']) {
        const s = c.world.doors.find(x => x.id === d)!
        c.player.position.copy(s.position)
        c.play.lookAt = s.position.clone()
        c.play.use = true
        c.step()
        c.play.use = false
        c.step()
      }
      expect(c.rules.openDoors.size).toBe(2)
      c.player.position.set(-2, 0, 2)
      for (let t = 0; t < 30 * 90; t++) {
        c.step(1 / 30)
        if (t % 15 === 0) shoot(c)
      }
      const p = c.player.position,
        angles = c
          .of('zombie:spawn')
          .slice(-12)
          .map(e => {
            const w = windowOf(c, e.at).inside
            return Math.atan2(w.x - p.x, w.z - p.z)
          })
      let widest = 0
      for (const a of angles)
        for (const b of angles) widest = Math.max(widest, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))))
      expect(widest).toBeGreaterThan(Math.PI / 2)
    }
  })
})

describe('the last few', () => {
  it('hurry once a tide, and not before nobody is still to come but the straggler', async () => {
    for (let seed = 0; seed < 8; seed++) {
      const c = await startCannery(seed)
      let calls = 0,
        tide = 0
      const { hurry } = c.zombies
      c.zombies.hurry = () => {
        calls++
        expect(tide).not.toBe(c.rules.tide)
        tide = c.rules.tide
        expect(c.zombies.alive).toBeGreaterThan(0)
        expect(c.zombies.alive).toBeLessThanOrEqual(HURRY.last)
        expect(arrivals(c, tide)).toHaveLength(
          c.of('tide:start').at(-1)!.total - +(tide >= STRAGGLER.from && !c.rules.special),
        )
        hurry()
      }
      // On the first two tides they are shot before it is time. After that the last few are left alone until they hurry.
      c.player.hurt = () => {}
      for (let i = 0; c.rules.tide < 8 || c.rules.phase === 'rising'; i++) {
        c.step(1 / 30)
        if (i % 10 === 0 && (c.rules.tide < 3 || c.zombies.alive > HURRY.last || tide === c.rules.tide)) shoot(c)
      }
      expect(calls).toBe(6)
    }
  })
  it('are left alone for a while on the first two tides', async () => {
    const c = await startCannery(3)
    let at = 0
    c.zombies.hurry = () => {
      at = c.ctx.now
    }
    c.player.hurt = () => {}
    while (c.rules.left !== 2 || c.zombies.alive !== 2) {
      c.step()
      if (c.rules.left > 2) shoot(c)
    }
    const came = c.log.findLast(l => l.name === 'zombie:spawn')!.now
    c.run(25)
    expect(at - came).toBeGreaterThan(HURRY.wait - 0.02)
  })
})

describe('the straggler', () => {
  it('is the last one of every tide from the third on, comes behind the others and walks to its end', async () => {
    const others = new Set<number>()
    for (let seed = 0; seed < 8; seed++) {
      const c = await startCannery(seed)
      c.player.hurt = () => {}
      let from = 0,
        seen = 0
      c.bus.on('zombie:spawn', () => {
        if (c.rules.left === 1 || arrivals(c, c.rules.tide).length === c.of('tide:start').at(-1)!.total)
          from = c.ctx.now
      })
      // Some are shot early and some late, so that it comes behind nobody as well as behind four.
      for (let i = 0; c.rules.tide < 10; i++) {
        c.step(1 / 30)
        const { tide, special, phase } = c.rules,
          all = arrivals(c, tide).length === c.of('tide:start').at(-1)?.total,
          z = c.zombies.bodies.at(-1)
        if (phase !== 'rising' || tide < STRAGGLER.from || special || !all) {
          if (i % (seed % 2 ? 4 : 40) === 0) shoot(c)
          continue
        }
        if (seen !== tide) {
          seen = tide
          others.add(c.zombies.alive - 1)
          expect(c.zombies.alive - 1).toBeLessThanOrEqual(HURRY.last)
        }
        expect(z!.gait).toBe('walk')
        if (c.zombies.alive > 1) {
          if (i % 40 === 0) shoot(c)
        } else if (c.ctx.now > from + 12) shoot(c)
      }
    }
    expect(others.has(0)).toBe(true)
    expect(others.has(HURRY.last)).toBe(true)
  })
  it('sets out at once, and is waited for when no window lets it in for a while', async () => {
    for (const shut of [0, 10]) {
      const c = await startCannery(2)
      clearTo(c, 2)
      let told = 0
      const { hurry, spawn } = c.zombies
      c.zombies.hurry = () => {
        told = c.ctx.now
        hurry()
      }
      c.zombies.spawn = (at, o) => (told && c.ctx.now < told + shut ? null : spawn(at, o))
      for (
        let i = 0;
        !told || c.zombies.bodies.length < 1 || c.log.findLast(l => l.name === 'zombie:spawn')!.now < told;
        i++
      ) {
        c.step()
        if (told) expect(c.rules.left).toBeGreaterThan(0)
        if (c.zombies.alive > HURRY.last && i % 20 === 0) shoot(c)
      }
      expect(c.log.findLast(l => l.name === 'zombie:spawn')!.now - told).toBeLessThan(shut + 0.3)
      expect(arrivals(c, 3)).toHaveLength(TIDE.count(3))
    }
  })
  it('does not come on a special tide, nor on the first two', async () => {
    const last: string[] = []
    for (let seed = 0; seed < 18; seed++) {
      const c = await startCannery(seed)
      clearTo(c, 9)
      for (const t of c.of('tide:start'))
        if (t.special === 'rush')
          last.push(
            c.log
              .filter(
                l =>
                  l.name === 'zombie:spawn' && l.now >= arrivals(c, t.tide)[0]! && l.now <= arrivals(c, t.tide).at(-1)!,
              )
              .map(l => (l.e as { gait: string }).gait)
              .at(-1)!,
          )
    }
    expect(last.length).toBeGreaterThan(5)
    expect(last).not.toContain('walk')
    expect(STRAGGLER.from).toBe(3)
  })
  /** Only the last one of tide 3 is left, and it does what the test says. */
  async function alone() {
    const c = await startCannery(5)
    clearTo(c, 2)
    while (c.rules.tide < 3 || c.rules.left > 1 || !c.zombies.alive) {
      c.step()
      if (c.rules.left > 1) shoot(c)
    }
    c.zombies.step = () => {}
    return { c, z: c.zombies.bodies[0]!, from: c.ctx.now }
  }
  it('can be led around for minutes, but not for ever', async () => {
    const { c, z, from } = await alone()
    while (c.rules.phase === 'rising') {
      c.step()
      z.position.x = 6 * Math.sin(c.ctx.now / 4)
    }
    expect(c.ctx.now - from).toBeGreaterThan(DIRECTOR.patience - 1)
    expect(c.ctx.now - from).toBeLessThan(DIRECTOR.patience + 1)
  })
  it('is not waited for when it has fallen out of the world, and nobody is paid for it', async () => {
    const { c, z, from } = await alone(),
      { scrip, kills } = c.rules,
      finds = c.count('pickup:drop')
    // Out of the sea at the window it comes from deep down, but not from that deep.
    z.position.y = -5.2
    c.run(5)
    expect(c.rules.left).toBe(1)
    while (c.rules.phase === 'rising') {
      c.step()
      z.position.y -= 0.1
    }
    expect(c.ctx.now - from).toBeLessThan(6)
    expect(z.position.y).toBeGreaterThan(DIRECTOR.lost - 0.2)
    expect([c.rules.scrip, c.rules.kills, c.count('pickup:drop')]).toEqual([scrip, kills, finds])
  })
  it('and those who are still up are still waited for when one of them falls', async () => {
    const c = await startCannery(5)
    clearTo(c, 2)
    while (c.rules.tide < 3 || c.zombies.alive < 3) c.step()
    c.zombies.step = () => {}
    const { left } = c.rules,
      up = c.zombies.alive
    c.zombies.max = 0
    c.zombies.bodies[1]!.position.y = -20
    c.step()
    expect(c.rules.left).toBe(left - 1)
    expect(c.zombies.alive).toBe(up - 1)
    expect(c.rules.phase).toBe('rising')
  })
  it('goes back into the sea as soon as ever when it hangs somewhere, also when it trembles there', async () => {
    const { c, z, from } = await alone(),
      x = z.position.x
    while (c.rules.phase === 'rising') {
      c.step()
      z.position.x = x + Math.sin(c.ctx.now * 9)
    }
    expect(c.ctx.now - from).toBeLessThan(DIRECTOR.stuck + 1)
    expect(c.ctx.now - from).toBeGreaterThan(DIRECTOR.stuck - 1)
    // One that stops after a while has as long from then on.
    const o = await alone()
    while (o.c.rules.phase === 'rising') {
      o.c.step()
      if (o.c.ctx.now < o.from + 100) o.z.position.x = 6 * Math.sin(o.c.ctx.now / 4)
    }
    expect(o.c.ctx.now - o.from).toBeGreaterThan(100 + DIRECTOR.stuck - 5)
    expect(o.c.ctx.now - o.from).toBeLessThan(100 + DIRECTOR.stuck + 1)
  })
})

describe('the crest', () => {
  /** When they came on tide n, with five of them left up all the time until the last part, and the most that were up. */
  async function come(n: number, seed: number) {
    const c = await startCannery(seed)
    clearTo(c, n - 1)
    let most = 0
    while (c.rules.tide < n || arrivals(c, n).length < c.of('tide:start').at(-1)!.total - 1) {
      c.step(1 / 30)
      if (c.rules.tide === n) {
        most = Math.max(most, c.zombies.alive)
        if (arrivals(c, n).length <= TIDE.count(n) / 2 && c.zombies.alive > 5) shoot(c)
      }
    }
    return { at: arrivals(c, n), most, special: c.rules.special }
  }
  it('is the second half of tides 4 and 5 in one go, after a moment of quiet', async () => {
    for (const n of [4, 5])
      for (let seed = 0, seen = 0; seen < 4; seed++) {
        const { at, most, special } = await come(n, seed),
          half = Math.round(TIDE.count(n) * (1 - CREST.share)),
          gaps = at.slice(1).map((t, i) => t - at[i]!)
        // Tide 5 may be a special one, and then it has none.
        if (special) continue
        seen++
        const crest = gaps.slice(half),
          quiet = gaps[half - 1]!
        expect(quiet).toBeGreaterThan(CREST.lull - 0.1)
        expect(Math.max(...crest)).toBeLessThan(BURST.gap(n) * CREST.gap * 1.3 + 0.07)
        expect(most).toBeGreaterThan(TIDE.crowd(n))
        expect(most).toBeLessThanOrEqual(TIDE.crowd(n) + CREST.more)
      }
  })
  it('is not on the tides before and after', async () => {
    for (const n of [3, 6])
      for (let seed = 0; seed < 4; seed++) {
        const { at, most } = await come(n, seed),
          gaps = at.slice(1).map((t, i) => t - at[i]!)
        let row = 0,
          longest = 0
        for (const g of gaps)
          longest = Math.max(longest, (row = g < BURST.gap(n) * CREST.gap * 1.3 + 0.07 ? row + 1 : 0))
        expect(longest).toBeLessThan(3)
        expect(most).toBeLessThanOrEqual(TIDE.crowd(n))
      }
  })
})

describe('special tides', () => {
  it('come from tide 5 on, every four to six, always announced, with a longer slack water', async () => {
    const kinds = new Set<string>()
    for (let seed = 0; seed < 14; seed++) {
      const c = await startCannery(seed)
      clearTo(c, 17)
      const starts = c.of('tide:start'),
        clears = c.of('tide:clear')
      for (const e of clears) {
        const next = starts.find(s => s.tide === e.tide + 1)
        if (next) {
          expect(next.special).toBe(e.next)
          expect(e.slack).toBe(
            e.next
              ? SPECIAL.slack
              : clears.some(l => l.learned === 'rest' && l.tide <= e.tide)
                ? LEARN.rest
                : TIDE.slack(e.tide),
          )
        }
      }
      const special = starts.filter(s => s.special),
        tides = special.map(s => s.tide)
      expect(tides[0]).toBeGreaterThanOrEqual(5)
      expect(tides[0]).toBeLessThanOrEqual(7)
      expect(tides.length).toBeGreaterThan(1)
      for (let i = 1; i < tides.length; i++) {
        expect(tides[i]! - tides[i - 1]!).toBeGreaterThanOrEqual(4)
        expect(tides[i]! - tides[i - 1]!).toBeLessThanOrEqual(6)
      }
      for (const s of special) {
        kinds.add(s.special!)
        expect(s.total).toBe(Math.round(TIDE.count(s.tide) * SPECIAL.count[s.special!]))
      }
      // Nobody walks in a rush.
      let rush = false
      for (const l of c.log) {
        if (l.name === 'tide:start') rush = (l.e as { special?: string }).special === 'rush'
        if (rush && l.name === 'zombie:spawn') expect((l.e as { gait: string }).gait).not.toBe('walk')
      } // and what crawls is in late.test.ts
    }
    expect(kinds).toEqual(new Set(['fog', 'rush']))
  })
  it.each([
    ['inside', true],
    ['in the water', false],
  ])(
    'can be read in the slack water before, and leave a Full Crate at the end when the last one falls %s',
    async (_, inside) => {
      for (let seed = 0; seed < 6; seed++) {
        const c = await startCannery(seed)
        c.player.hurt = () => {}
        while (!c.of('tide:clear').at(-1)?.next) {
          c.step()
          shoot(c, 1e9, 'torso', 'gun', true)
        }
        const { next } = c.of('tide:clear').at(-1)!
        expect(c.rules.special).toBe(next)
        expect(c.rules.phase).toBe('slack')
        c.run(SPECIAL.slack + 0.1)
        expect(c.rules.special).toBe(next)
        expect(c.rules.phase).toBe('rising')
        while (c.rules.phase === 'rising') {
          c.step()
          shoot(c, 1e9, 'torso', 'gun', inside)
        }
        const left = c.of('pickup:drop').at(-1)!
        expect(left.pickup).toBe('fullcrate')
        expect(c.world.zoneAt(left.at)).toBe('packing')
        expect(c.rules.special).toBeNull()
      }
    },
  )
})
