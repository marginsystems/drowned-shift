import type { Gait } from '../../src/contract.ts'
import { describe, expect, it } from 'vitest'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, stage } from './stage.ts'

type Dress = NonNullable<Parameters<typeof stage>[0]>['dress']
/** Six at a time after a player who walks through the rooms, for a minute in each of `seeds` runs: how fast they come, and how often they strike. */
function chased(gait: Gait, o: { captured?: boolean; dress?: NonNullable<Dress> }, seeds: number) {
  let way = 0,
    time = 0,
    hurt = 0
  for (let seed = 1; seed <= seeds; seed++) {
    const s = stage({ seed, walk: true, boards: 0, ...o }),
      at = new Map<number, [number, number]>()
    let n = 0
    s.rules.tide = 6
    for (let i = 0; i < 3600; i++) {
      s.player.health = 100
      s.step()
      if (s.sim.alive < 6 && i % 60 === 0) s.spawn(s.world.windows[n++ % 3].id, gait, 1e6)
      for (const z of s.sim.list as Drowned[]) {
        const p = at.get(z.id)
        if (z.state !== 'chase') {
          at.delete(z.id)
          continue
        }
        if (p) {
          way += Math.hypot(z.position.x - p[0], z.position.z - p[1])
          time += 1 / 60
          p[0] = z.position.x
          p[1] = z.position.z
        } else at.set(z.id, [z.position.x, z.position.z])
      }
    }
    hurt += s.stats.hurt
  }
  return { speed: way / time, hurt: hurt / seeds }
}

describe('whoever has other clips plays the same game', () => {
  // Clips that cover the same ground in half the time. Without a common pace these could be hurried to 6 m/s, and never go below 2.
  const swift: Dress = f => {
    for (const n of f.cast.run) {
      const c = f.clips.get(n)!
      f.clips.set(`swift_${n}`, { ...c, name: `swift_${n}`, seconds: c.seconds / 2, speed: c.speed * 2 })
    }
    f.cast = { ...f.cast, run: f.cast.run.map(n => `swift_${n}`) }
  }
  it('a gait with a longer stride brings nobody sooner', () => {
    const free = chased('run', {}, 5),
      fast = chased('run', { dress: swift }, 5)
    expect(fast.speed / free.speed).toBeGreaterThan(0.95)
    expect(fast.speed / free.speed).toBeLessThan(1.05)
  }, 60000)

  it.skipIf(!captured).each([
    ['walk', 0.05],
    ['run', 0.05],
    ['sprint', 0.06],
  ] as const)(
    'the captured ones are as fast as the free ones, and strike as often: %s',
    (gait, off) => {
      const free = chased(gait, {}, 8),
        own = chased(gait, { captured: true }, 8)
      expect(Math.abs(own.speed / free.speed - 1)).toBeLessThan(off)
      expect(Math.abs(own.hurt / free.hurt - 1)).toBeLessThan(0.12)
    },
    120000,
  )
})
