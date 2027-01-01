import { afterEach, describe, expect, it } from 'vitest'
import { DRILLED, DRILLS } from '../../src/weapons/drills.ts'
import { WATCH, WATCH_AGAIN } from '../../src/weapons/drills/breakwater.ts'
import { CALL } from '../../src/weapons/drills/distress.ts'
import { HORN, HORN_AGAIN } from '../../src/weapons/drills/foghorn.ts'
import { GAFF } from '../../src/weapons/drills/gaffer.ts'
import { LONG } from '../../src/weapons/drills/longshoreman.ts'
import { NET, AGAIN } from '../../src/weapons/drills/netmender.ts'
import { TALLY } from '../../src/weapons/drills/tallyman.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { CUES, SECOND, type Frame, type Now } from '../../src/weapons/moves.ts'
import type { Key, Reach } from '../../src/weapons/reach.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { GULL, PAIR } from '../../src/weapons/twinload.ts'
import { reload, pause, IDS, LOWERED, WAYS } from './handled.ts'
import { seen, shows } from './picture.ts'

afterEach(pause)

const now = (o: Partial<Now>) =>
  ({
    stage: 'none',
    part: 0,
    since: 9,
    mag: 5,
    empty: false,
    level: 0,
    own: undefined,
    aimed: 0,
    interval: 0.1,
    cycle: 0,
    tuck: 0,
    ...o,
  }) as Now
function at(o: Partial<Now>) {
  let bolt = 0,
    keys: Key[] = [],
    t = 0
  const gun = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
    h = HOLDS.sidearm.hip
  const arms = {
    hand: (name: string, k: Key[], on: number) => {
      if (name === 'left') {
        keys = k
        t = on
      }
    },
    toss() {},
  } as unknown as Reach
  const frame = {
    gun,
    hip: [h.x, h.y, h.z, h.rx, h.ry, h.rz],
    arms,
    part: (name: string, _x = 0, _y = 0, z = 0) => {
      if (name === 'bolt') bolt += z
    },
    hide() {},
    hold() {},
    spin() {},
  } as unknown as Frame
  DRILLS.sidearm(now(o), frame)
  return { gun, bolt, takes: keys.filter(k => k.t <= t).at(-1)?.take, next: keys.find(k => k.t >= t)?.take }
}
const far = (g: Frame['gun']) => Math.hypot(g.x, g.y, g.z) + 0.2 * Math.hypot(g.rx, g.ry, g.rz)

describe('a jammed Tallyman in the new arms', () => {
  it('goes up once and down once, without a jump', () => {
    for (const calm of [false, true]) {
      const way: number[] = []
      for (let i = 0; i <= 60; i++) way.push(far(at({ stage: 'clear', part: i / 60, jam: true, calm }).gun))
      for (let i = 1; i <= 60; i++) way.push(far(at({ stage: 'back', part: i / 60, calm }).gun))
      expect(way[0], `${calm}`).toBeLessThan(0.01)
      expect(way.at(-1), `${calm}`).toBeLessThan(0.01)
      expect(Math.max(...way)).toBeGreaterThan(0.1)
      const most = Math.max(...way)
      for (let i = 1; i < way.length; i++) {
        expect(Math.abs(way[i] - way[i - 1]), `${calm} ${i}`).toBeLessThan(most * 0.12)
        if (i < 24) expect(way[i]).toBeGreaterThanOrEqual(way[i - 1] - most * 0.02)
      }

      for (let i = 27; i < 58; i++) expect(way[i] / most, `${calm} ${i}`).toBeGreaterThan(0.75)
    }
  })
  it('has the hand at the slide for as long as it is drawn, and a bolt that comes from half open', () => {
    const half = at({ jam: true }).bolt
    expect(half).toBeCloseTo(0.017, 3)
    for (let i = 26; i < 51; i++) {
      const m = at({ stage: 'clear', part: i / 60, jam: true })
      expect(m.takes, `${i}`).toBe('slide')
      expect(m.bolt, `${i}`).toBeGreaterThanOrEqual(half - 1e-9)
    }
    expect(at({ stage: 'clear', part: 0.8, jam: true }).bolt).toBeCloseTo(0.034, 3)
    expect(at({ stage: 'back', part: 0 }).bolt).toBeCloseTo(0, 6)
    expect(at({ stage: 'back', part: 1 }).takes).toBe('gun')
  })
})

it('has every way of a hand in the order of its clock, and the palm at the magazine when the second blow is heard', () => {
  expect(GUNS.harpoon.stats.mag).toBe(1)
  const lists = [
    ...Object.values(TALLY),
    ...Object.values(GULL),
    ...Object.values(PAIR),
    ...Object.values(NET),
    ...Object.values(LONG),
    ...Object.values(AGAIN),
    ...Object.values(WATCH),
    ...Object.values(GAFF),
    ...Object.values(CALL),
    ...Object.values(WATCH_AGAIN),
    ...Object.values(HORN),
    ...Object.values(HORN_AGAIN),
  ].filter((l): l is Key[] => Array.isArray(l) && !!(l[0] as Key).take)
  expect(lists.length).toBeGreaterThan(12)
  for (const l of lists)
    for (let i = 1; i < l.length; i++) expect(l[i].t, l.map(k => k.t).join(' ')).toBeGreaterThan(l[i - 1].t)
  for (const [l, at] of [
    [AGAIN.left, 2 + SECOND.smg],
    [AGAIN.leftBare, 3 + SECOND.smg],
    [WATCH_AGAIN.left, 2 + SECOND.carbine],
    [WATCH_AGAIN.leftBare, 3 + SECOND.carbine],
    [HORN_AGAIN.left, 2 + SECOND.lmg],
    [HORN_AGAIN.leftBare, 3 + SECOND.lmg],
  ] as const) {
    const k = l.find(k => k.t === at)!
    expect(k.take).toBe(l === HORN_AGAIN.left || l === HORN_AGAIN.leftBare ? 'gun' : 'foot')
    expect(k.off).toBeUndefined()
  }
})

it('times the common sounds to the same motion in both sets of hands', () => {
  const falls: Record<string, number> = { smg: 0.66, carbine: 0.62 }
  for (const id of IDS)
    expect(DRILLED[id] ?? [], id).toEqual(
      (CUES[id] ?? [])
        .filter(c => id !== 'sidearm' || c.what !== 'spin')
        .map(c => (c.what === 'drop' ? { ...c, at: falls[id] ?? c.at } : c)),
    )
})

describe('the arms on the guns', () => {
  it.each([
    ...WAYS.map(w => [...w, true] as const),
    ...WAYS.filter(w => LOWERED.includes(w[0])).map(w => [...w, false] as const),
  ])(
    '%s, empty %s, level %i, fewer flashes %s: the gun goes down out of the picture, and nothing crosses it',
    async (id, empty, level, calm) => {
      let looks = 0,
        hand = 0,
        gun = 0
      await reload(id, empty, level, p => {
        p.ctx.settings.fewerFlashes = calm
        if (p.stage !== 'out') return
        p.ctx.scene.updateMatrixWorld(true)
        looks++
        if (seen(p)) hand++

        if (shows(p)) gun++
      })
      expect(looks).toBeGreaterThan(0)
      expect(hand, 'looks with a hand in the picture').toBe(0)
      expect(gun, 'looks with the gun in the picture').toBe(0)
    },
  )
})
