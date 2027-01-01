import { describe, expect, it } from 'vitest'
import { grain } from '../../src/weapons/grain.ts'

describe('the grain of a gun', () => {
  const { data, width: n, height } = grain().image as unknown as { data: Uint8Array; width: number; height: number },
    at = (x: number, y: number, k: number) => data[(((y + n) % n) * n + ((x + n) % n)) * 4 + k]
  it('is the same each time, and on average neither leans nor shines', () => {
    expect([n, height]).toEqual([256, 256])
    expect(Buffer.from(data).equals(Buffer.from((grain().image as unknown as { data: Uint8Array }).data))).toBe(true)
    for (const k of [0, 1, 2]) {
      let sum = 0
      for (let i = k; i < data.length; i += 4) sum += data[i]
      expect(Math.abs(sum / (n * n) - 128), `channel ${k}`).toBeLessThan(6)
    }
  })
  it('has no seam where it repeats', () => {
    // From the last row or column to the first it changes as much as between any two others.
    for (const k of [0, 1, 2])
      for (const way of ['across', 'down']) {
        const step = (i: number) => {
          let s = 0
          for (let j = 0; j < n; j++)
            s += Math.abs(way === 'across' ? at(i, j, k) - at(i - 1, j, k) : at(j, i, k) - at(j, i - 1, k))
          return s / n
        }
        let all = 0
        for (let i = 1; i < n; i++) all += step(i)
        expect(step(0), `${way}, channel ${k}`).toBeLessThan((all / (n - 1)) * 1.6)
      }
  })
})
