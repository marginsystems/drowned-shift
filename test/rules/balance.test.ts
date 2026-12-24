// Not whether the game is fair, only that a change has not thrown it over: a few runs of each player with wide limits.
// The real numbers come from tools/rules/simulate.ts with 200 seeds.
import { describe, expect, it } from 'vitest'
import { PLAYERS, play, type Run } from '../../tools/rules/simulate.ts'

/** Twelve runs, stopped at tide `last` to keep this short. */
const twelve = async (name: string, last: number) => { const runs: Run[] = []; for (let seed = 1; seed <= 12; seed++) runs.push(await play(PLAYERS[name]!, seed, last)); return runs }
const share = (runs: Run[], yes: (r: Run) => boolean) => runs.filter(yes).length / runs.length

describe('balance', () => {
  it('a beginner sees some tides and does not get far', async () => {
    const runs = await twelve('beginner', 14)
    expect(share(runs, r => r.tide >= 4)).toBeGreaterThan(0.7); expect(share(runs, r => r.tide <= 9)).toBeGreaterThan(0.7)
  }, 60000)
  it('a decent player gets further, and can buy what a run needs', async () => {
    const runs = await twelve('decent', 10)
    expect(share(runs, r => r.tide >= 8)).toBeGreaterThan(0.6)
    // A wall weapon and a door by tide 3; by tide 6 a tin or two pulls of the crane as well.
    expect(share(runs, r => r.earned[3]! >= 600 + 750)).toBe(1); expect(share(runs, r => (r.earned[6] ?? 0) >= 600 + 750 + 1800)).toBeGreaterThan(0.8)
  }, 60000)
  it('a very good one gets through the first ten', async () => {
    const runs = await twelve('good', 10)
    expect(share(runs, r => r.tide >= 10)).toBeGreaterThan(0.75)
  }, 60000)
  it('who stands in a corner does not live long', async () => {
    const runs = await twelve('holds a corner', 10)
    expect(share(runs, r => r.tide <= 6)).toBe(1)
  }, 60000)
  it('the same seed is the same run', async () => { expect(await play(PLAYERS.decent!, 5, 6)).toEqual(await play(PLAYERS.decent!, 5, 6)) }, 60000)
})
