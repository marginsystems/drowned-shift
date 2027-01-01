import type * as THREE from 'three'

export type Uniforms = Record<string, THREE.IUniform>

export type MakePass = (
  uniforms: Uniforms,
  fragmentShader: string,
  defines?: Record<string, unknown>,
) => THREE.ShaderMaterial

export type DrawPass = (material: THREE.Material, to: THREE.WebGLRenderTarget | null) => void

export type Quality = 'high' | 'low'

export const uniform = <T>(value: T): { value: T } => ({ value })
