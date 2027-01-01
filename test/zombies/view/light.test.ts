import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { OUTFITS } from '../../../src/zombies/outfits.ts'
import { PALE, WAN } from '../../../src/zombies/view/light.ts'

const fragment = readFileSync('src/zombies/view/fragment.ts', 'utf8')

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
  expect(Math.max(...PALE.tint)).toBeLessThanOrEqual(1.4)
  expect(fragment).toContain("replace('#include <opaque_fragment>', WAN)")
  expect(readFileSync('src/zombies/view/vertex.ts', 'utf8')).toContain(
    'if (piece.w < 0.5) { vTone *= vWorn.rgb; vWorn.a = -1.0; }',
  )
  for (const list of OUTFITS)
    for (const o of list)
      for (let i = 7; i < 32; i += 4) if (!o.off.length) expect(o.texels[i]).toBeGreaterThanOrEqual(0)
})

it('before a window the outline comes first: less of the light of the room on the front, but the eyes, the wet edge and a shot stay as bright as they were', () => {
  expect(PALE.window).toBeGreaterThan(0.4)
  expect(PALE.window).toBeLessThan(0.8)
  const line = WAN.split('\n').find(l => l.includes('float before'))!
  expect(line).toContain('clamp(-vOne.y, 0.0, 1.0)')
  expect(WAN).not.toContain('totalEmissive')
  expect(line).toMatch(
    /lamp = \(reflectedLight\.directDiffuse \+ reflectedLight\.indirectDiffuse \* \(1\.0 - [\d.]+ \* before \* \(1\.0 - eye\)\)\)/,
  )
})

it('however bright the lamp and wherever one stands, no light is taken off that is not there', () => {
  expect(WAN).not.toMatch(/outgoingLight -=/)
  expect(WAN).toContain(', wan) * calm - found)')
  const lights = [
    [0, 0, 0],
    [0.01, 0.006, 0.002],
    [1, 0.7, 0.3],
    [30, 18, 6],
    [400, 260, 90],
    [2, 3, 5],
  ]
  for (const direct of lights)
    for (const room of lights)
      for (const before of [0, 0.5, 1])
        for (const skin of [0, 1]) {
          const lamp = direct.map((d, k) => d + room[k] * (1 - PALE.window * before)),
            much = lamp[0] * 0.3 + lamp[1] * 0.6 + lamp[2] * 0.1,
            calm = skin ? 1 / (1 + PALE.tame * much) : 1,
            wan = PALE.much * skin
          for (let k = 0; k < 3; k++) {
            const out = (lamp[k] * (1 - wan) + much * PALE.tint[k] * wan) * calm
            expect(out).toBeGreaterThanOrEqual(0)
            if (!skin) {
              expect(out).toBeGreaterThanOrEqual(direct[k])
              if (!before) expect(out).toBeCloseTo(direct[k] + room[k], 9)
            }
          }
        }
})

it('a bright light is held back on skin whatever its colour, a dim one is not, and cold light keeps its colour', () => {
  const calm = WAN.split('\n').find(l => l.includes('float calm'))!
  expect(calm).toContain('mix(1.0, 1.0 / (1.0 + ' + PALE.tame + ' * much), skin)')
  expect(calm.split('//')[0]).not.toMatch(/warm|wan/)
  expect(1 / (1 + PALE.tame * 0.1)).toBeGreaterThan(0.98)
  expect(1 / (1 + PALE.tame * 4)).toBeLessThan(0.65)
  expect(WAN).toContain('float warm = smoothstep(0.0, 0.5, (lamp.r - lamp.b) / max(lamp.r, 1e-4))')
})

it('a runnel shines only with light that is there: that of the room, and the storm as far as it lies on them', () => {
  const line = WAN.split('\n').filter(l => l.includes('outgoingLight += film.w'))
  expect(line).toHaveLength(1)
  const [room, sea] = line[0].slice(line[0].indexOf('(line.x')).split('+ line.y')
  expect(room).toContain('* mix(lamp,')
  expect(sea).toMatch(/^ \* storm \* min\(1\.0, 8\.0 \* dot\(found, /)
  expect(fragment).toContain('float storm = vOne.y < 0.0 ? max(0.45, -vOne.y) : 0.45 * (1.0 - vOne.y);')
})
