// The boards of what cuts: the price, what they say to somebody who has it already, the fuel, and what a kill with it pays.
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { WeaponStats } from '../../src/contract.ts'
import { SCRIP } from '../../src/rules/table.ts'
import { GUNS, startCannery } from '../../tools/rules/cannery.ts'
import { BLADES } from '../../src/weapons/blades.ts'
import { by, press, risen, standAt } from './kit.ts'

/** The pretend cannery knows only guns, and its balance player has to stay with them. Try each blade in place of the pump. */
async function shop(id: 'machete' | 'saw' | 'cleaver') {
  const c = await startCannery(),
    rack = by(c.world.wallWeapons, 'wall-pump') as { weapon: string }
  ;(c.weapons as { stats: Record<string, WeaponStats> }).stats = { ...GUNS, [id]: BLADES[id]!.stats }
  rack.weapon = id
  const slots = c.weapons.slots as (null | { id: string; mag: number; reserve: number })[]
  Object.assign(c.ctx.weapons, {
    give: (w: string) => {
      slots[1] = { id: w, mag: BLADES[w]!.stats.mag, reserve: 0 }
    },
    refill: (w: string) => {
      const s = slots.find(x => x?.id === w)
      if (s) s.mag = BLADES[w]!.stats.mag
    },
  })
  standAt(c, rack as never)
  c.step()
  return { c, slots }
}
describe('a board with a blade', () => {
  it.each(['saw', 'machete', 'cleaver'] as const)('offers no gun upgrade for a full %s', async id => {
    const { c } = await shop(id)
    expect(c.ctx.weapons.overhaul).toBeTypeOf('function')
    c.rules.earn(10000, 'kill')
    c.step()
    press(c)
    expect(c.rules.asks!('wall-pump')).toBe(-1)
    expect(c.rules.prompt?.can).toBe(false)
  })
  it('signs out the Dock Cleaver on starting scrip and never charges for rounds', async () => {
    const { c, slots } = await shop('cleaver')
    expect(c.rules.prompt).toMatchObject({ kind: 'weapon', cost: 300, can: true, label: 'Sign out the Dock Cleaver' })
    press(c)
    expect(slots[1]).toMatchObject({ id: 'cleaver', mag: 0, reserve: 0 })
    expect(c.rules.prompt).toMatchObject({ can: false, label: 'The Dock Cleaver gets no sharper' })
    press(c)
    expect(c.rules.scrip).toBe(200)
    expect(c.of('buy')).toHaveLength(1)
  })
  it('sells the machete once, and never anything for it', async () => {
    const { c, slots } = await shop('machete')
    expect(c.rules.prompt).toMatchObject({ kind: 'weapon', cost: 600, can: false, label: 'Sign out the Kelpcutter' })
    c.rules.earn(5000, 'kill')
    c.step()
    press(c)
    expect(slots[1]!.id).toBe('machete')
    expect(c.rules.scrip).toBe(4900)
    expect(c.rules.prompt).toMatchObject({ can: false, label: 'The Kelpcutter gets no sharper' })
    press(c)
    press(c)
    expect(c.rules.scrip).toBe(4900)
    expect(c.of('buy')).toHaveLength(1)
  })
  it('fills the tank of the saw for its price, and not when it is full', async () => {
    const { c, slots } = await shop('saw')
    c.rules.earn(5000, 'kill')
    c.step()
    press(c)
    expect(c.rules.scrip).toBe(3300)
    expect(c.rules.prompt).toMatchObject({
      kind: 'ammo',
      cost: 700,
      can: false,
      label: 'Fill the tank of the Keelhauler',
    })
    press(c)
    expect(c.rules.scrip).toBe(3300)
    slots[1]!.mag = 12.5
    c.step()
    expect(c.rules.prompt).toMatchObject({ can: true })
    press(c)
    expect(slots[1]!.mag).toBe(100)
    expect(c.rules.scrip).toBe(2600)
  })
  it('a kill with one pays less on top than the knife does', async () => {
    const c = await risen()
    ;(c.weapons as { stats: Record<string, WeaponStats> }).stats = { ...GUNS, machete: BLADES.machete!.stats }
    const pay = (weapon: string) => {
      const b = c.zombies.bodies.find(z => z.state !== 'dying' && z.state !== 'gone')!,
        was = c.rules.scrip
      c.zombies.damage(c.aim(b, 'torso'), 1e9, { weapon, dir: new Vector3(0, 0, -1), push: 0, by: 'melee' })
      return c.rules.scrip - was
    }
    const knife = pay('knife'),
      blade = pay('machete')
    expect(knife - blade).toBe(SCRIP.melee - SCRIP.blade)
    expect(SCRIP.blade).toBeGreaterThan(0)
  })
})
