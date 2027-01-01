// The Tallyman in the new arms when it has jammed: one way to the bolt and one way back, and the hand is at the slide while it is drawn.
import { describe, expect, it } from 'vitest'
import { DRILLS } from '../../src/weapons/drills.ts'
import type { Frame, Now } from '../../src/weapons/moves.ts'
import { type Key, type Reach } from '../../src/weapons/reach.ts'
import { HOLDS } from '../../src/weapons/holds.ts'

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
    h = HOLDS.sidearm!.hip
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
  DRILLS.sidearm!(now(o), frame)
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
        expect(Math.abs(way[i]! - way[i - 1]!), `${calm} ${i}`).toBeLessThan(most * 0.12)
        if (i < 24) expect(way[i]!).toBeGreaterThanOrEqual(way[i - 1]! - most * 0.02)
      }
      // From the hand at the slide until it lets go, the gun stays where it is.
      for (let i = 27; i < 58; i++) expect(way[i]! / most, `${calm} ${i}`).toBeGreaterThan(0.75)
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
