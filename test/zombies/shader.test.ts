import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { OUTFITS } from '../../src/zombies/outfits.ts'
import { EYE, PALE, PLAIN, WAN, eyeFade } from '../../src/zombies/view.ts'
import { hurtBy } from '../../src/zombies/wounds.ts'

it('every smoothstep in the shader has its edges in order: the other way round is undefined in GLSL', () => {
  const pairs = [
    ...(readFileSync('src/zombies/view.ts', 'utf8') + readFileSync('src/zombies/wounds.ts', 'utf8')).matchAll(
      /smoothstep\((?:w\.w \* )?([\d.]+), (?:w\.w \* )?([\d.]+),/g,
    ),
  ].map(m => [+m[1], +m[2]])
  expect(pairs.length).toBeGreaterThan(8)
  for (const [from, to] of pairs) expect(from).toBeLessThan(to)
})

it('no remark in the shader of the wounds swallows the end of a line of code', () => {
  const text = hurtBy(1, 2, 3).replace(/\/\/.*$/gm, '')
  for (const [open, close] of ['{}', '()', '[]']) expect(text.split(open).length).toBe(text.split(close).length)
})

it("from afar the eyes only glint, and at arm's length the glint gives way to the eye itself", () => {
  expect(EYE.near).toBeLessThan(EYE.far)
  for (const d of [4, 7, 30]) expect(eyeFade(d)).toBe(1)
  for (const d of [0, 0.3, 0.6]) expect(eyeFade(d)).toBe(0.06)
  for (let d = 0; d < 5; d += 0.1) expect(eyeFade(d + 0.1)).toBeGreaterThanOrEqual(eyeFade(d))
})

it('no normal is normalized without a look at its length, and three still has the line that is replaced for that', () => {
  expect(THREE.ShaderChunk.normal_fragment_begin.split(PLAIN).length).toBe(2)
  const own = readFileSync('src/zombies/view.ts', 'utf8')
  expect(own).toContain("replace('#include <normal_fragment_begin>', SURE)")
  expect(own).not.toMatch(/normalize\(\s*vFace\s*\)/)
})

it('their skin takes only a part of the colour of a warm lamp: after all light is added up, from names that three still has, and nothing but skin', () => {
  const lit = THREE.ShaderLib.standard.fragmentShader,
    end = lit.indexOf('#include <opaque_fragment>'),
    sum = lit.indexOf('vec3 outgoingLight = ')
  expect(lit.split('#include <opaque_fragment>').length).toBe(2)
  expect(sum).toBeGreaterThan(lit.indexOf('#include <lights_fragment_end>'))
  expect(end).toBeGreaterThan(sum)
  for (const name of ['reflectedLight.directDiffuse', 'reflectedLight.indirectDiffuse', 'material.diffuseColor']) {
    expect(WAN).toContain(name)
    expect(
      lit + THREE.ShaderChunk.lights_physical_pars_fragment + THREE.ShaderChunk.lights_physical_fragment,
    ).toContain(name)
  }
  expect(PALE.much).toBeGreaterThan(0.5)
  expect(PALE.much).toBeLessThan(1)
  expect(PALE.tint[1]).toBeGreaterThan(PALE.tint[0])
  expect(Math.max(...PALE.tint)).toBeLessThanOrEqual(1.4) // green against red, and no glow
  const own = readFileSync('src/zombies/view.ts', 'utf8')
  expect(own).toContain("replace('#include <opaque_fragment>', WAN)")
  expect(own).toContain('if (piece.w < 0.5) { vTone *= vWorn.rgb; vWorn.a = -1.0; }') // the mark of skin: below 0
  for (const list of OUTFITS)
    for (const o of list)
      for (let i = 7; i < 32; i += 4) if (!o.off.length) expect(o.texels[i]).toBeGreaterThanOrEqual(0) // no cloth has it
})
