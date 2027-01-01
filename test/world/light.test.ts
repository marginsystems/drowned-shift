import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { lightAll, type Shared } from '../../src/world/shade.ts'

/** What three.js would hand to a graphics card, as far as the changes of the parts go. */
function shaderOf(m: THREE.MeshStandardMaterial) {
  const s = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  }
  m.onBeforeCompile(s as never, null as never)
  return s
}
/** Like the gun in the hand: on top of what is there already, it opens the loop over the lights and changes it. */
function another(m: THREE.MeshStandardMaterial) {
  const before = m.onBeforeCompile.bind(m),
    key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (s, r) => {
    before(s, r)
    s.fragmentShader =
      s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin) +
      '// another'
  }
  m.customProgramCacheKey = () => key() + '|another'
}
const full = (shared: Shared) => Object.assign(shared, { wProbes: { value: 1 } })
const asks = () => {
  const m = new THREE.MeshStandardMaterial(),
    o = new THREE.Group()
  o.add(new THREE.Mesh(new THREE.BufferGeometry(), m))
  return { m, o }
}

describe('the light for what the other parts draw', () => {
  it('is the same whether the map or the gun was there first', () => {
    const early = asks(),
      late = asks(),
      there = full({}),
      coming: Shared = {}
    lightAll(early.o, there)
    another(early.m)
    lightAll(late.o, coming)
    another(late.m)
    full(coming)
    lightAll(late.o, coming, true)
    const a = shaderOf(early.m),
      b = shaderOf(late.m)
    expect(b.fragmentShader).toBe(a.fragmentShader)
    expect(b.vertexShader).toBe(a.vertexShader)
    expect(b.uniforms.wProbes).toBe(coming.wProbes)
    expect(late.m.customProgramCacheKey()).toBe(early.m.customProgramCacheKey())
    // What the second half of our change uses, the first half has to have made.
    for (const s of [a, b]) {
      expect(s.fragmentShader.match(/vec3 wIrr = /g)).toHaveLength(1)
      expect(s.fragmentShader).toContain('irradiance = wIrr;')
      expect(s.fragmentShader).toContain('// another')
    }
  })
  it('leaves a material as three.js has it until the map is there, and then draws it anew', () => {
    const { m, o } = asks(),
      coming: Shared = {}
    lightAll(o, coming)
    expect(shaderOf(m).fragmentShader).toBe(THREE.ShaderLib.standard.fragmentShader)
    const key = m.customProgramCacheKey(),
      version = m.version
    full(coming)
    lightAll(o, coming, true)
    expect(m.customProgramCacheKey()).not.toBe(key)
    expect(m.version).toBeGreaterThan(version)
    expect(shaderOf(m).fragmentShader).toContain('irradiance = wIrr;')
  })
  it('comes also to what was hung on it in the meantime, and only once to each', () => {
    const { o } = asks(),
      coming: Shared = {}
    lightAll(o, coming)
    const more = new THREE.MeshStandardMaterial()
    o.add(new THREE.Mesh(new THREE.BufferGeometry(), [more, new THREE.MeshBasicMaterial()]))
    full(coming)
    lightAll(o, coming, true)
    lightAll(o, coming, true)
    expect(shaderOf(more).fragmentShader.match(/vec3 wIrr = /g)).toHaveLength(1)
  })
})
