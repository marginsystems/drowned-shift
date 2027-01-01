import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createDice } from '../../src/core/random.ts'
import { TILE } from '../../src/fx/atlas.ts'
import { createBrine } from '../../src/fx/brine.ts'
import type { Grain } from '../../src/fx/particles.ts'

interface FallingDrop {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  floor?: number | undefined
}

function setup(quality = 'high') {
  const bus = createBus(),
    z: ZombieView = { id: 3, position: new Vector3(0, 1, -4), yaw: 0, state: 'chase', gait: 'run', health: 100 }
  const rules = { foreman: null as null | { id: number; maxHealth: number } }
  const ctx = {
    quality,
    bus,
    player: { position: new Vector3(), alive: true },
    settings: { fewerFlashes: false },
    zombies: { list: [z] },
    rules,
  }
  const air: (Grain & FallingDrop)[] = []
  const dice = createDice(4)
  const brine = createBrine(
    ctx as unknown as Ctx,
    {
      add(x, y, z, vx, vy, vz, g, _angle, floor) {
        air.push({ ...g, x, y, z, vx, vy, vz, floor })
      },
    },
    () => dice.random(),
  )
  brine.listen()
  const step = () => bus.emit('zombie:step', { id: z.id, at: z.position, gait: z.gait })
  const mark = () => {
    rules.foreman = { id: z.id, maxHealth: 100 }
  }
  const cry = () => bus.emit('zombie:growl', { id: z.id, mood: 'scream', at: z.position })
  const hit = (damage = 5, lethal = false, id = z.id) =>
    bus.emit('zombie:hit', {
      id,
      part: 'head',
      damage,
      weapon: 'sidearm',
      point: new Vector3(0.2, 2.7, -3.8),
      dir: new Vector3(0, 0, -1),
      lethal,
    })
  return { z, bus, air, brine, step, mark, cry, hit, ctx }
}

describe.each(['low', 'high'])('a wet wake at %s quality', quality => {
  it('only trails nearby runners and limits a crowd of simultaneous footfalls', () => {
    const { z, air, brine, step } = setup(quality)
    for (let i = 0; i < 0.5 / STEP; i++) brine.step(STEP)
    z.gait = 'walk'
    step()
    z.gait = 'run'
    z.position.z = -11
    step()
    expect(air).toHaveLength(0)
    z.position.z = -4
    for (let i = 0; i < 24; i++) step()
    expect(air.filter(g => g.tile === TILE.mist)).toHaveLength(3)
    expect(air.filter(g => g.tile === TILE.drop)).toHaveLength(quality === 'low' ? 6 : 12)
    expect(air.every(g => g.floor === 1 && g.y > 1 && g.vz > 0 && !g.glow)).toBe(true)
  })

  it('draws spray off the floor on the warning cry until a wound interrupts it', () => {
    const { mark, z, air, bus, brine } = setup(quality)
    mark()
    brine.step(STEP)
    expect(air).toHaveLength(1)
    expect(air[0].y).toBeGreaterThan(2)
    bus.emit('zombie:growl', { id: z.id, mood: 'scream', at: z.position })
    brine.step(STEP)
    expect(air.some(g => g.y < 1.1 && g.vy > 2 && g.tile === TILE.streak)).toBe(true)
    bus.emit('zombie:hit', {
      id: z.id,
      part: 'torso',
      damage: 5,
      weapon: 'sidearm',
      point: z.position,
      dir: new Vector3(0, 0, -1),
      lethal: false,
    })
    air.length = 0
    for (let i = 0; i < 0.3 / STEP; i++) brine.step(STEP)
    expect(air.length).toBeGreaterThan(0)
    expect(air.every(g => g.y > 2 && !g.glow)).toBe(true)
    z.gait = 'crawl'
    air.length = 0
    for (let i = 0; i < 0.3 / STEP; i++) brine.step(STEP)
    expect(air.length).toBeGreaterThan(0)
    expect(air.every(g => g.y < 1.6)).toBe(true)
  })

  it('pulls both sides in, then throws a single fan behind the boots on the first sprint tick', () => {
    const { mark, z, air, cry, brine } = setup(quality)
    z.yaw = Math.PI / 2
    mark()
    cry()
    for (let i = 0; i < 52; i++) brine.step(STEP)
    const lines = air.filter(g => g.tile === TILE.streak)
    expect(lines.length).toBeGreaterThan(4)
    expect(lines.every(g => (g.z - z.position.z) * g.vz < 0)).toBe(true)
    expect(Math.abs(lines.at(-1)!.vz)).toBeGreaterThan(Math.abs(lines[0].vz))
    expect(air.length).toBeLessThanOrEqual(quality === 'low' ? 72 : 104)
    air.length = 0
    z.gait = 'sprint'
    brine.step(STEP)
    expect(air).toHaveLength((quality === 'low' ? 14 : 30) + 4)
    const wake = air.filter(g => g.y < 1.2)
    expect(wake.some(g => g.vz > 0)).toBe(true)
    expect(wake.some(g => g.vz < 0)).toBe(true)
    expect(wake.every(g => (g.z - z.position.z) * g.vz > 0 && g.vx > 0 && !g.glow)).toBe(true)
    air.length = 0
    for (let i = 0; i < 10; i++) brine.step(STEP)
    expect(air.length).toBeGreaterThan(0)
    expect(air.length).toBeLessThanOrEqual(20)
  })

  it('carries the crest past the hit below the face once, even after the sim switches gait', () => {
    const { mark, z, air, cry, brine, hit } = setup(quality)
    mark()
    cry()
    brine.step(STEP)
    z.gait = 'sprint'
    brine.step(STEP)
    air.length = 0
    z.gait = 'run'
    hit(0)
    hit(5, false, 4)
    expect(air).toHaveLength(0)
    hit()
    hit()
    expect(air).toHaveLength(quality === 'low' ? 14 : 30)
    expect(
      air.every(g => g.y <= 2.24 && g.z === -3.8 && g.vz < 0 && (g.x - 0.2) * g.vx > 0 && g.floor === 1 && !g.glow),
    ).toBe(true)
  })

  it('reserves the death cone for kills and clears stale charges on a dodge, reset, or new mark', () => {
    const { mark, z, air, cry, brine, hit, ctx } = setup(quality)
    mark()
    cry()
    hit(100, true)
    expect(air).toHaveLength(0)
    cry()
    for (let i = 0; i < 53; i++) brine.step(STEP)
    air.length = 0
    hit()
    expect(air).toHaveLength(0)
    cry()
    brine.reset()
    hit()
    expect(air).toHaveLength(0)
    cry()
    z.id++
    mark()
    brine.step(STEP)
    air.length = 0
    hit()
    expect(air).toHaveLength(0)
    ctx.settings.fewerFlashes = true
    cry()
    hit()
    expect(air).toHaveLength(14)
  })

  it('bursts once at the point of impact, even after the mark is cleared', () => {
    const { z, air, bus, brine } = setup(quality)
    const at = new Vector3(0.2, 2.3, -3.7)
    z.state = 'dying'
    bus.emit('foreman:down', { id: z.id, at })
    brine.step(STEP)
    expect(air).toHaveLength(quality === 'low' ? 24 : 40)
    expect(air.every(g => g.floor === 1 && g.y === at.y && Math.hypot(g.x - at.x, g.z - at.z) < 0.121 && !g.glow)).toBe(
      true,
    )
    expect(air.some(g => g.vz > 1)).toBe(true)
    expect(air.some(g => g.vz < -1)).toBe(true)
  })
})
