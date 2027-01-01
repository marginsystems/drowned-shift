import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type PerkId } from '../../src/contract.ts'
import { EAT } from '../../src/stations/lockers.ts'
import { dice, hall } from './hall.ts'

describe('tins and pickups', () => {
  it('open the locker of every tin rules says is eaten, and no other', () => {
    const all: PerkId[] = ['ironbelly', 'quickhands', 'sealegs', 'secondwind']
    const { fake, stations, quick: run } = hall()
    for (let seed = 1; seed <= 10; seed++) {
      const roll = dice(seed)
      for (let i = 0; i < 20; i++) {
        const p = all[Math.floor(roll() * 4)]
        if (roll() < 0.9) fake.perk(p, roll() < 0.6)
        else stations.reset()
        run(roll())
      }
      run(3)
      for (const p of all) expect(stations.lockers.open(p), `${seed} ${p}`).toBe(fake.rules.perks.has(p))
      fake.rules.perks.clear()
      stations.reset()
      for (const p of all) expect(stations.lockers.open(p)).toBe(false)
    }
  })
  it('show on their number cards what rules asks, at every moment', () => {
    const { fake, stations, run } = hall(),
      kinds = ['secondwind', 'sealegs', 'quickhands', 'ironbelly'] as const,
      prices: Record<string, number> = { secondwind: 1500, sealegs: 2000, quickhands: 2500, ironbelly: 3000 }
    const cards = (p: PerkId) => {
      const root = fake.ctx.scene.getObjectByName(`tin:tin-${p}`)!,
        out: string[] = []
      for (const c of stations.look.solid.placed) {
        let o: THREE.Object3D | null = c.o
        if (c.o.name !== 'locker-card') continue
        while (o && o !== root) o = o.parent
        if (o) {
          out.push(c.form > 9 ? ' ' : String(c.form))
          expect(c.mesh!.getGeometryIdAt(c.id)).toBe(c.ids[c.form])
        }
      }
      return out.join('')
    }

    expect(kinds.map(cards)).toEqual(['     ', '     ', '     ', '     '])
    fake.rules.prompt = { id: 'tin-sealegs', kind: 'perk', label: '', cost: 750, can: true, hold: 0 }
    run(STEP)
    expect(kinds.map(cards)).toEqual(['     ', '  750', '     ', '     '])

    fake.rules.prompt = null
    run(STEP)
    expect(cards('sealegs')).toBe('     ')
    fake.rules.priceOf = p => prices[p]
    run(STEP)
    expect(kinds.map(cards)).toEqual([' 1500', ' 2000', ' 2500', ' 3000'])
    prices.secondwind = 3000
    fake.perk('secondwind')
    run(STEP)
    expect(cards('secondwind')).toBe(' 3000')

    prices.secondwind = 10500
    run(STEP)
    expect(cards('secondwind')).toBe('10500')
    prices.secondwind = 1500
    fake.rules.perks.clear()
    stations.reset()
    expect(kinds.map(cards)).toEqual([' 1500', ' 2000', ' 2500', ' 3000'])
  })
  it('keep the gun down through the whole meal, although rules lets go of it in the step in which the tin is bought', () => {
    const { fake, stations, run } = hall(),
      down = () => fake.busy.at(-1) ?? false,
      { weapons } = fake.ctx

    const buy = (perk: PerkId) => {
      fake.rules.progress = 0.9
      weapons.setBusy(true)
      run(STEP)
      fake.rules.progress = 0
      fake.perk(perk)
      weapons.setBusy(false)
    }
    buy('sealegs')
    expect(down()).toBe(false)
    for (let t = 0; t < EAT.total - 0.1; t += STEP) {
      run(STEP)
      expect(stations.lockers.eating).toBe(true)
      expect(down(), `after ${t.toFixed(2)} s`).toBe(true)
    }
    run(0.3)
    expect(stations.lockers.eating).toBe(false)
    expect(down()).toBe(false)

    buy('quickhands')
    run(1)
    weapons.setBusy(true)
    run(STEP)
    weapons.setBusy(false)
    run(STEP)
    expect(down()).toBe(true)

    fake.rules.progress = 0.4
    weapons.setBusy(true)
    run(2)
    expect(stations.lockers.eating).toBe(false)
    expect(down()).toBe(true)
    fake.rules.progress = 0
    weapons.setBusy(false)
    run(STEP)
    expect(down()).toBe(false)

    buy('ironbelly')
    run(0.5)
    fake.rules.progress = 0.5
    stations.reset()
    expect(down()).toBe(false)
    fake.rules.progress = 0
  })
  it('keep both hands busy while a tin is eaten, and always let go', () => {
    const { fake, stations, run } = hall()
    fake.perk('sealegs')
    run(1)
    expect(fake.busy).toEqual([true])
    run(2)
    expect(fake.busy).toEqual([true, false])
    fake.perk('ironbelly')
    run(0.5)
    stations.reset()
    expect(fake.busy.at(-1)).toBe(false)
    expect(stations.lockers.eating).toBe(false)
  })
})
