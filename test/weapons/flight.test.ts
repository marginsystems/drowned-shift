import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createFlight } from '../../src/weapons/flight.ts'
import { createShot } from '../../src/weapons/shot.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'
import { V } from './vector.ts'

describe('rounds in flight', () => {
  function launch(id: string, places: THREE.Vector3[], wall = -30, thin = 0.2) {
    const s = createStage(
        [box(-20, -1, -40, 20, 0, 20), box(-20, 0, wall - thin, 20, 6, wall, 'metal')],
        places,
        V(0, 0, 0),
        1e6,
      ),
      { ctx } = s,
      hurt: number[] = [],
      pins: [number, number][] = [],
      blasts: number[] = []
    ctx.player = createPlayer(ctx)
    ctx.player.reset()
    ctx.zombies.pin = (id, to) => pins.push([id, to.z])
    ctx.bus.on('player:hurt', e => hurt.push(e.damage))
    ctx.bus.on('blast', e => blasts.push(e.at.z))
    const shot = createShot(ctx),
      flight = createFlight(ctx, shot, { harpoon: () => new THREE.Group(), flare: () => new THREE.Group() }),
      gun = GUNS[id]
    return {
      ...s,
      flight,
      gun,
      hurt,
      pins,
      blasts,
      go(this: void, dir = V(0, 0, -1), g = gun) {
        flight.launch(g, V(0, 1.3, 0), dir, 0, V(0.1, 1.2, -0.5))
        for (let i = 0; i < 180; i++) {
          ctx.now += STEP
          flight.step(STEP)
        }
      },
    }
  }
  const took = (d: { took: { amount: number }[] }) => d.took.reduce((s, t) => s + t.amount, 0)
  it('the harpoon goes through a row, pins the last one to the wall and stays in it', () => {
    const { dummies, flight, pins, go } = launch('harpoon', [V(0, 0, -4), V(0, 0, -6), V(0, 0, -8)], -10)
    go()
    expect(dummies.list.map(d => Math.round(took(d)))).toEqual([900, 765, 650])
    expect(pins).toHaveLength(1)
    expect(pins[0][0]).toBe(2)
    expect(pins[0][1]).toBeCloseTo(-9.78, 2)
    expect(flight.rounds[0].live).toBe('stuck')
    expect(flight.rounds[0].at.z).toBeCloseTo(-10.06, 1)
  })
  it('the harpoon trembles where it sticks, but not right in front of the eye', () => {
    const shake = (wall: number) => {
      const { flight, gun, ctx } = launch('harpoon', [], wall)
      flight.launch(gun, V(0, 1.3, 0), V(0, 0, -1), 0, V(0.1, 1.2, -0.2))
      for (let i = 0; i < 60; i++) {
        ctx.now += STEP
        flight.step(STEP)
        if (flight.rounds[0].live === 'stuck') return flight.rounds[0].shake
      }
      return -1
    }
    expect(shake(-0.45)).toBe(0)
    expect(shake(-1.5)).toBeGreaterThan(0.2)
    expect(shake(-1.5)).toBeLessThan(0.6)
    expect(shake(-4)).toBeGreaterThan(0.9)
  })
  it('the harpoon stops in the last body it can go through', () => {
    const { dummies, pins, flight, go } = launch(
      'harpoon',
      Array.from({ length: 8 }, (_, i) => V(0, 0, -3 - i)),
    )
    go()
    expect(dummies.list.filter(d => took(d) > 0)).toHaveLength(6)
    expect(pins[0][0]).toBe(5)
    expect(flight.rounds[0].live).toBe('stuck')
  })
  it('no speed takes one through a wall as thin as a sheet, or past a body', () => {
    for (const speed of [30, 200, 2000]) {
      const { dummies, flight, gun, go } = launch('harpoon', [V(0, 0, -3), V(0, 0, -12)], -8, 0.002)
      go(undefined, { ...gun, feel: { ...gun.feel, flight: { speed, drop: 0 } } })
      expect(took(dummies.list[0]), `${speed} m/s`).toBeGreaterThan(0)
      expect(took(dummies.list[1])).toBe(0)
      expect(flight.rounds[0].at.z).toBeCloseTo(-8.06, 1)
    }
  })
  it('the flare drops, goes up once and hurts less further out', () => {
    const { dummies, blasts, hurt, flight, go } = launch(
      'flare',
      [V(-0.6, 0, -9.4), V(2.2, 0, -9.4), V(5, 0, -9.4)],
      -10,
    )
    go()
    expect(blasts).toHaveLength(1)
    expect(took(dummies.list[0])).toBeGreaterThan(took(dummies.list[1]))
    expect(took(dummies.list[1])).toBeGreaterThan(0)
    expect(took(dummies.list[2])).toBe(0)
    expect(hurt).toEqual([])
    expect(flight.rounds[0].live).toBe('no')
  })
  it('the flare hardly shakes the view, for the room is bright red then: least from far away', () => {
    const shaken = (wall: number) => {
      const { ctx, go } = launch('flare', [], wall),
        by: number[] = [],
        shake = ctx.player.shake.bind(ctx.player)
      ctx.player.shake = (amount, seconds) => {
        by.push(amount)
        shake(amount, seconds)
      }
      go()
      expect(by).toHaveLength(1)
      return by[0]
    }
    const near = shaken(-2),
      far = shaken(-9)
    expect(near).toBeLessThanOrEqual(0.003)
    expect(far).toBeLessThan(near)
    expect(far).toBeGreaterThan(0)
    expect(shaken(-20)).toBe(0)
  })
  it('the flare hurts who fires it at their own feet, but does not kill', () => {
    const { ctx, hurt, go } = launch('flare', [])
    go(V(0, -1, -0.6).normalize())
    expect(hurt).toHaveLength(1)
    expect(hurt[0]).toBeGreaterThan(5)
    expect(ctx.player.health).toBeGreaterThan(65)
  })
  it('never keeps more than its pool', () => {
    const { flight, gun, ctx } = launch('harpoon', [])
    for (let i = 0; i < 60; i++) {
      flight.launch(gun, V(0, 1.3, 0), V(0, 0, -1), 0, V(0, 1, 0))
      for (let k = 0; k < 20; k++) {
        ctx.now += STEP
        flight.step(STEP)
      }
    }
    expect(flight.rounds.length).toBeLessThanOrEqual(10)
    expect(flight.rounds.some(r => r.live === 'flying')).toBe(true)
  })
})
