import { describe, expect, it } from 'vitest'
import { pilotRuns, table } from '../../tools/rules/compare.ts'

const tides = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ tide: i + 1, seconds: 60 + i, earned: 1000 * (i + 1), hurt: 10 * i }))

describe('the pilot beside the simulation', () => {
  it('counts only runs that ended by dying, with the scrip each tide started with', () => {
    const runs = pilotRuns({
      runs: [
        { screen: 'over', tide: 3, bad: [], tides: tides(3) },
        { screen: 'play', tide: 9, bad: [], tides: tides(9) },
      ],
    })
    expect(runs).toHaveLength(1)
    expect(runs[0]!.earned.slice(1)).toEqual([500, 1500, 3500])
    expect(runs[0]!.seconds.slice(1), 'a tide nobody finished has no length').toEqual([60, 61])
  })
  it('has a row for every tide up to the median of the pilot', () => {
    const real = pilotRuns({ runs: [2, 3, 4].map(tide => ({ screen: 'over', tide, bad: [], tides: tides(tide) })) })
    const text = table(real, real)
    expect(text).toContain('(3 runs)')
    expect(text).toContain('**3** in the median')
    expect(text.split('\n').at(-1)).toMatch(/^\| 3 \| 3,500 \| 3,500 \|/)
    expect(text).not.toMatch(/NaN|undefined/)
    expect(text).not.toContain('left out')
    expect(table(real, real, 2)).toContain('2 more of the pilot ran out of time')
  })
})
