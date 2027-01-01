import { describe, expect, it } from 'vitest'
import { createMoments, MOMENTS, TIMES, type Kind } from '../../src/fx/moments.ts'

const DT = 1 / 60

describe('moments', () => {
  const play = (kind: Kind, fps = 60) => {
    const m = createMoments(),
      seen: number[] = []
    expect(m.start(kind)).toBe(true)
    for (let i = 0; i < fps * 3; i++) {
      m.frame(1 / fps)
      seen.push(m.scale)
    }
    return seen
  }

  it('go down fast, stay, and come back to full speed, without a leap', () => {
    for (const kind of Object.keys(MOMENTS) as Kind[])
      for (const fps of [30, 60, 144]) {
        const seen = play(kind, fps),
          { to, hold } = MOMENTS[kind],
          low = seen.filter(s => s < to + 1e-6).length / fps
        expect(Math.min(...seen), kind).toBeCloseTo(to)
        expect(Math.abs(low - hold), kind).toBeLessThan(2.5 / fps)
        expect(seen.findIndex(s => s < to + 1e-6) / fps, kind).toBeLessThanOrEqual(TIMES.in + 1 / fps)
        expect(seen.at(-1)).toBe(1)
        expect(seen.filter(s => s < 1).length / fps).toBeLessThan(TIMES.in + hold + TIMES.out + 1.5 / fps)
        if (fps === 144)
          for (let i = 1; i < seen.length; i++)
            expect(Math.abs(seen[i] - seen[i - 1]), `${kind} ${i}`).toBeLessThan(0.09)
      }
  })

  it('leave the player 15 to 21 steps a second, and last 0.6 to 1.2 s', () => {
    for (const { to, hold } of Object.values(MOMENTS)) {
      expect(60 * to).toBeGreaterThanOrEqual(15)
      expect(60 * to).toBeLessThanOrEqual(21)
      expect(hold).toBeGreaterThanOrEqual(0.6)
      expect(hold).toBeLessThanOrEqual(1.2)
    }
  })

  it('come once in twelve seconds at most, and none is kept for later', () => {
    const m = createMoments()
    let began = 0,
      low = 0
    for (let i = 0; i < 60 * 60; i++) {
      if (m.start('multi')) began++
      m.frame(DT)
      if (m.scale < 1) low++
    }
    expect(began).toBe(5)
    expect(low * DT).toBeLessThan(5 * 1.6)
    const one = createMoments()
    one.start('close')
    for (let i = 0; i < 60 * 3; i++) one.frame(DT)
    expect(one.start('last')).toBe(false)
    one.frame(DT)
    expect(one.scale).toBe(1)
  })

  it('can be made longer for a shot, and still come back without a leap', () => {
    const m = createMoments(),
      seen: number[] = []
    m.start('last')
    for (let i = 0; i < 15; i++) m.frame(DT)
    m.stretch(0.85, 1.7)
    for (let i = 15; i < 180; i++) {
      m.frame(DT)
      seen.push(m.scale)
    }
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i] - seen[i - 1])).toBeLessThan(0.03)
    expect(seen.filter(s => s < 1).length * DT).toBeCloseTo(2.55 - 0.25, 1)
    expect(m.start('last')).toBe(false)
  })

  it('can be ended at once, which does not bring the next one closer, and are gone with a new run', () => {
    const m = createMoments()
    m.start('combo')
    for (let i = 0; i < 20; i++) m.frame(DT)
    expect(m.scale).toBeLessThan(0.4)
    expect(m.depth).toBe(1)
    m.stop()
    expect(m.scale).toBe(1)
    expect(m.depth).toBe(0)
    expect(m.start('combo')).toBe(false)
    m.reset()
    expect(m.scale).toBe(1)
    expect(m.start('combo')).toBe(true)
  })
})
