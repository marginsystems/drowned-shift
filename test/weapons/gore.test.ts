import * as THREE from 'three'
import { expect, it } from 'vitest'
import { createGore } from '../../src/weapons/gore.ts'

function blade() {
  const settings = { gore: true },
    stain = createGore(settings, [-0.049, -0.224, -0.099, 0.002])
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())
  const shader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  }
  // Light, grain and rain have already dressed the weapon before the blade is given its film.
  mesh.material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '// rain\n#include <emissivemap_fragment>',
    )
  }
  stain.dress(mesh)
  stain.dress(mesh)
  mesh.material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null!)
  const amount = shader.uniforms.gore.value as THREE.Vector2,
    cuts = shader.uniforms.goreCuts.value as THREE.Vector4[]
  return { settings, stain, amount, cuts, shader }
}

it('cleans the blade when Blood is disabled during a pause and ignores cuts while it is off', () => {
  const { settings, stain, amount, cuts } = blade()
  stain.add(0.2)
  stain.frame(1)
  expect(amount.x).toBeGreaterThan(0)
  settings.gore = false
  stain.frame(0)
  expect(amount.x).toBe(0)
  expect(stain.red.value).toBe(0)
  expect(cuts.every(c => c.lengthSq() === 0)).toBe(true)
  stain.add(0.5)
  settings.gore = true
  stain.frame(1)
  expect(amount.x).toBe(0)
  stain.add(0.2)
  expect(amount.x).toBeGreaterThan(0)
})

it('keeps older streaks dry as a fresh stroke lands somewhere else, and resets for a replay', () => {
  const { stain, amount, cuts } = blade()
  stain.frame(120)
  stain.add(0.11)
  const first = cuts[0].clone()
  expect(first.w).toBe(1)
  expect(amount.y).toBe(0)
  stain.frame(20)
  expect(cuts[0].w).toBe(0)
  expect(amount.y).toBe(1)
  stain.add(0.2)
  expect(cuts[1].w).toBe(1)
  expect(cuts[1].x).not.toBe(first.x)
  expect(cuts[1].z).toBeGreaterThan(first.z)
  expect(cuts[0].w).toBe(0)
  expect(amount.y).toBe(1)
  const red = stain.red.value
  stain.frame(75)
  expect(stain.red.value).toBeCloseTo(red / 2)
  stain.reset()
  stain.add(0.11)
  expect(cuts[0]).toEqual(first)
})

it('bounds the amount and reuses the same stroke records across sustained cuts', () => {
  const { stain, cuts } = blade(),
    original = cuts.slice()
  for (let i = 0; i < 400; i++) {
    stain.add(0.035)
    stain.frame(1 / 60)
  }
  expect(stain.red.value).toBeGreaterThan(0.95)
  expect(stain.red.value).toBeLessThanOrEqual(1)
  expect(cuts).toHaveLength(original.length)
  for (let i = 0; i < original.length; i++) expect(cuts[i]).toBe(original[i])
})

it('changes the material once after rain and before lighting, including on instanced teeth', () => {
  const { shader } = blade(),
    f = shader.fragmentShader
  expect(shader.uniforms.goreAt.value.toArray()).toEqual([-0.049, -0.224, -0.099, 0.002])
  expect(shader.vertexShader).toContain('instanceMatrix * vec4(position')
  expect(f.match(/uniform vec2 gore;/g)).toHaveLength(1)
  expect(f.indexOf('// rain')).toBeGreaterThan(0)
  expect(f.indexOf('dFdx(height)')).toBeGreaterThan(f.indexOf('// rain'))
  expect(f.indexOf('dFdx(height)')).toBeLessThan(f.indexOf('#include <lights_physical_fragment>'))
})
