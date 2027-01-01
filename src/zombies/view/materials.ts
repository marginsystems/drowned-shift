import * as THREE from 'three'
import type { Close, Faces } from '../files.ts'
import { plainSheet } from '../fine.ts'
import { STIFF } from '../outfits.ts'
import { patchFragment, patchShadow } from './fragment.ts'
import { patchVertex } from './vertex.ts'

export class Materials {
  readonly lit: THREE.MeshStandardMaterial[] = []
  readonly sheet: { value: THREE.DataArrayTexture } = { value: plainSheet() }
  readonly fineOn = { value: 0 }
  readonly depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  readonly distance = new THREE.MeshDistanceMaterial()
  private readonly bones: { value: THREE.DataTexture }
  private readonly faces: THREE.DataTexture[] = []
  private readonly plain: number

  constructor(map: THREE.DataTexture, bodies: readonly THREE.MeshStandardMaterial[]) {
    this.bones = { value: map }
    this.plain = bodies.length
    this.dressShadow(this.depth)
    this.dressShadow(this.distance)
    bodies.forEach((m, b) => this.dress(m, b, false))
  }

  private dressShadow(m: THREE.Material) {
    m.onBeforeCompile = s => {
      s.uniforms.boneMap = this.bones
      s.vertexShader = patchVertex(s.vertexShader, false)
      s.fragmentShader = patchShadow(s.fragmentShader)
    }
    m.customProgramCacheKey = () => 'drowned-shadow'
  }

  dressClose(c: Close, b: number): void {
    if (c.faces) this.faces.push(c.faces.map)
    this.dress(c.material, b, true, c.faces)
  }

  private dress(mat: THREE.MeshStandardMaterial, b: number, near: boolean, faces?: Faces) {
    this.lit.push(mat)
    if (near) mat.alphaToCoverage = true
    mat.onBeforeCompile = s => {
      s.uniforms.boneMap = this.bones
      s.uniforms.fineMap = this.sheet
      s.uniforms.fineOn = this.fineOn
      s.uniforms.stiff = { value: STIFF[b] ?? -1 }
      s.vertexShader = patchVertex(s.vertexShader, true, near)
      if (near) {
        s.uniforms.faceMap = { value: faces?.map ?? this.bones.value }
        s.uniforms.faceCount = { value: faces?.count ?? 0 }
        s.uniforms.faceEyes = { value: faces?.eyes ?? [new THREE.Vector4(), new THREE.Vector4()] }
      }
      s.fragmentShader = patchFragment(s.fragmentShader, near)
    }
    mat.customProgramCacheKey = () => (near ? 'drowned-near' : 'drowned')
  }

  freeClose(): void {
    for (const m of this.lit.slice(this.plain))
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) t?.dispose()
    for (const f of this.faces) f.dispose()
  }
}
