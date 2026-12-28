import * as THREE from 'three'
import { expect, it } from 'vitest'
import { createGore } from '../../src/weapons/gore.ts'

it('cleans the blade when Blood is disabled during a pause and ignores cuts while it is off', () => {
  const settings = { gore: true }, stain = createGore(settings)
  const blade = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())
  stain.dress(blade)
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  blade.material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null!)
  const amount = shader.uniforms.gore!.value as THREE.Vector2
  stain.add(0.2); stain.frame(1)
  expect(amount.x).toBeGreaterThan(0)
  settings.gore = false; stain.frame(0)
  expect(amount.x).toBe(0); expect(stain.red.value).toBe(0)
  stain.add(0.5); settings.gore = true; stain.frame(1)
  expect(amount.x).toBe(0)
  stain.add(0.2); expect(amount.x).toBeGreaterThan(0)
})
