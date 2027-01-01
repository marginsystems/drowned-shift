import { readFileSync, readdirSync } from 'node:fs'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { PLAIN } from '../../../src/zombies/view/light.ts'

const folder = 'src/zombies/view/',
  own = readdirSync(folder)
    .map(file => readFileSync(folder + file, 'utf8'))
    .join('\n')

it('every smoothstep in the shader has its edges in order: the other way round is undefined in GLSL', () => {
  const pairs = [
    ...(own + readFileSync('src/zombies/wounds.ts', 'utf8')).matchAll(
      /smoothstep\((?:w\.w \* )?([\d.]+), (?:w\.w \* )?([\d.]+),/g,
    ),
  ].map(m => [+m[1], +m[2]])
  expect(pairs.length).toBeGreaterThan(8)
  for (const [from, to] of pairs) expect(from).toBeLessThan(to)
})

it('no normal is normalized without a look at its length, and three still has the line that is replaced for that', () => {
  expect(THREE.ShaderChunk.normal_fragment_begin.split(PLAIN).length).toBe(2)
  expect(own).toContain("replace('#include <normal_fragment_begin>', SURE)")
  expect(own).not.toMatch(/normalize\(\s*vFace\s*\)/)
})
