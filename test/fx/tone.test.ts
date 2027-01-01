import { describe, expect, it } from 'vitest'
import { CUBE, curve, tone } from '../../src/fx/tone.ts'

const bright = ([r, g, b]: number[]) => 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
const stops = (n: number): [number, number, number] => [2 ** n, 2 ** n, 2 ** n]
/** How far a colour is from grey, as a part of its brightest channel. */
const strong = (c: number[]) => (Math.max(...c) - Math.min(...c)) / Math.max(...c)

describe('the tone', () => {
  it('gets brighter with more light, all the way, and never by a jump', () => {
    for (let n = CUBE.from; n < CUBE.to; n += 0.25) {
      const step = bright(tone(stops(n + 0.25))) - bright(tone(stops(n)))
      if (n > -11) expect(step).toBeGreaterThan(0)
      expect(step).toBeGreaterThanOrEqual(0)
      expect(step).toBeLessThan(0.045)
    }
  })
  it('has a true black, something to see right above it, and white for the moon', () => {
    expect(bright(tone(stops(CUBE.from)))).toBeLessThan(1 / 255)
    expect(bright(tone(stops(-9)))).toBeGreaterThan(5 / 255)
    expect(bright(tone(stops(-8)))).toBeGreaterThan(9 / 255)
    expect(curve(2)).toBeGreaterThan(0.86)
    expect(bright(tone(stops(4)))).toBeGreaterThan(0.95)
  })
  it('leaves grey grey, with a little of the sea in the shadows', () => {
    for (let n = -4; n <= 4; n++) expect(strong(tone(stops(n)))).toBeLessThan(0.09)
    const [r, , b] = tone(stops(-7))
    expect(b).toBeGreaterThan(r)
    expect(b - r).toBeLessThan(0.05)
  })
  it('holds the brown of wood and brick back and lets the cold of the sea out', () => {
    const wood = tone([0.12, 0.055, 0.02]),
      sea = tone([0.05, 0.07, 0.1]),
      plain = (c: number[]) => c.map(curve)
    expect(strong(wood)).toBeLessThan(strong(plain([0.12, 0.055, 0.02])))
    expect(strong(sea)).toBeGreaterThan(strong(plain([0.05, 0.07, 0.1])) * 0.9)
  })
  it('keeps blood red, and makes a loud colour hardly louder', () => {
    const [r, g, b] = tone([0.06, 0.004, 0.003])
    expect(r).toBeGreaterThan(2.5 * Math.max(g, b))
    const quiet = [0.05, 0.06, 0.07] as [number, number, number],
      q = tone(quiet)
    expect(strong(q)).toBeGreaterThan(0.1)
    expect(strong(q)).toBeLessThan(0.35)
    // One blue from faint to loud, up to where the screen has no more of it: the louder it is, the less the grade adds.
    const gains = [1, 2, 3, 4].map(k => {
      const c: [number, number, number] = [0.1 - 0.012 * k, 0.1 - 0.003 * k, 0.1 + 0.01 * k]
      return strong(tone(c)) / strong(c.map(curve))
    })
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]!)
    expect(gains[3]).toBeLessThan(gains[0]! * 0.96)
    expect(gains[3]).toBeGreaterThan(1)
  })
})
