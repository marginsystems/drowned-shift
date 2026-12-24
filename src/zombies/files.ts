// Splits the bodies into meshes by name.
import type * as THREE from 'three'

export const bodiesFrom = (scene: THREE.Object3D, bodies: number, lods: number) => Array.from({ length: bodies }, (_, b) => Array.from({ length: lods }, (_, l) => {
  const m = scene.getObjectByName(`body${b}_${l}`) as THREE.Mesh | undefined; if (!m) throw new Error(`body${b}_${l} is missing`)
  return { geometry: m.geometry, material: m.material as THREE.MeshStandardMaterial }
}))
