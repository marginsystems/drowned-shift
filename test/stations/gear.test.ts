// What stands and hangs on the lockers has to hold up from 1 m, where the camera goes.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gear } from '../../src/stations/gear.ts'
import { KIND } from '../../src/stations/materials.ts'
import { readShapes } from '../../src/stations/sculpt.ts'

const raw = readFileSync('public/stations/sculpt.bin'),
  shapes = readShapes(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)

const W = 0.38,
  FRONT = 0.45,
  of = (id: 'ironbelly' | 'quickhands' | 'sealegs', kind: number) => {
    const g = gear(id, W, 0.12, 0, FRONT, shapes).geometry(),
      k = g.getAttribute('kind'),
      p = g.getAttribute('position'),
      uv = g.getAttribute('uv'),
      out: { x: number; y: number; z: number; u: number; v: number }[] = []
    for (let i = 0; i < k.count; i++)
      if (k.getX(i) === kind) out.push({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), u: uv.getX(i), v: uv.getY(i) })
    return out
  }

describe('what is on the lockers', () => {
  it('is an apron that hangs in front of its locker and nowhere in it, with a binding all round', () => {
    const all = of('ironbelly', KIND.hide),
      strap = all.filter(p => p.u > 5),
      sheet = all.filter(p => p.u <= 5)
    expect(sheet.length).toBeGreaterThan(300)
    for (const p of all) {
      expect(p.z).toBeGreaterThan(FRONT)
      expect(p.z).toBeLessThan(FRONT + 0.16)
    }
    // Each edge of the sheet has some of it close by.
    const side = (f: (p: { x: number; y: number }) => number) => {
      const far = Math.max(...sheet.map(f))
      return Math.abs(Math.max(...strap.map(f)) - far)
    }
    for (const f of [
      (p: { x: number }) => p.x,
      (p: { x: number }) => -p.x,
      (p: { y: number }) => p.y,
      (p: { y: number }) => -p.y,
    ] as ((p: { x: number; y: number }) => number)[])
      expect(side(f)).toBeLessThan(0.012)
    // Its grain and its seam are laid out in metres.
    const long = Math.max(...strap.map(p => p.v))
    expect(long).toBeGreaterThan(2.5)
    expect(long).toBeLessThan(3.6)
    expect(Math.max(...sheet.map(p => p.v))).toBeCloseTo(1.12, 2)
  })
  it('is a pair of gloves that make no sign: the thumb keeps clear of the first finger', () => {
    const all = of('quickhands', KIND.rubber)
    expect(all.length).toBeGreaterThan(1000)
    for (const s of [-1, 1]) {
      const one = all.filter(p => p.x * s > 0)
      expect(one.length).toBeGreaterThan(500)
      // uv is where a point lies in the glove.
      const thumb = one.filter(p => p.u < -0.125),
        first = one.filter(p => p.u > -0.11 && p.u < -0.07 && p.v > 0.64)
      expect(thumb.length).toBeGreaterThan(0)
      expect(first.length).toBeGreaterThan(0)
      let near = 9
      for (const a of thumb) for (const b of first) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
      expect(near).toBeGreaterThan(0.04)
    }
  })
  it('is made of rubber and leather where it should be, and the boots have no pips: those need more than half of the wrinkles', () => {
    const g = gear('sealegs', W, 0.12, 0, FRONT, shapes).geometry(),
      k = g.getAttribute('kind'),
      c = g.getAttribute('color')
    let boots = 0
    for (let i = 0; i < k.count; i++)
      if (k.getX(i) === KIND.rubber) {
        boots++
        expect(c.getW(i)).toBeLessThan(0.3)
      }
    expect(boots).toBeGreaterThan(600)
    const q = gear('quickhands', W, 0.12, 0, FRONT, shapes).geometry(),
      a = q.getAttribute('color'),
      kind = q.getAttribute('kind')
    for (let i = 0; i < kind.count; i++) if (kind.getX(i) === KIND.rubber) expect(a.getW(i)).toBe(1)
  })
})
