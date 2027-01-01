import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { softShots } from '../../src/weapons/screen.ts'

describe('the light of a shot on the gun', () => {
  const chunk = '#include <lights_fragment_begin>',
    loops = (s: string) =>
      ['i < NUM_POINT_LIGHTS', 'gunSoft =', 'i < NUM_SPOT_LIGHTS', 'i < NUM_DIR_LIGHTS'].map(x => s.indexOf(x))
  const inOrder = (at: number[]) => at.every((x, i) => x > (at[i - 1] ?? -1))
  it('is softened after the shots and before the lamps of the room and the moon, in the loops of three.js and in those another part put in their place', () => {
    const plain = softShots(`a;\n${chunk}\nb;`),
      own = softShots(
        `a;\n${THREE.ShaderChunk.lights_fragment_begin.replace('IncidentLight directLight;', 'IncidentLight directLight; vec3 mine;')}\nb;`,
      )
    for (const s of [plain, own]) {
      expect(inOrder(loops(s)), String(loops(s))).toBe(true)
      expect(s.split('gunSoft =').length).toBe(2)
      expect(s.startsWith('a;') && s.endsWith('b;')).toBe(true)
    }
    expect(own).toContain('vec3 mine;')
  })
  it('says so when the lights are not where they were, and does not just do nothing', () => {
    expect(() => softShots('no lights here')).toThrow()
    expect(() => softShots(`${chunk}\n${THREE.ShaderChunk.lights_fragment_begin}`)).toThrow()
  })
})
