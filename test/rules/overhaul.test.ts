import { describe, expect, it } from 'vitest'
import type { Weapons } from '../../src/contract.ts'
import { OVERHAUL, USE } from '../../src/rules/table.ts'
import { GUNS, startCannery } from '../../tools/rules/cannery.ts'
import { by, press, standAt } from './kit.ts'

/** In front of the carbine's tool board with that gun, all of its rounds and a good deal of scrip. */
async function owner(scrip = 1e6) {
  const c = await startCannery()
  standAt(c, by(c.world.wallWeapons, 'wall-carbine'))
  c.rules.earn(GUNS.carbine!.cost, 'kill')
  c.step()
  press(c)
  expect(c.weapons.has('carbine')).toBe(true)
  c.rules.spend(c.rules.scrip)
  if (scrip) c.rules.earn(scrip, 'kill')
  c.step()
  const slot = () => c.weapons.slots.find(s => s?.id === 'carbine')!
  const hold = (seconds = USE.hold.overhaul + 0.1) => {
    c.play.use = true
    c.run(seconds)
    c.play.use = false
    c.step()
  }
  return { c, slot, hold }
}

describe('an overhaul', () => {
  it('costs more and does more each time', () => {
    const { price, damage } = OVERHAUL
    expect(damage).toHaveLength(price.length)
    for (let i = 0; i < price.length; i++) {
      expect(price[i]!).toBeGreaterThan(price[i - 1] ?? Math.max(...Object.values(GUNS).map(g => g.cost)))
      expect(damage[i]!).toBeGreaterThan(damage[i - 1] ?? 1)
    }
  })
  it('is offered at the board of a gun one owns, level after level, and then no more', async () => {
    const { c, slot, hold } = await owner(),
      before = slot(),
      all = OVERHAUL.price.reduce((a, b) => a + b, 0),
      { scrip } = c.rules
    OVERHAUL.price.forEach((cost, i) => {
      expect(c.rules.prompt).toMatchObject({
        kind: 'weapon',
        id: 'wall-carbine',
        label: `Overhaul the ${GUNS.carbine!.name} to hit harder`,
        cost,
        can: true,
        hold: USE.hold.overhaul,
      })
      hold()
      expect(slot()).toMatchObject({ level: i + 1, times: OVERHAUL.damage[i] })
      expect(c.of('buy').at(-1)).toMatchObject({ kind: 'weapon', id: 'carbine', cost, level: i + 1 })
    })
    expect(c.rules.scrip).toBe(scrip - all)
    expect(c.rules.prompt).toMatchObject({ kind: 'ammo', can: false })
    hold()
    expect(c.rules.scrip).toBe(scrip - all)
    // The same gun in the same slot with the same rounds, and never handed out anew.
    expect(slot()).toBe(before)
    expect(slot()).toMatchObject({ mag: GUNS.carbine!.mag, reserve: GUNS.carbine!.reserve })
  })
  it('comes after the rounds, and a second press for them does not spend on it', async () => {
    const { c, slot, hold } = await owner(),
      { scrip } = c.rules
    slot().reserve--
    c.step()
    expect(c.rules.prompt).toMatchObject({ kind: 'ammo', can: true, hold: 0 })
    press(c)
    press(c)
    press(c)
    c.run(0.3)
    expect(slot().reserve).toBe(GUNS.carbine!.reserve)
    expect(c.rules.scrip).toBe(scrip - GUNS.carbine!.ammoCost)
    expect(slot().level).toBeUndefined()
    // Nor does a key that has stayed down since then.
    slot().reserve--
    c.step()
    hold(5)
    expect(c.of('buy').map(b => b.kind)).toEqual(['weapon', 'ammo', 'ammo'])
    expect(slot().level).toBeUndefined()
    hold(USE.hold.overhaul * 0.6)
    expect(slot().level).toBeUndefined()
    expect(c.rules.progress).toBe(0)
    c.play.use = true
    c.run(0.5)
    expect(c.weapons.busy).toBe(true)
    c.run(USE.hold.overhaul)
    expect(slot().level).toBe(1)
    expect(c.rules.progress).toBe(0)
  })
  it('takes one level for one press, and says so when the scrip does not reach', async () => {
    const { slot, hold } = await owner()
    hold(USE.hold.overhaul * 3)
    expect(slot().level).toBe(1)
    const poor = await owner(OVERHAUL.price[0]! - 10)
    expect(poor.c.rules.prompt).toMatchObject({ kind: 'weapon', can: false })
    poor.hold()
    expect(poor.c.of('buy:refused')).toMatchObject([{ reason: 'scrip' }])
    expect(poor.slot().level).toBeUndefined()
  })
  it('is gone with the gun, and at a new start', async () => {
    const { c, slot, hold } = await owner()
    hold()
    expect(slot().level).toBe(1)
    c.weapons.give('pump')
    expect(c.weapons.has('carbine')).toBe(false)
    c.step()
    expect(c.rules.prompt).toMatchObject({ kind: 'weapon', cost: GUNS.carbine!.cost, hold: 0 })
    press(c)
    expect(slot().level).toBeUndefined()
    expect(c.rules.prompt).toMatchObject({ kind: 'weapon', cost: OVERHAUL.price[0] })
    c.reset()
    expect(c.weapons.slots.every(s => !s?.level)).toBe(true)
  })
  it('is not offered while the weapons part cannot do it', async () => {
    const { c } = await owner()
    delete (c.ctx.weapons as Weapons).overhaul
    c.step()
    expect(c.rules.prompt).toMatchObject({ kind: 'ammo', can: false })
  })
})
