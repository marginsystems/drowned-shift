// Splits the bodies into meshes by name.
import type * as THREE from 'three'
import type { Close } from './view.ts'

export const bodiesFrom = (scene: THREE.Object3D, bodies: number, lods: number) => Array.from({ length: bodies }, (_, b) => Array.from({ length: lods }, (_, l) => {
  const m = scene.getObjectByName(`body${b}_${l}`) as THREE.Mesh | undefined; if (!m) throw new Error(`body${b}_${l} is missing`)
  return { geometry: m.geometry, material: m.material as THREE.MeshStandardMaterial }
}))
export const closeFrom = (scene: THREE.Object3D, bodies: number): Close[] => Array.from({ length: bodies }, (_, b) => {
  const [near, far] = ['near', 'far'].map(k => { const m = scene.getObjectByName(`close${b}_${k}`) as THREE.Mesh | undefined; if (!m) throw new Error(`close${b}_${k} is missing`); return m })
  return { near: near.geometry, far: far.geometry, material: near.material as THREE.MeshStandardMaterial }
})
