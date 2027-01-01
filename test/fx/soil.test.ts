import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createSoil, type Soil, SOIL } from '../../src/fx/soil.ts'

describe('what is on gun and gloves', () => {
  it('clears blood while paused without drying rain off the gloves', () => {
    const s = createSoil()
    s.splash(0.7)
    s.blood(0.4)
    s.frame(1, 0.7)
    expect(s.now.w).toBeGreaterThan(0)
    s.frame(0, 0, false)
    expect(s.now.toArray()).toEqual([0, 0, 0.7, 0])
  })

  const run = (s: Soil, seconds: number, rain = 0) => {
    for (let i = 0; i < seconds * 60; i++) s.frame(1 / 60, rain)
  }

  it('dries, gets more with each kill but never covers everything, and is washed off by the rain', () => {
    const s = createSoil()
    s.blood(0.2)
    run(s, 1)
    const first = s.now.x
    expect(first).toBeGreaterThan(0.15)
    expect(s.now.y).toBeLessThan(first * 0.5)
    run(s, SOIL.dry)
    expect(s.now.y).toBeCloseTo(s.now.x, 5)

    for (const much of [0.05, 0.16, 0.6]) {
      const o = createSoil()
      o.blood(much)
      run(o, SOIL.dry * 0.5)
      expect(o.now.y / o.now.x).toBeGreaterThan(0.4)
      expect(o.now.y / o.now.x, String(much)).toBeLessThan(0.65)
      o.blood(much)
      run(o, SOIL.dry * 0.5)
      expect(o.now.y / o.now.x).toBeLessThan(0.85)
    }

    const dry = s.now.y
    s.blood(0.2)
    expect(s.now.y).toBe(dry)
    expect(s.now.x).toBeGreaterThan(dry + 0.1)
    for (let i = 0; i < 40; i++) s.blood(0.34)
    expect(s.now.x).toBeLessThanOrEqual(SOIL.most)
    const before = s.now.x
    run(s, 20, 0.8)
    expect(s.now.z).toBeCloseTo(0.8, 5)
    expect(s.now.x).toBeLessThan(before - 0.15)
    run(s, SOIL.air)
    expect(s.now.z).toBe(0)
    s.reset()
    expect(s.now.toArray()).toEqual([0, 0, 0, 0])
  })

  it('goes into the shader of three.js once, and takes no texture', () => {
    const s = createSoil(),
      m = new THREE.MeshStandardMaterial(),
      mesh = new THREE.Mesh(new THREE.BufferGeometry(), m),
      { vertexShader, fragmentShader } = THREE.ShaderLib.physical
    let before = 0
    m.onBeforeCompile = () => {
      before++
    }
    s.dress(mesh)
    s.dress(mesh)
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader }
    m.onBeforeCompile(shader as never, null as never)
    expect(before).toBe(1)
    expect(shader.uniforms.soil.value).toBe(s.now)
    expect(shader.fragmentShader.split('uniform vec4 soil;').length).toBe(2)
    expect(shader.fragmentShader.split('sampler').length).toBe(fragmentShader.split('sampler').length)
    expect(shader.vertexShader).toContain('vSoil = position')
  })
})
