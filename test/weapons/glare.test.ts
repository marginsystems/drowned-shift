// The light over the gun: all of it on the frame of the shot, nothing left a moment later.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createGlare } from '../../src/weapons/glare.ts'
import { HOLDS } from '../../src/weapons/holds.ts'

const at = new THREE.Vector3(0, -0.03, -0.8)
const light = (g: ReturnType<typeof createGlare>) =>
  g.mesh.scale.x > 0.01 ? (g.mesh.material as THREE.MeshBasicMaterial).color.r : 0

describe('glare', () => {
  for (const fps of [30, 60, 144])
    it(`is there on the frame of the shot and gone within a tenth of a second, at ${fps} frames a second`, () => {
      const g = createGlare()
      g.frame(1 / fps, at, 1)
      expect(light(g)).toBe(0)
      g.fire(0.2, 1)
      g.frame(1 / fps, at, 1)
      const first = light(g)
      expect(first).toBeGreaterThan(1.5)
      expect(g.mesh.position.distanceTo(at)).toBe(0)
      g.frame(1 / fps, at, 1)
      expect(light(g)).toBeLessThan(first)
      for (let t = 0; t < 0.1; t += 1 / fps) g.frame(1 / fps, at, 1)
      expect(light(g)).toBe(0)
    })
  it('hits as hard at the hip on the frame of the click, and leaves the rest to the real flash', () => {
    const hip = createGlare(),
      aimed = createGlare()
    hip.fire(0.2, 0)
    aimed.fire(0.2, 1)
    hip.frame(1 / 60, at, 1)
    aimed.frame(1 / 60, at, 1)
    expect(light(hip)).toBe(light(aimed))
    expect(hip.mesh.scale.x).toBeGreaterThan(aimed.mesh.scale.x)
    hip.frame(1 / 60, at, 1)
    aimed.frame(1 / 60, at, 1)
    expect(light(hip)).toBeLessThan(light(aimed) * 0.5)
    expect(light(hip)).toBeGreaterThan(0)
  })
  it('grows with the gun, which is drawn larger than life', () => {
    const plain = createGlare(),
      grown = createGlare()
    for (const g of [plain, grown]) g.fire(0.2, 1)
    for (let i = 0; i < 2; i++) {
      plain.frame(1 / 60, at, 1)
      grown.frame(1 / 60, at, 1.57)
      expect(grown.mesh.scale.x).toBeCloseTo(plain.mesh.scale.x * 1.57, 6)
    }
  })
  it('lies over the gun, but stays behind one whose muzzle is wider than the flame', () => {
    const g = createGlare(),
      hidden = () => (g.mesh.material as THREE.MeshBasicMaterial).depthTest
    expect(hidden()).toBe(false)
    g.fire(0.1, 1, true)
    expect(hidden()).toBe(true)
    g.fire(0.1, 1)
    expect(hidden()).toBe(false)
    expect(
      Object.keys(HOLDS)
        .filter(id => HOLDS[id]!.bell)
        .sort(),
    ).toEqual(['flare', 'lmg'])
  })
  it('is measured with the depth of the gun, which has the front of it to itself', () => {
    const s = { vertexShader: THREE.ShaderLib.basic.vertexShader }
    ;(createGlare('gl_Position.z * 0.5').mesh.material as THREE.Material).onBeforeCompile(
      s as THREE.WebGLProgramParametersWithUniforms,
      null!,
    )
    expect(s.vertexShader).toContain('gl_Position.z = gl_Position.z * 0.5;')
  })
  it('a gun without powder shows none', () => {
    const g = createGlare()
    g.fire(0, 1)
    g.frame(1 / 60, at, 1)
    expect(light(g)).toBe(0)
  })
})
