import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GUN_DEPTH } from '../../src/fx/contact.ts'

describe('contact shadows', () => {
  const rig = readFileSync(new URL('../../src/weapons/rig.ts', import.meta.url), 'utf8')
  it('know which part of the depth is the gun', () => {
    expect(rig).toMatch(/const SLICE = [\d.]+/)
    expect(GUN_DEPTH).toBe(Number(rig.match(/const SLICE = ([\d.]+)/)![1]))
  })
  it('find it there whichever way the renderer counts depth', () => {
    // The two lines of the rig, as they stand there: z and w of a corner in, what is written to the depth out.
    const [back, there] = [
      ...rig.matchAll(/`gl_Position\.z \* \$\{SLICE\} ([+-]) gl_Position\.w \* \$\{1 - SLICE\}`/g),
    ].map(m => m[1])
    expect([back, there]).toEqual(['+', '-'])
    for (const d of [0, 0.3, 1]) {
      // 0 at the near end, 1 at the far one
      const plain = ((2 * d - 1) * GUN_DEPTH - (1 - GUN_DEPTH) + 1) / 2,
        turned = (1 - d) * GUN_DEPTH + (1 - GUN_DEPTH)
      expect(plain).toBeCloseTo(d * GUN_DEPTH)
      expect(Math.abs(1 - turned)).toBeCloseTo(d * GUN_DEPTH)
    }
  })
  it('lie on the pixels they were taken from: the shift of the blur is taken back', () => {
    const own = readFileSync(new URL('../../src/fx/contact.ts', import.meta.url), 'utf8')
    const [, from, to] = own.match(/for\(int x=(-?\d+);x<(\d+);x\+\+\)/)!,
      [, by, plus] = own.match(/h=vec2\(p\)\*([\d.]+)(\+[\d.]+)?,b=floor\(h\)/)!
    // Something that gets darker by one with each pixel, seen by the small picture at every second pixel, blurred, and read again at each pixel.
    const taken = (c: number) => {
      let sum = 0,
        n = 0
      for (let x = Number(from); x < Number(to); x++) {
        sum += (c + x) * 2
        n++
      }
      return sum / n
    }
    for (let p = 40; p < 48; p++) {
      const h = p * Number(by) + Number(plus ?? 0),
        b = Math.floor(h),
        f = h - b
      expect(taken(b) * (1 - f) + taken(b + 1) * f).toBeCloseTo(p)
    }
  })
})
