import { expect, it } from 'vitest'
import * as THREE from 'three'
import { quickShadows } from '../../src/core/shadows.ts'

quickShadows()
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, from = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), part = chunk.slice(from, chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'))
/** The lines of the shader as they are, as a function: 4 × 4 texels, 1 in the light and 0 in the shade, and where between two of them the point lies. */
const lines = part.slice(part.indexOf('float a ='), part.indexOf('#undef AT')).replace('float a', 'let a')
let reads = 0
const soft = new Function('AT', 'mix', 'f', `let shadow = 1.0; ${lines} return shadow`) as (at: (x: number, y: number) => number, mix: (a: number, b: number, k: number) => number, f: { x: number; y: number }) => number
const shade = (map: number[], x: number, y: number) => { reads = 0; return soft((i, j) => { reads++; return map[(j + 1) * 4 + i + 1]! }, (a, b, k) => a * (1 - k) + b * k, { x, y }) }
/** What three.js gives: a square of three texels that lies between them. */
const box = (map: number[], x: number, y: number) => { const w = (k: number) => [1 - k, 1, 1, k]; let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += map[j * 4 + i]! * w(x)[i]! * w(y)[j]!; return s / 9 }

it('gives at the edge of a shadow what three.js gives', () => {
  let seed = 7, seen = 0; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let n = 0; n < 4000; n++) {
    // An edge that goes through the square at any angle.
    const a = dice() * 7, off = dice() * 4 - 2, map = Array.from({ length: 16 }, (_, k) => +((k % 4 - 1.5) * Math.cos(a) + ((k >> 2) - 1.5) * Math.sin(a) > off)), x = dice(), y = dice(), s = shade(map, x, y), miss = Math.abs(s - box(map, x, y))
    // Where the edge only cuts a corner off, the six may not see it. That corner counts for less than a quarter.
    if (reads > 6) { expect(miss).toBeLessThan(1e-10); seen++ } else expect(miss).toBeLessThan(0.23)
  }
  expect(seen).toBeGreaterThan(1000)
})
it('reads six of the sixteen where there is no edge', () => {
  expect([shade(Array(16).fill(1), 0.3, 0.7), reads]).toEqual([1, 6])
  expect([shade(Array(16).fill(0), 0.3, 0.7), reads]).toEqual([0, 6])
})
it('misses no strip of light, and no thin shadow, along a row or a column', () => {
  for (let k = 0; k < 4; k++) for (const lit of [0, 1]) for (const row of [0, 1]) { const map = Array.from({ length: 16 }, (_, i) => (row ? i >> 2 : i % 4) === k ? lit : 1 - lit); expect(shade(map, 0.4, 0.6)).toBeCloseTo(box(map, 0.4, 0.6), 10) }
})
it('misses no spot of 2 × 2 texels, wherever it lies', () => {
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (const lit of [0, 1]) { const map = Array.from({ length: 16 }, (_, i) => (i % 4 === x || i % 4 === x + 1) && (i >> 2 === y || i >> 2 === y + 1) ? lit : 1 - lit); expect(shade(map, 0.4, 0.6)).toBeCloseTo(box(map, 0.4, 0.6), 10) }
})
it('misses no thread along a diagonal', () => {
  for (const way of [1, -1]) for (let k = -3; k < 7; k++) for (const lit of [0, 1]) {
    const on = Array.from({ length: 16 }, (_, i) => (i % 4) + way * (i >> 2) === k), map = on.map(o => o ? lit : 1 - lit)
    if (on.filter(Boolean).length > 1) expect(shade(map, 0.4, 0.6)).toBeCloseTo(box(map, 0.4, 0.6), 10) // alone in a corner it hardly counts
  }
})
it('is put in once', () => { quickShadows(); expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(chunk) })
