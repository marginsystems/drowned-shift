import { describe, expect, it } from 'vitest'
import { STEP } from '../../../src/contract.ts'
import { BIG } from '../../../src/fx/events/kills.ts'
import { MOMENTS } from '../../../src/fx/moments.ts'
import { at, room } from '../room.ts'

describe('what answers an event', () => {
  it('slows down for the end of a tide, Second Wind and the end of a run, but not for who turned that off, and hit stop stays', async () => {
    const r = await room(),
      least = (tell: () => void) => {
        r.fx.reset()
        tell()
        let low = 1
        for (let i = 0; i < 60; i++) {
          r.fx.frame(STEP, 1)
          low = Math.min(low, r.fx.timeScale)
        }
        return low
      }
    const all = [
      () => {
        r.bus.emit('tide:clear', { tide: 1, slack: 7 })
        r.bus.emit('moment', { kind: 'last', at: at(0, 1, -6), id: 4, safe: false })
      },
      () => r.bus.emit('player:down', { revives: true }),
      () => r.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 }),
    ]
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    r.settings.cinematic = true
    for (const tell of all) expect(least(tell)).toBeLessThan(0.4)
    r.settings.cinematic = false
    for (const tell of all) expect(least(tell)).toBe(1)
    r.fx.takeStop()
    r.fx.hitStop(0.04)
    expect(r.fx.takeStop()).toBe(0.04)
    expect(r.fx.shot).toBeNull()

    r.settings.cinematic = true
    r.fx.reset()
    all[0]()
    for (let i = 0; i < 12; i++) r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBeLessThan(0.4)
    r.settings.cinematic = false
    r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBe(1)
  })

  it('is slow while the player falls at the end of a run, and does not keep them waiting after that', async () => {
    const r = await room(),
      over = { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 }

    const die = (cinematic: boolean, twice = false) => {
      r.settings.cinematic = cinematic
      r.fx.reset()
      r.bus.emit('screen', { screen: 'play', from: 'menu' })
      r.fx.frame(STEP, 1)
      r.bus.emit('run:over', over)
      const start = r.time(),
        scales: number[] = []
      let left = 0
      while (r.time() - start < 2.6 - 1e-6 && scales.length < 1200) {
        if (twice && scales.length === 90) r.bus.emit('run:over', over)
        left += r.fx.timeScale
        while (left >= 1) {
          left--
          r.step()
        }
        r.fx.frame(STEP, 1)
        scales.push(r.fx.timeScale)
      }
      return scales
    }
    const s = die(true)
    expect(s.length * STEP).toBeGreaterThan(3.5)
    expect(s.length * STEP).toBeLessThan(4)
    expect(s.filter(v => v < 0.35).length * STEP).toBeGreaterThan(1)
    expect(s.at(-1)).toBe(1)
    const low = s.indexOf(Math.min(...s))
    s.forEach((v, i) => {
      if (i > low) expect(v).toBeGreaterThanOrEqual(s[i - 1])
      if (i) expect(Math.abs(v - s[i - 1])).toBeLessThan(0.04)
    })
    expect(Math.abs(die(true, true).length - s.length), 'said twice').toBeLessThan(6)
    const off = die(false)
    expect(off.length * STEP).toBeCloseTo(2.6, 1)
    expect(Math.min(...off)).toBe(1)
  })

  it('slows down for a moment, stands still longer for the biggest kills only, and waits in the pause', async () => {
    const r = await room(),
      die = {
        id: 4,
        point: at(0, 1.6, -6),
        dir: at(0, 0, -1),
        weapon: 'lever',
        part: 'head',
        by: 'gun',
        gibbed: false,
      } as const,
      moment = { kind: 'combo', at: die.point, id: 4, safe: false } as const
    const stops = (kill: object, first = true, on = true) => {
      r.settings.cinematic = on
      r.fx.reset()
      r.run(1)
      r.fx.takeStop()
      if (first) r.bus.emit('zombie:die', { ...die, ...kill })
      r.bus.emit('moment', moment)
      if (!first) r.bus.emit('zombie:die', { ...die, ...kill })
      r.fx.frame(STEP, 1)
      return r.fx.takeStop()
    }
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    for (const first of [true, false]) {
      expect(stops({}, first)).toBe(BIG.head)
      expect(stops({ part: 'torso' }, first)).toBeLessThan(0.05)
      expect(stops({}, first, false)).toBeLessThan(0.06)
    }
    const torn = { part: 'torso', gibbed: true, weapon: 'pump' }
    expect(stops({ ...torn, point: at(0, 1.4, -1.5) })).toBe(BIG.torn)
    expect(stops(torn)).toBeLessThan(0.05)
    expect(stops({ part: 'torso', by: 'blast' })).toBe(BIG.torn)

    r.settings.cinematic = true
    r.fx.reset()
    r.run(1)
    r.fx.takeStop()
    r.bus.emit('zombie:die', die)
    r.bus.emit('zombie:die', { ...die, id: 5, part: 'leg' })
    r.bus.emit('moment', { ...moment, kind: 'multi' })
    r.fx.frame(STEP, 1)
    expect(r.fx.takeStop()).toBe(BIG.head)
    for (let i = 0; i < 12; i++) r.fx.frame(STEP, 1)
    const low = r.fx.timeScale
    expect(low).toBeCloseTo(MOMENTS.multi.to)
    r.bus.emit('screen', { screen: 'pause', from: 'play' })
    for (let i = 0; i < 300; i++) r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBe(low)
    r.bus.emit('screen', { screen: 'play', from: 'pause' })
    for (let i = 0; i < 90; i++) r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBe(1)

    r.settings.cinematic = true
    r.fx.reset()
    r.run(1)
    r.fx.takeStop()
    r.bus.emit('zombie:die', die)
    r.bus.emit('tide:clear', { tide: 3, slack: 9 })
    r.bus.emit('moment', { ...moment, kind: 'last' })
    r.fx.frame(STEP, 1)
    expect(r.fx.takeStop()).toBe(BIG.head)
  })
})
