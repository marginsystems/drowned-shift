// The net of the gate is painted, not drawn: thin as twine is, and there from afar too.
import { describe, expect, it } from 'vitest'
import { HOLE, netting, smaller, twine, TWINE } from '../../src/stations/twine.ts'

const SIZE = 256,
  { colour, normal } = twine(SIZE),
  on = (x: number, y: number) => colour[(((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)) * 4 + 3] > 0

describe('the net of the gate', () => {
  it('is thin twine with open meshes: between a tenth and a fifth of it is covered', () => {
    let n = 0
    for (let i = 3; i < colour.length; i += 4) if (colour[i]) n++
    expect(n / SIZE / SIZE).toBeGreaterThan(0.1)
    expect(n / SIZE / SIZE).toBeLessThan(0.2)
    expect(TWINE.thick).toBeLessThan(0.012)
  })
  it('goes on over the edge of a piece: what is covered on one side is covered on the other', () => {
    let edge = 0,
      inside = 0,
      count = 0
    for (let i = 0; i < SIZE; i++) {
      if (on(SIZE - 1, i) !== on(0, i)) edge++
      if (on(i, SIZE - 1) !== on(i, 0)) edge++
      for (const at of [40, 90, 150, 200]) {
        if (on(at, i) !== on(at + 1, i)) inside++
        if (on(i, at) !== on(i, at + 1)) inside++
        count++
      }
    }
    expect(edge).toBeLessThanOrEqual(Math.max(12, (inside / count) * SIZE * 2.5))
  })
  it('does not get thinner from afar: every smaller picture has as much of it covered, as far as it has pixels for it', () => {
    const cover = (d: Uint8Array) => {
        let n = 0
        for (let i = 3; i < d.length; i += 4) if (d[i] >= HOLE * 255) n++
        return n / (d.length / 4)
      },
      all = smaller(colour, SIZE, true),
      whole = cover(colour)
    expect(all.map(l => l.width)).toEqual([256, 128, 64, 32, 16, 8, 4, 2, 1])
    for (const l of all) {
      expect(l.data).toHaveLength(l.width * l.height * 4)
      if (l.width >= 16) expect(Math.abs(cover(l.data) - whole), `${l.width}`).toBeLessThan(0.03)
    }
  })
  it('has a relief that stands on the net alone, and the same net each time', () => {
    for (let i = 0; i < normal.length; i += 4) {
      if (!colour[i + 3]) expect([normal[i], normal[i + 1]]).toEqual([127, 127])
      expect(normal[i + 2]).toBeGreaterThan(126)
    }
    const again = twine(SIZE)
    expect(again.colour).toEqual(colour)
    expect(again.normal).toEqual(normal)
    const { map, normalMap } = netting(64)
    expect(map.mipmaps).toHaveLength(7)
    expect(normalMap.mipmaps).toHaveLength(7)
    expect(map.generateMipmaps).toBe(false)
  })
})
