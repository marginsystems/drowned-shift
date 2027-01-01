// The player's own hands at the stations. They are seen as near as the hands on the gun, and right after them.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { KIND } from '../../src/stations/materials.ts'
import { readShapes, type ShapeName } from '../../src/stations/sculpt.ts'
import { traceVeins } from '../../src/stations/veins.ts'
import { toSurface } from './fake.ts'

const raw = readFileSync('public/stations/sculpt.bin'),
  shapes = readShapes(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
const OWN: ShapeName[] = ['grip', 'palm', 'hold', 'hug', 'pinch'],
  LOCKER: ShapeName[] = ['glove-left', 'glove-right', 'boot'],
  alpha = (name: ShapeName) => shapes.get(name)!.c!.filter((_, i) => i % 4 === 3)

describe('the gloves', () => {
  it('are on the hands of the player and on nobody else', () => {
    for (const [name, s] of shapes)
      expect(new Set(s.k), name).toEqual(
        new Set([OWN.includes(name) ? KIND.glove : LOCKER.includes(name) ? KIND.rubber : KIND.plain]),
      )
  })
  it.each(OWN)('are rubber with a sleeve of cloth over them: %s', name => {
    const s = shapes.get(name)!,
      a = alpha(name),
      rubber = a.filter(x => x > 0.5).length / a.length
    expect(rubber).toBeGreaterThan(0.3)
    expect(rubber).toBeLessThan(0.95)
    expect(a.filter(x => x > 0.05 && x < 0.95).length / a.length, 'a clean edge between the two').toBeLessThan(0.02)
    // Rubber is blue and the oilskin is not.
    let blue = 0
    for (let i = 0; i < a.length; i++) if (s.c![i * 4 + 2] > s.c![i * 4] === a[i] > 0.5) blue++
    expect(blue / a.length).toBeGreaterThan(0.98)
  })
  it('let the light through only where they are rubber, from the finger tips to the cuff', () => {
    const palm = shapes.get('palm')!,
      a = alpha('palm'),
      veins = traceVeins(palm, [0.108, 0.004, -0.063], [0.72, 0.1, 0.68], (x, _, z) => z > -0.035 && x < 0.1),
      at = veins.getAttribute('position'),
      run = veins.getAttribute('run')
    expect(at.count).toBeGreaterThan(300)
    const q = new THREE.Vector3()
    let first = 9,
      last = -9,
      tips = 0
    for (let i = 0; i < at.count; i++) {
      const { near, on, parts } = toSurface(q.fromBufferAttribute(at, i), palm.i, (v, out) =>
        out.fromArray(palm.p, v * 3),
      )
      expect(near, 'it lies on the hand').toBeLessThan(0.012)
      if (on.reduce((n, v, j) => n + a[v] * parts[j], 0) < 0.5)
        expect(run.getX(i), 'it is out before the sleeve').toBeGreaterThan(0.92)
      first = Math.min(first, run.getX(i))
      last = Math.max(last, run.getX(i))
      if (run.getX(i) < 0.25) tips++
    }
    expect(first).toBeCloseTo(0, 5)
    expect(last).toBeCloseTo(1, 2)
    expect(tips).toBeGreaterThan(40)
  })
})
