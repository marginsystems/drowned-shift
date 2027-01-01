import { describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../../src/contract.ts'
import { CLOSE } from '../../../src/fx/events/bursts.ts'
import { SHOT } from '../../../src/fx/events/lamps.ts'
import { at, room, shot } from '../room.ts'

describe('what answers an event', () => {
  it('never fills the view with the glow of a hit on metal or with the flash at the muzzle, however close they are', async () => {
    const r = await room(),
      data = r.data,
      eye = at(0, 1.65, 0)

    const widest = (then: () => void) => {
      r.fx.reset()
      then()
      let most = 0
      for (let i = 0; i < data.count; i++) {
        const o = i * data.stride,
          d = data.array
        if (d[o + 7] > 0 && d[o + 20] && !d[o + 18])
          most = Math.max(most, d[o + 13] / eye.distanceTo(at(d[o], d[o + 1], d[o + 2])))
      }
      return most
    }
    const hit = (z: number) =>
        widest(() =>
          r.bus.emit('weapon:impact', { point: at(0, 1.65, -z), normal: at(0, 0, 1), surface: 'metal', weapon: 'smg' }),
        ),
      fire = (z: number) => widest(() => r.bus.emit('weapon:fire', { weapon: 'smg', ...shot, muzzle: at(0, 1.65, -z) }))
    expect(hit(6)).toBeGreaterThan(0.02)
    expect(hit(3.1) / hit(6)).toBeGreaterThan(1.8)
    for (const z of [2, 1, 0.42, 0.2]) expect(hit(z), `${z} m`).toBeCloseTo(hit(3.02), 3)
    expect(fire(0.8)).toBeLessThan(fire(CLOSE.arm))
    for (const z of [0.4, 0.33, 0.2]) expect(fire(z) / fire(CLOSE.arm), `${z} m`).toBeCloseTo(z / CLOSE.arm, 1)

    const sparks = (z: number) => {
      hit(z)
      let n = 0
      for (let i = 0; i < data.count; i++)
        if (data.array[i * data.stride + 7] > 0 && data.array[i * data.stride + 18]) n++
      return n
    }
    expect(sparks(6)).toBe(9)
    expect(sparks(1.25)).toBe(9)
    expect(sparks(0.42)).toBeLessThan(5)
    expect(sparks(0.42)).toBeGreaterThan(2)
    r.settings.fewerFlashes = true
    expect(hit(0.42)).toBe(0)
    expect(hit(6)).toBe(0)
  })

  it('lights a wall right in front of a fast gun less, and has a smaller flame there, but not for a slow gun', async () => {
    const r = await room(),
      data = r.data

    const fire = (weapon: WeaponId, far: number) => {
      const wall = far + 0.6
      r.world.ray = () => ({ point: at(0, 1.65, -wall), normal: at(0, 0, 1), distance: wall, surface: 'brick' })
      r.fx.reset()
      let flame = 0
      for (let n = 0; n < 12; n++) {
        r.fx.reset()
        r.bus.emit('weapon:fire', { weapon, ...shot, muzzle: at(0, 1.65, -0.6) })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (d[o + 7] > 0 && d[o + 20] && !d[o + 18] && d[o + 8] > 1) flame = Math.max(flame, d[o + 13])
        }
      }
      r.fx.frame(STEP, 1)
      return { flame, light: Math.max(...r.lamps.map(l => l.intensity)) }
    }
    for (const fast of ['smg', 'lmg'] as const) {
      const free = fire(fast, 6),
        near = fire(fast, 0.9),
        touching = fire(fast, 0.3),
        inside = fire(fast, -0.2)
      expect(free.light).toBeCloseTo(SHOT.first)
      expect(fire(fast, CLOSE.wall + 0.01)).toEqual(free)
      expect(near.light / free.light).toBeCloseTo((0.9 / CLOSE.wall) ** 2)
      expect(near.flame / free.flame).toBeCloseTo(0.9 / CLOSE.wall)
      expect(touching.light / free.light).toBeCloseTo(0.25)
      expect(touching.flame / free.flame).toBeCloseTo(0.5)
      expect(inside).toEqual(touching)
    }
    expect(fire('pump', 0.9)).toEqual(fire('pump', 6))
    r.settings.fewerFlashes = true
    expect(fire('smg', 0.9)).toEqual(fire('smg', 6))
  })

  it('has a flash for who wants fewer flashes that is small whatever the gun, however large the flame is in normal play', async () => {
    const r = await room(),
      data = r.data
    const largest = (weapon: WeaponId) => {
      let most = 0
      for (let n = 0; n < 12; n++) {
        r.fx.reset()
        r.bus.emit('weapon:fire', { weapon, ...shot, muzzle: at(0, 1.65, -3) })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (d[o + 7] > 0 && d[o + 20] && !d[o + 18] && d[o + 8] > 1) most = Math.max(most, d[o + 13])
        }
      }
      return most
    }
    const guns: WeaponId[] = ['smg', 'lmg', 'sidearm', 'pump'],
      full = guns.map(largest)
    r.settings.fewerFlashes = true
    const calm = guns.map(largest)
    for (const size of calm) expect(size).toBeLessThan(0.0675)
    for (const [i, size] of full.entries()) expect(size, guns[i]).toBeGreaterThan(calm[i] * 1.3)

    expect(full[0] / full[2]).toBeCloseTo(0.85)
    expect(calm[0]).toBeCloseTo(calm[2])
  })
})
