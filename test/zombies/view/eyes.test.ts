import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { EYE, eyeFade } from '../../../src/zombies/view/eyes.ts'

it("from afar the eyes only glint, and at arm's length the glint gives way to the eye itself", () => {
  expect(EYE.near).toBeLessThan(EYE.far)
  for (const d of [4, 7, 30]) expect(eyeFade(d)).toBe(1)
  for (const d of [0, 0.3, 0.6]) expect(eyeFade(d)).toBe(0.06)
  for (let d = 0; d < 5; d += 0.1) expect(eyeFade(d + 0.1)).toBeGreaterThanOrEqual(eyeFade(d))
})

it('the noise of a compressed map is no eye: an eye glows, and all of them did a little, in patches', () => {
  const shader = readFileSync('src/zombies/view/fragment.ts', 'utf8'),
    [, from, to] = /float eye = smoothstep\(([\d.]+), ([\d.]+), texelRoughness\.b\)/.exec(shader)!.map(Number)
  expect(from).toBeGreaterThan(0.41)
  expect(to).toBeLessThan(0.95)
  expect(from).toBeLessThan(to)
})
