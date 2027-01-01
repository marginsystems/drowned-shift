import { expect, it } from 'vitest'
import * as THREE from 'three'
import { quickShadows } from '../../src/core/shadows.ts'

quickShadows()
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment,
  from = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'),
  part = chunk.slice(from, chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'))
/** Evaluates the patched GLSL logic directly for any 4 × 4 binary shadow map and fractional offset f in [0, 1)^2. */
const body = part
  .slice(part.indexOf('vec2 hi ='), part.indexOf('#undef AT'))
  .replace(/#define AT[^\n]+\n/, '')
  .replace(
    /vec2 hi =[^;]+;/,
    'const hi = { x: f.x >= 0.5 ? 1 : 0, y: f.y >= 0.5 ? 1 : 0 }, s = { x: hi.x * 3 - 1, y: hi.y * 3 - 1 }, o = { x: 2 - hi.x * 3, y: 2 - hi.y * 3 }, a = { x: Math.max(f.x, 1 - f.x), y: Math.max(f.y, 1 - f.y) }, b = { x: 1 - a.x, y: 1 - a.y };',
  )
  .replaceAll('float ', 'let ')
let reads = 0
const soft = new Function('AT', 'f', `let shadow = 1.0; ${body} return shadow`) as (
  at: (x: number, y: number) => number,
  f: { x: number; y: number },
) => number
const shade = (map: number[], x: number, y: number) => {
  reads = 0
  return soft(
    (i, j) => {
      reads++
      return map[(j + 1) * 4 + i + 1]!
    },
    { x, y },
  )
}
/** What three.js gives: a square of three texels that lies between them. */
const box = (map: number[], x: number, y: number) => {
  const w = (k: number) => [1 - k, 1, 1, k]
  let s = 0
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += map[j * 4 + i]! * w(x)[i]! * w(y)[j]!
  return s / 9
}

it('gives at the edge of a shadow what three.js gives', () => {
  let seed = 7,
    seen = 0
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 4000; n++) {
    // An edge that goes through the square at any angle.
    const a = dice() * 7,
      off = dice() * 4 - 2,
      map = Array.from(
        { length: 16 },
        (_, k) => +(((k % 4) - 1.5) * Math.cos(a) + ((k >> 2) - 1.5) * Math.sin(a) > off),
      ),
      x = dice(),
      y = dice(),
      s = shade(map, x, y),
      miss = Math.abs(s - box(map, x, y))
    if (reads > 9) {
      expect(miss).toBeLessThan(1e-10)
      seen++
    } else expect(miss).toBeLessThanOrEqual(0.22 + 1e-10)
  }
  expect(seen).toBeGreaterThan(1000)
})
it('bounds omitted contribution to at most 0.22 across all 65,536 shadow patterns', () => {
  const map = Array(16).fill(0)
  const samples = [
    [0, 0],
    [0.25, 0.25],
    [0.34, 0.34],
    [0.5, 0.5],
    [0.66, 0.66],
    [0.75, 0.25],
    [0.99, 0.01],
    [0.1, 0.5],
    [0.5, 0.85],
  ] as const
  let worst = 0
  for (let bits = 0; bits < 65536; bits++) {
    for (let i = 0; i < 16; i++) map[i] = (bits >> i) & 1
    for (const [x, y] of samples) {
      const s = shade(map, x, y),
        exact = box(map, x, y),
        miss = Math.abs(s - exact)
      if (reads > 9) expect(miss).toBeLessThan(1e-10)
      if (miss > worst) worst = miss
    }
  }
  expect(worst).toBeLessThanOrEqual(0.22 + 1e-10)
  // At f = (0.5, 0.5) the omitted weight exceeds 0.22, so every pattern reads all 16 texels with zero error.
  const sparse = Array.from({ length: 16 }, (_, i) => ([0, 4, 9, 13, 14, 15].includes(i) ? 1 : 0))
  expect(shade(sparse, 0.5, 0.5)).toBeCloseTo(box(sparse, 0.5, 0.5), 10)
  expect(reads).toBe(16)
})
it('reads nine of the sixteen where there is no edge and weight is bounded', () => {
  expect([shade(Array(16).fill(1), 0.2, 0.8), reads]).toEqual([1, 9])
  expect([shade(Array(16).fill(0), 0.2, 0.8), reads]).toEqual([0, 9])
  expect([shade(Array(16).fill(1), 0.5, 0.5), reads]).toEqual([1, 16])
})
it('misses no spot of 2 × 2 texels, wherever it lies', () => {
  for (let x = 0; x < 3; x++)
    for (let y = 0; y < 3; y++)
      for (const lit of [0, 1]) {
        const map = Array.from({ length: 16 }, (_, i) =>
          (i % 4 === x || i % 4 === x + 1) && (i >> 2 === y || i >> 2 === y + 1) ? lit : 1 - lit,
        )
        expect(shade(map, 0.4, 0.6)).toBeCloseTo(box(map, 0.4, 0.6), 10)
      }
})
it('is put in once', () => {
  quickShadows()
  expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(chunk)
})
