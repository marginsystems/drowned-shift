import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { EYE, PLAIN, eyeFade } from '../../src/zombies/view.ts'

it('every smoothstep in the shader has its edges in order: the other way round is undefined in GLSL', () => {
  const pairs = [...readFileSync('src/zombies/view.ts', 'utf8').matchAll(/smoothstep\((?:w\.w \* )?([\d.]+), (?:w\.w \* )?([\d.]+),/g)].map(m => [+m[1], +m[2]])
  expect(pairs.length).toBeGreaterThan(8); for (const [from, to] of pairs) expect(from).toBeLessThan(to)
})

it('from afar the eyes only glint, and at arm\'s length the glint gives way to the eye itself', () => {
  expect(EYE.near).toBeLessThan(EYE.far); for (const d of [4, 7, 30]) expect(eyeFade(d)).toBe(1); for (const d of [0, 0.3, 0.6]) expect(eyeFade(d)).toBe(0.06)
  for (let d = 0; d < 5; d += 0.1) expect(eyeFade(d + 0.1)).toBeGreaterThanOrEqual(eyeFade(d))
})

it('no normal is normalized without a look at its length, and three still has the line that is replaced for that', () => {
  expect(THREE.ShaderChunk.normal_fragment_begin.split(PLAIN).length).toBe(2)
  const own = readFileSync('src/zombies/view.ts', 'utf8'); expect(own).toContain("replace('#include <normal_fragment_begin>', SURE)"); expect(own).not.toMatch(/normalize\(\s*vFace\s*\)/)
})
