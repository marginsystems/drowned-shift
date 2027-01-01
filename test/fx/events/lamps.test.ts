import { describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../../src/contract.ts'
import { SHOT } from '../../../src/fx/events/lamps.ts'
import { at, room, shot } from '../room.ts'

describe('what answers an event', () => {
  it('lights the room with the first shot after a rest, whatever the gun, and keeps one light on beside it for as long as a burst lasts', async () => {
    const r = await room(),
      bright = () => {
        r.fx.frame(STEP, 1)
        return Math.max(...r.lamps.map(l => l.intensity))
      },
      light = (weapon: WeaponId, rest: number) => {
        r.run(rest)
        r.bus.emit('weapon:fire', { weapon, ...shot })
        return bright()
      }
    for (const [fast, every] of [
      ['smg', 4],
      ['lmg', 6],
      ['sidearm', 9],
      ['carbine', 9],
    ] as const) {
      expect(light(fast, 1), fast).toBeCloseTo(SHOT.first)
      for (let i = 0; i < every; i++) {
        r.run(STEP)
        expect(bright(), fast).toBeGreaterThan(SHOT.burst * SHOT.keep * 0.95)
      }

      for (let n = 0; n < 12; n++)
        for (let i = 0; i < every; i++) {
          if (i) r.run(STEP)
          else {
            r.run(STEP)
            r.bus.emit('weapon:fire', { weapon: fast, ...shot })
          }
          const now = bright()
          expect(now, fast).toBeLessThanOrEqual(SHOT.burst + 1e-6)
          expect(now, fast).toBeGreaterThan(SHOT.burst * SHOT.keep * 0.95)
        }
      r.run(0.5)
      expect(bright(), fast).toBe(0)
    }

    for (const fast of ['smg', 'sidearm', 'carbine', 'lmg'] as const)
      for (const gap of [5, 11, 13, 15, 18, 21, 26]) {
        r.fx.reset()
        let was = 0,
          up = 0
        const rises: number[] = []
        for (let i = 0; i < 240; i++) {
          r.run(STEP)
          if (i % gap === 0) r.bus.emit('weapon:fire', { weapon: fast, ...shot })
          const now = bright()
          if (now > was + 0.5 && now > SHOT.quick) {
            up++
            rises.push(i)
          }
          was = now
        }
        expect(up, `${fast} every ${gap}`).toBeGreaterThan(0)
        for (let i = 2; i < rises.length; i++)
          expect(rises[i] - rises[i - 2], `${fast} every ${gap}`).toBeGreaterThanOrEqual(59)
      }
    r.fx.reset()
    for (const slow of ['lever', 'pump'] as const) expect(light(slow, 0.8), slow).toBeCloseTo(SHOT.slow)

    expect(light('smg', 0.3)).toBeCloseTo(SHOT.quick)
    expect(light('pump', 0.15)).toBeCloseTo(SHOT.quick)
    r.fx.reset()
    expect(light('smg', 0)).toBeCloseTo(SHOT.first)

    expect(SHOT.rest).toBeGreaterThanOrEqual(0.5)
    expect(SHOT.quick).toBeLessThanOrEqual(0.18)
    expect(SHOT.keep).toBeGreaterThanOrEqual(0.8)
    expect(SHOT.burst).toBeLessThanOrEqual(2)
    r.run(0.5)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBe(0)
  })

  it('does not burn a patch into a close wall with rapid fire, and leaves a single shot its own light', async () => {
    const r = await room(),
      on = (weapon: WeaponId, rest: number) => {
        r.run(rest)
        r.bus.emit('weapon:fire', { weapon, ...shot })
        r.fx.frame(STEP, 1)
        const l = r.lamps.find(l => l.intensity > 0)!
        return { near: l.intensity * 0.2 ** -l.decay, far: l.intensity * 2 ** -l.decay, blue: l.color.b / l.color.r }
      }
    const lever = on('lever', 1),
      smg = on('smg', 0.1),
      again = on('lever', 1)
    expect(smg.near / smg.far).toBeLessThan(2)
    expect(smg.blue).toBeGreaterThan(0.5)
    expect(again).toEqual(lever)
    expect(lever.near / lever.far).toBeGreaterThan(10)
  })

  it('lights dust and blood with what flares up, and leaves them alone once it is over', async () => {
    const r = await room()
    r.fx.frame(STEP, 1)
    expect(r.flares().every(f => f.w === 0)).toBe(true)
    r.bus.emit('weapon:fire', { weapon: 'lever', ...shot })
    r.fx.frame(STEP, 1)
    expect(r.flares()[0].w).toBeCloseTo(SHOT.slow)
    expect(r.flares()[0].z).toBeCloseTo(-0.62)
    r.run(0.4)
    expect(r.flares()[0].w).toBe(0)
  })

  it('does not light the room with a shot or an explosion for who wants fewer flashes, and follows the setting in the middle of a run', async () => {
    const r = await room(),
      light = () => {
        r.fx.frame(STEP, 1)
        return Math.max(...r.lamps.map(l => l.intensity))
      }
    r.settings.fewerFlashes = true
    for (const weapon of ['sidearm', 'smg', 'pump'] as const) {
      r.bus.emit('weapon:fire', { weapon, ...shot })
      expect(light(), weapon).toBe(0)
    }
    r.bus.emit('blast', { at: at(0, 0.6, -5), radius: 3.5, weapon: 'flare' })
    r.run(0.05)
    expect(light()).toBeLessThan(16)
    expect(r.marks()).toBeGreaterThan(0)
    r.run(2)
    expect(light()).toBeGreaterThan(2)
    r.run(3)
    r.settings.fewerFlashes = false
    r.bus.emit('weapon:fire', { weapon: 'pump', ...shot })
    expect(light()).toBeCloseTo(SHOT.slow)
  })
})
