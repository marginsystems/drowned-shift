import { describe, expect, it } from 'vitest'
import { DIRECTOR, OVERHAUL, SPECIAL, TIDE } from '../../src/rules/table.ts'
import { GUNS, startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { by, clearTo, press, shoot, standAt } from './kit.ts'

// Stop on the step the marked runner rises, leaving just him in the room.
function waitForForeman(c: Cannery) {
  for (let i = 0; i < 90 * 30; i++) {
    c.step(1 / 30)
    if (c.rules.foreman) {
      expect(c.zombies.bodies[0]?.id).toBe(c.rules.foreman.id)
      return c.zombies.bodies[0]!
    }
    shoot(c)
  }
  throw new Error('No Foreman in 90 seconds')
}

describe('the Foreman', () => {
  it('takes exactly one place in each tide, even the special one', async () => {
    const c = await startCannery(),
      tides = SPECIAL.from + SPECIAL.first - 1
    expect(clearTo(c, tides)).toBe(true)
    const waves = c.of('tide:start'),
      spawns = c.of('zombie:spawn'),
      rises = c.of('foreman:rise')
    expect(waves.some(w => w.special)).toBe(true)
    expect(rises).toHaveLength(tides)
    let start = 0
    waves.forEach(({ total }, index) => {
      const spot = spawns.slice(start, start + total).findIndex(s => s.id === rises[index]!.id)
      expect(spot).toBeGreaterThan(0)
      expect(spot).toBeLessThan(total - 1)
      expect(spawns[start + spot]).toMatchObject({ ...rises[index], gait: 'run' })
      if (index < 2)
        expect(spawns.slice(start, start + total).filter(z => z.gait !== 'walk')).toEqual([spawns[start + spot]])
      start += total
    })
    expect(start).toBe(spawns.length)
    expect(c.of('foreman:down').map(e => e.id)).toEqual(rises.map(e => e.id))
  })

  it('retries a refused slot, then awards one key at the lethal hit', async () => {
    const c = await startCannery(),
      spawn = c.zombies.spawn
    let refused = false
    c.zombies.spawn = (at, o) => {
      if (!refused && o.gait === 'run') {
        refused = true
        return null
      }
      return spawn(at, o)
    }
    const b = waitForForeman(c)
    expect(refused).toBe(true)
    expect(c.count('foreman:rise')).toBe(1)
    expect(c.rules.foreman).toEqual({ id: b.id, maxHealth: b.health })
    expect(b.health).toBeGreaterThan(TIDE.health(1))
    shoot(c, b.health - 1)
    expect(c.rules.key).toBe(false)
    expect(c.rules.foreman?.maxHealth).toBe(b.full)
    shoot(c, 1, 'head')
    const died = c.of('zombie:die').at(-1)!
    c.bus.emit('zombie:die', died)
    expect(c.of('foreman:down')).toEqual([{ id: b.id, at: died.point }])
    expect(c.rules.foreman).toBeNull()
    expect(c.rules.key).toBe(true)
  })

  it.each(['Dead Calm', 'lost body'])('gives no key or service for a %s removal', async why => {
    const c = await startCannery(),
      b = waitForForeman(c),
      gun = c.weapons.slots[0]!
    gun.reserve = 1
    if (why === 'Dead Calm') c.zombies.killAll('pickup')
    else {
      b.position.y = DIRECTOR.lost - 1
      c.step()
    }
    c.step()
    expect(c.rules.foreman).toBeNull()
    expect(c.rules.key).toBe(false)
    expect(c.count('foreman:down')).toBe(0)
    expect(gun.reserve).toBe(1)
    expect(c.rules.asks!('freezer')).toBe(750)
  })

  it('opens one chosen door with an empty purse, refills both guns and upgrades only the active one', async () => {
    const c = await startCannery()
    waitForForeman(c)
    shoot(c, 1e9, 'torso', 'melee')
    c.rules.spend(c.rules.scrip)
    c.weapons.give('pump')
    const pistol = c.weapons.slots[0]!,
      pump = c.weapons.slots[1]!
    pistol.reserve = pump.reserve = 0
    standAt(c, by(c.world.doors, 'freezer'))
    c.step()
    expect(c.rules.prompt).toMatchObject({
      kind: 'door',
      id: 'freezer',
      can: true,
      cost: 0,
      label: expect.stringMatching(/resupply/i),
    })
    expect(c.rules.asks!('shutter')).toBe(0)
    expect(pump.reserve).toBe(0)
    press(c)
    press(c)
    expect(c.of('buy')).toMatchObject([
      { kind: 'door', id: 'freezer', cost: 0 },
      { kind: 'weapon', id: 'pump', cost: 0, level: 1 },
    ])
    expect(c.count('door:open')).toBe(1)
    expect(pistol.reserve).toBe(GUNS.sidearm!.reserve)
    expect(pistol.level).toBeUndefined()
    expect(pump).toMatchObject({ reserve: GUNS.pump!.reserve, times: OVERHAUL.damage[0] })
    expect(c.rules.scrip).toBe(0)
    expect(c.rules.key).toBe(false)
    expect(c.rules.asks!('freezer')).toBe(-1)
    expect(c.rules.asks!('shutter')).toBe(1000)
    standAt(c, by(c.world.doors, 'shutter'))
    press(c)
    expect(c.count('door:open')).toBe(1)
    expect(c.of('buy:refused').at(-1)?.reason).toBe('scrip')
  })

  it('carries a key between tides and converts the spare to ammunition after the shot', async () => {
    const c = await startCannery()
    expect(clearTo(c, 1)).toBe(true)
    const gun = c.weapons.slots[0]!
    waitForForeman(c)
    expect(c.rules.key).toBe(true)
    gun.reserve = 2
    shoot(c)
    expect(gun.reserve).toBe(2)
    c.step()
    expect(gun.reserve).toBe(GUNS.sidearm!.reserve)
    expect(gun.level).toBeUndefined()
    standAt(c, by(c.world.doors, 'freezer'))
    press(c)
    expect(c.rules.key).toBe(false)
    expect(c.rules.asks!('shutter')).toBe(1000)
  })

  it('supplies ammunition directly when there are no doors left to open', async () => {
    const c = await startCannery(),
      gun = c.weapons.slots[0]!
    c.rules.earn(5000, 'pickup')
    for (const door of c.world.doors) {
      standAt(c, door)
      press(c)
    }
    expect(c.rules.openDoors.size).toBe(c.world.doors.length)
    waitForForeman(c)
    gun.reserve = 0
    shoot(c, 1e9, 'torso', 'blast')
    c.step()
    expect(gun.reserve).toBe(GUNS.sidearm!.reserve)
    expect(gun.level).toBeUndefined()
    expect(c.rules.key).toBe(false)
  })

  it('clears an unused key and any queued resupply on a fresh run', async () => {
    const c = await startCannery()
    expect(clearTo(c, 1)).toBe(true)
    waitForForeman(c)
    shoot(c)
    expect(c.rules.key).toBe(true)
    c.reset()
    const gun = c.weapons.slots[0]!
    gun.reserve = 1
    c.step()
    expect(c.rules.key).toBe(false)
    expect(c.rules.foreman).toBeNull()
    expect(c.rules.asks!('freezer')).toBe(750)
    expect(gun.reserve).toBe(1)
  })
})
