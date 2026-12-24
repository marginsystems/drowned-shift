import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('every smoothstep in the shader has its edges in order: the other way round is undefined in GLSL', () => {
  const pairs = [...readFileSync('src/zombies/view.ts', 'utf8').matchAll(/smoothstep\((?:w\.w \* )?([\d.]+), (?:w\.w \* )?([\d.]+),/g)].map(m => [+m[1], +m[2]])
  expect(pairs.length).toBeGreaterThan(8); for (const [from, to] of pairs) expect(from).toBeLessThan(to)
})
