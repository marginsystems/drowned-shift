import { describe, expect, it } from 'vitest'
import type { DoorSpot } from '../../src/contract.ts'
import { keyRoute } from '../../src/ui/foreman.ts'
import { createModel } from '../../src/ui/model.ts'
import { at, fake } from './fake.ts'

function door(id: string, zone: string, other: string): DoorSpot {
  return { id, label: id, zone, joins: [zone, other], position: at(), cost: 750, yaw: 0, size: { w: 2, h: 2 } }
}

describe('following the key', () => {
  const freezer = door('freezer', 'packing', 'cold'),
    gate = door('gate', 'packing', 'dock'),
    end = door('net', 'dock', 'slip')
  const doors = [freezer, gate, end]
  it('offers all local exits before routing back through a connected room', () => {
    const open = new Set<string>()
    expect(keyRoute(doors, open, 'packing').map(step => step.destination)).toEqual([freezer, gate])
    open.add('freezer')
    expect(keyRoute(doors, open, 'cold')).toEqual([{ waypoint: freezer, destination: gate, hint: 'Via freezer' }])
    expect(keyRoute(doors, open, 'packing')).toEqual([{ waypoint: gate, destination: gate, hint: 'gate' }])
    open.add('gate')
    expect(keyRoute(doors, open, 'cold')).toEqual([{ waypoint: freezer, destination: end, hint: 'Via freezer' }])
    expect(keyRoute(doors, open, 'packing')).toEqual([{ waypoint: gate, destination: end, hint: 'Via gate' }])
    open.add('net')
    expect(keyRoute(doors, open, 'cold')).toEqual([])
  })
  it('names the locked shutter beyond the open freezer when both packing exits are open', () => {
    const boiler = door('Boiler house shutter', 'cold', 'boiler')
    const open = new Set(['freezer', 'gate'])
    expect(keyRoute([...doors, boiler], open, 'packing')).toEqual([
      { waypoint: freezer, destination: boiler, hint: 'Via freezer' },
    ])
  })
  it('announces a refill for the spare key and avoids promising an unavailable upgrade', () => {
    const g = fake(),
      m = createModel(g.ctx),
      down = () => g.bus.emit('foreman:down', { id: 7, at: at() })
    Object.assign(g.rules, { key: true })
    down()
    expect(m.hud.newsMore).toContain('upgrade')
    down()
    expect(m.hud.newsMore).toContain('replenished')
    g.bus.emit('door:open', { door: 'freezer', at: at() })
    g.weapons.slots[0]!.level = 1
    down()
    expect(m.hud.newsMore).toContain('refill')
  })
  it('stamps earned scrip once per blast and excludes hit and combo earnings', () => {
    const g = fake(),
      m = createModel(g.ctx)
    g.bus.emit('combo', { count: 3, at: at() })
    g.bus.emit('scrip', { reason: 'headshot', total: 590, amount: 90 })
    expect([m.hud.stamp, m.hud.bounty, m.hud.chain]).toEqual(['Headshot', 90, 3])
    g.bus.emit('scrip', { reason: 'hit', total: 600, amount: 10 })
    g.bus.emit('scrip', { reason: 'kill', total: 650, amount: 50 })
    g.bus.emit('scrip', { reason: 'combo', total: 660, amount: 10 })
    expect([m.hud.stamp, m.hud.bounty]).toEqual(['Multi-kill', 140])
    g.bus.emit('run:start', { seed: 77 })
    expect([m.hud.bounty, m.hud.chain]).toEqual([0, 0])
  })
})
