import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createAction } from '../../src/weapons/action.ts'
import { GUNS } from '../../src/weapons/table.ts'

/** Health of the drowned, from docs/DESIGN.md. */
const health = (tide: number) => (tide < 10 ? 90 + 55 * (tide - 1) : (90 + 55 * 8) * 1.09 ** (tide - 9))
const WALL = ['lever', 'pump', 'smg', 'carbine', 'lmg'].map(id => GUNS[id].stats)
const shot = (s: (typeof WALL)[0]) => s.damage * s.pellets
/** Seconds from the first shot to the one that kills, all in the chest and close by. */
const kill = (s: (typeof WALL)[0], tide: number) => ((Math.ceil(health(tide) / shot(s)) - 1) * 60) / s.rpm
/** Damage a second over a whole magazine and its reload. */
const steady = (s: (typeof WALL)[0]) => (s.mag * shot(s)) / ((s.mag * 60) / s.rpm + s.reload)

describe('balance', () => {
  it('gives more for a higher price', () => {
    for (let i = 1; i < WALL.length; i++) {
      expect(WALL[i].cost, WALL[i].name).toBeGreaterThan(WALL[i - 1].cost)
      expect(steady(WALL[i]), WALL[i].name).toBeGreaterThan(steady(WALL[i - 1]) * 1.1)
    }
  })
  it('sells for the first 500 scrip a gun that kills with one shot on tides 1 and 2', () => {
    const first = WALL.filter(s => s.cost <= 500)
    expect(first.map(s => s.id)).toEqual(['lever'])
    for (const tide of [1, 2]) expect(kill(first[0], tide)).toBe(0)
  })
  it('kills one body on tide 9 within 3 seconds with one magazine on magazine-fed guns', () => {
    for (const s of WALL)
      if (s.id !== 'pump') {
        expect(kill(s, 9), s.name).toBeLessThan(3)
        expect(Math.ceil(health(9) / shot(s)), s.name).toBeLessThanOrEqual(s.mag)
      }
  })
  it('kills on tide 9 in three shots within 3.25s including the break, both inserts and lock', () => {
    const gun = GUNS.pump,
      { id, mag, reserve } = gun.stats
    const slot = { id, mag, reserve },
      shots: number[] = []
    let time = 0
    const a = createAction({
      shoot() {
        shots.push(time)
      },
      dry() {},
      stage() {},
      cycle() {},
      lot: () => Infinity,
      jam() {},
    })
    a.take(gun, slot)
    for (; time < 3.25 && shots.length * shot(gun.stats) < health(9); time += STEP)
      a.step(STEP, !a.busy && !!slot.mag && a.wait <= STEP, false, true)
    expect(shots).toHaveLength(3)
    expect(shots.length * shot(gun.stats)).toBeGreaterThanOrEqual(health(9))
    expect([slot.mag, slot.reserve]).toEqual([1, reserve - 2])
  })
  it('sells rounds for half the price of the gun', () => {
    for (const { stats: s } of Object.values(GUNS)) expect(s.ammoCost, s.name).toBe(s.cost / 2)
  })
})
