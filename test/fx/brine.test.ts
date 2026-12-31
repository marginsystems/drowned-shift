import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createDice } from '../../src/core/random.ts'
import { TILE } from '../../src/fx/atlas.ts'
import { createBrine } from '../../src/fx/brine.ts'
import type { Grain } from '../../src/fx/particles.ts'

function setup(quality = 'high') {
  const bus = createBus(), z: ZombieView = { id: 3, position: new Vector3(0, 1, -4), yaw: 0, state: 'chase', gait: 'run', health: 100 }
  const rules = { foreman: null as null | { id: number; maxHealth: number } }
  const ctx = { quality, bus, player: { position: new Vector3() }, zombies: { list: [z] }, rules }
  const air: (Grain & { x: number; y: number; z: number; vy: number; vz: number; floor?: number })[] = []
  const brine = createBrine(ctx as unknown as Ctx, {
    add(x, y, z, _vx, vy, vz, g, _angle, floor) { air.push({ ...g, x, y, z, vy, vz, floor }) },
  }, createDice(4).random)
  brine.listen()
  const step = () => bus.emit('zombie:step', { id: z.id, at: z.position, gait: z.gait })
  const mark = () => { rules.foreman = { id: z.id, maxHealth: 100 } }
  return { z, bus, air, brine, step, mark }
}

describe.each(['low', 'high'])('a wet wake at %s quality', quality => {
  it('only trails nearby runners and limits a crowd of simultaneous footfalls', () => {
    const { z, air, brine, step } = setup(quality)
    for (let i = 0; i < 0.5 / STEP; i++) brine.step(STEP)
    z.gait = 'walk'; step()
    z.gait = 'run'; z.position.z = -11; step()
    expect(air).toHaveLength(0)
    z.position.z = -4
    for (let i = 0; i < 24; i++) step()
    expect(air.filter(g => g.tile === TILE.mist)).toHaveLength(3)
    expect(air.filter(g => g.tile === TILE.drop)).toHaveLength(quality === 'low' ? 6 : 12)
    expect(air.every(g => g.floor === 1 && g.y > 1 && g.vz > 0 && !g.glow)).toBe(true)
  })

  it('draws spray off the floor on the warning cry until a wound interrupts it', () => {
    const { mark, z, air, bus, brine } = setup(quality)
    mark(); brine.step(STEP)
    expect(air).toHaveLength(1)
    expect(air[0].y).toBeGreaterThan(2)
    bus.emit('zombie:growl', { id: z.id, mood: 'scream', at: z.position })
    brine.step(STEP)
    expect(air.some(g => g.y < 1.1 && g.vy > 2 && g.tile === TILE.streak)).toBe(true)
    bus.emit('zombie:hit', { id: z.id, part: 'torso', damage: 5, weapon: 'sidearm', point: z.position, dir: new Vector3(0, 0, -1), lethal: false })
    air.length = 0
    for (let i = 0; i < 0.3 / STEP; i++) brine.step(STEP)
    expect(air.length).toBeGreaterThan(0)
    expect(air.every(g => g.y > 2 && !g.glow)).toBe(true)
    z.gait = 'crawl'; air.length = 0
    for (let i = 0; i < 0.3 / STEP; i++) brine.step(STEP)
    expect(air.length).toBeGreaterThan(0)
    expect(air.every(g => g.y < 1.6)).toBe(true)
  })

  it('bursts once at the point of impact, even after the mark is cleared', () => {
    const { z, air, bus, brine } = setup(quality)
    const at = new Vector3(0.2, 2.3, -3.7)
    z.state = 'dying'
    bus.emit('foreman:down', { id: z.id, at })
    brine.step(STEP)
    expect(air).toHaveLength(quality === 'low' ? 24 : 40)
    expect(air.every(g => g.floor === 1 && g.y === at.y && Math.hypot(g.x - at.x, g.z - at.z) < 0.121 && !g.glow)).toBe(true)
    expect(air.some(g => g.vz > 1)).toBe(true)
    expect(air.some(g => g.vz < -1)).toBe(true)
  })
})
