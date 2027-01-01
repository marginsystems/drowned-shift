import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { MAX_BOARDS, type Gait, type Habit, type SpecialTide } from '../../src/contract.ts'
import { BURST, HABITS, LEARN, SPECIAL, TIDE, pickGait } from '../../src/rules/table.ts'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { clearTo, shoot } from './kit.ts'

type Clear = { tide: number; slack: number; next?: SpecialTide; learned?: Habit }
const all = (c: Cannery) => {
  for (const id of c.rules.boards.keys()) (c.rules.boards as Map<string, number>).set(id, MAX_BOARDS)
}
/** Every door open, the player in the middle of the packing floor and never hurt. */
async function open(seed: number) {
  const c = await startCannery(seed)
  c.player.hurt = () => {}
  c.rules.earn(20000, 'pickup')
  for (const id of ['freezer', 'shutter', 'hatch', 'net']) {
    const d = c.world.doors.find(x => x.id === id)!
    c.player.position.copy(d.position)
    c.play.lookAt = d.position.clone()
    c.play.use = true
    c.step()
    c.play.use = false
    c.step()
  }
  expect(c.rules.openDoors.size).toBe(4)
  c.player.position.set(0, 0, 4)
  return c
}
/** Who came in during each tide: when, how fast and in which direction from the player, who does not move. */
function came(c: Cannery) {
  const p = c.player.position,
    list: { tide: number; special?: SpecialTide; at: { now: number; gait: Gait; angle: number }[] }[] = []
  for (const l of c.log) {
    if (l.name === 'tide:start') list.push({ ...(l.e as { tide: number; special?: SpecialTide }), at: [] })
    if (l.name === 'zombie:spawn') {
      const e = l.e as { at: Vector3; gait: Gait }
      list.at(-1)!.at.push({ now: l.now, gait: e.gait, angle: Math.atan2(e.at.x - p.x, e.at.z - p.z) })
    }
  }
  return list
}
/** 1 when the two directions are opposite, -1 when they are the same. */
const across = (a: number, b: number) => -Math.cos(a - b)
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
/** How far from the one before each of them came in, on average. */
const spread = (at: { angle: number }[]) => mean(at.slice(1).map((z, i) => across(z.angle, at[i]!.angle)))

describe('what they learn late', () => {
  it('comes one at a time and in order, is told once and never before a special tide', async () => {
    for (let seed = 0; seed < 12; seed++) {
      const c = await startCannery(seed)
      clearTo(c, 20)
      const clears = c.of('tide:clear') as Clear[],
        told = clears.filter(e => e.learned)
      expect(told.map(e => e.learned)).toEqual(HABITS.map(h => h.habit))
      for (const [i, e] of told.entries()) {
        expect(e.next).toBeUndefined()
        expect(e.tide + 1).toBeGreaterThanOrEqual(HABITS[i]!.from)
        // Later than planned only because a special tide was in the way, or because the one before it was late.
        for (let t = Math.max(HABITS[i]!.from - 1, (told[i - 1]?.tide ?? 0) + 1); t < e.tide; t++)
          expect(clears.find(x => x.tide === t)!.next).toBeDefined()
      }
      const rest = told.at(-1)!.tide
      for (const e of clears)
        expect(e.slack).toBe(e.next ? SPECIAL.slack : e.tide >= rest ? LEARN.rest : TIDE.slack(e.tide))
    }
  })
  it('takes planks off two at a time, with a word for each', async () => {
    const c = await startCannery(1)
    all(c)
    expect(c.rules.breakBoard('pack-1', new Vector3())).toBe(5)
    clearTo(c, 20)
    all(c)
    const before = c.count('board:break')
    expect([1, 2, 3, 4].map(() => c.rules.breakBoard('pack-1', new Vector3()))).toEqual([4, 2, 0, 0])
    expect(
      c
        .of('board:break')
        .slice(before)
        .map(e => e.left),
    ).toEqual([5, 4, 3, 2, 1, 0])
    // An odd one is left when somebody was nailing meanwhile.
    ;(c.rules.boards as Map<string, number>).set('pack-1', 1)
    expect(c.rules.breakBoard('pack-1', new Vector3())).toBe(0)
    expect(c.count('board:break')).toBe(before + 7)
  })
  it('is forgotten in a new run', async () => {
    const c = await startCannery(1)
    clearTo(c, 20)
    c.rules.reset()
    c.step()
    all(c)
    expect(c.rules.breakBoard('pack-1', new Vector3())).toBe(5)
    clearTo(c, 1)
    expect(c.of('tide:clear').at(-1)).toEqual({ tide: 1, slack: TIDE.slack(1) })
  })
  it('lets some of them crawl in', async () => {
    const c = await open(3)
    clearTo(c, 20)
    const told = Object.fromEntries(
      (c.of('tide:clear') as Clear[]).filter(e => e.learned).map(e => [e.learned, e.tide]),
    ) as Record<Habit, number>
    const crawl = (t: { at: { gait: Gait }[] }) => t.at.filter(z => z.gait === 'crawl').length / t.at.length,
      tides = came(c)
    for (const t of tides) if (t.tide <= told.low) expect(crawl(t)).toBe(0)
    const later = tides.filter(t => t.tide > told.low)
    expect(mean(later.map(crawl))).toBeGreaterThan(LEARN.low * 0.6)
    expect(mean(later.map(crawl))).toBeLessThan(LEARN.low * 1.5)
  })
  it('brings each one in on the other side of the one before, also when the player does not stand still', async () => {
    let before = 0,
      same = 0
    for (let seed = 0; seed < 4; seed++) {
      const c = await open(seed),
        p = c.player.position
      let told = false,
        special = false,
        last: Vector3 | null = null
      c.ctx.bus.on('tide:clear', e => {
        if (e.learned === 'sides') told = true
      })
      c.ctx.bus.on('tide:start', e => {
        special = !!e.special
        last = null
      })
      c.ctx.bus.on('zombie:spawn', e => {
        const { inside } = c.world.windows.reduce((a, b) =>
          b.position.distanceToSquared(e.at) < a.position.distanceToSquared(e.at) ? b : a,
        )
        if (last && !special && c.rules.tide > 6) {
          const side = (inside.x - p.x) * (last.x - p.x) + (inside.z - p.z) * (last.z - p.z)
          if (told) expect(side).toBeLessThan(0)
          else {
            before++
            if (side >= 0) same++
          }
        }
        last = inside
      })
      // Back and forth: whoever settles is attacked from two sides on every tide.
      for (let i = 0; c.rules.tide < 16; i++) {
        if (i % 90 === 0) p.x = i % 180 ? 6 : -6
        c.step(1 / 30)
        if (i % 10 === 0) shoot(c)
      }
      expect(told).toBe(true)
    }
    expect(same / before).toBeGreaterThan(0.3)
  })
  it('does not lose anybody when no window on the other side lets them in', async () => {
    let tides = 0
    for (let seed = 0; seed < 4; seed++) {
      const c = await open(seed),
        spawn = c.zombies.spawn.bind(c.zombies),
        p = c.player.position
      clearTo(c, 15)
      const from = c.rules.tide
      // Less than a right angle between any two that are left.
      const way = (w: { inside: Vector3 }) => Math.atan2(w.inside.x - p.x, w.inside.z - p.z),
        only = way(c.world.windows[0]!)
      c.zombies.spawn = (w, o) => (Math.cos(way(w) - only) > 0.72 ? spawn(w, o) : null)
      clearTo(c, from + 3)
      const list = came(c)
      for (const s of c.of('tide:start'))
        if (!s.special && s.tide > from && s.tide < c.rules.tide) {
          tides++
          expect(list.find(t => t.tide === s.tide)!.at.length).toBe(s.total)
        }
    }
    expect(tides).toBeGreaterThan(4)
  })
})

describe('the two special tides are not like the others', () => {
  it('fog has no bursts, comes from all around, and nobody sprints in it', async () => {
    let seen = 0
    const pace: number[] = [],
      after: number[] = []
    for (let seed = 0; seed < 10; seed++) {
      const c = await open(seed)
      clearTo(c, 13)
      for (const t of came(c))
        if (t.special === 'fog') {
          seen++
          const gaps = t.at.slice(1).map((z, i) => z.now - t.at[i]!.now),
            size = BURST.size(t.tide),
            usual = ((size - 1) * BURST.gap(t.tide) + BURST.lull(t.tide)) / size
          pace.push(mean(gaps) / usual)
          if (t.tide < 7) after.push(...gaps.filter((_, i) => (i + 1) % size === 0))
          expect(Math.max(...gaps)).toBeLessThan(usual * 1.3 + DAWDLE)
          expect(spread(t.at)).toBeGreaterThan(0)
          expect(t.at.some(z => z.gait === 'sprint')).toBe(false)
        }
    }
    // As many a minute as a usual burst with the lull after it.
    expect(seen).toBeGreaterThan(3)
    expect(mean(pace)).toBeGreaterThan(0.93)
    expect(mean(pace)).toBeLessThan(1.07)
    // Nor is the wait cut short where a burst would end with nobody left on the floor. Later in a run it is shorter than that anyway.
    expect(Math.max(...after)).toBeGreaterThan(BURST.breath + 0.2)
    for (let n = 3; n < 40; n++)
      for (let r = 0; r < 1; r += 0.01) {
        const g = pickGait(n, r, 'fog')
        expect(['walk', 'run']).toContain(g)
        if (g === 'run') expect(pickGait(n, r)).not.toBe('walk')
      }
  })
  it('leaves a pause between two packs of a rush, also when the first is dead at once', async () => {
    let seen = 0
    for (let seed = 0; seed < 10; seed++) {
      const c = await open(seed)
      for (let i = 0; c.rules.tide < 13; i++) {
        c.step(1 / 30)
        if (i % 10 === 0) shoot(c)
        if (c.rules.special === 'rush' && c.rules.phase === 'rising') shoot(c)
      }
      for (const t of came(c))
        if (t.special === 'rush') {
          const size = BURST.size(t.tide) * SPECIAL.pack.size
          for (let k = size; k < t.at.length; k += size) {
            seen++
            expect(t.at[k]!.now - t.at[k - 1]!.now).toBeGreaterThan(SPECIAL.pack.lull * 0.7 - DAWDLE)
          }
        }
    }
    expect(seen).toBeGreaterThan(5)
  })
  it('a rush comes in packs, each on one side and the next on another', async () => {
    const within: number[] = [],
      between: number[] = []
    for (let seed = 0; seed < 10; seed++) {
      const c = await open(seed)
      for (let i = 0; c.rules.tide < 13; i++) {
        c.step(1 / 30)
        if (c.rules.special !== 'rush' && i % 10 === 0) shoot(c)
        if (c.rules.special === 'rush' && c.rules.phase === 'rising' && c.rules.left <= 24 && i % 10 === 0) shoot(c)
      }
      for (const t of came(c))
        if (t.special === 'rush') {
          const size = BURST.size(t.tide) * SPECIAL.pack.size,
            first = t.at.slice(0, size)
          if (first.length < size) continue
          expect(first.at(-1)!.now - first[0]!.now).toBeLessThan(size * BURST.gap(t.tide) * SPECIAL.pack.gap * 1.3)
          within.push(spread(first))
          if (t.at[size]) between.push(across(first.at(-1)!.angle, t.at[size].angle))
        }
    }
    // One pack may spread out where a side has few windows. All together do not: 0 is what comes of chance.
    expect(within.length).toBeGreaterThan(3)
    expect(mean(within)).toBeLessThan(-0.4)
    expect(mean(between)).toBeGreaterThan(0.3)
  })
})
/** The clock of the tests is a thirtieth of a second. */
const DAWDLE = 0.05
