// Splits the bodies into meshes by name.
import * as THREE from 'three'
import { SHAPES } from './face.ts'
import { ACROSS, type Close } from './view.ts'

export const bodiesFrom = (scene: THREE.Object3D, bodies: number, lods: number) =>
  Array.from({ length: bodies }, (_, b) =>
    Array.from({ length: lods }, (_, l) => {
      const m = scene.getObjectByName(`body${b}_${l}`) as THREE.Mesh | undefined
      if (!m) throw new Error(`body${b}_${l} is missing`)
      return { geometry: m.geometry, material: m.material as THREE.MeshStandardMaterial }
    }),
  )
export const closeFrom = (scene: THREE.Object3D, bodies: number): Close[] =>
  Array.from({ length: bodies }, (_, b) => {
    const [near, far] = (['near', 'far'] as const).map(k => {
      const m = scene.getObjectByName(`close${b}_${k}`) as THREE.Mesh | undefined
      if (!m) throw new Error(`close${b}_${k} is missing`)
      return m
    })
    return {
      near: near.geometry,
      far: far.geometry,
      material: near.material as THREE.MeshStandardMaterial,
      faces: facesOf(near.geometry, near.userData.eyes as Parameters<typeof facesOf>[1]),
    }
  })
/** The shapes of a face are in the file as morph targets, of which only the corners that move are there. The tool put those first. three.js would mix them for a whole
 *  mesh at once, but here each one of the drowned has its own face, so they go into a texture that the shader reads. The normals are halved in the file, as they can turn by more than 1. */
export function facesOf(g: THREE.BufferGeometry, eyes?: number[][]): Close['faces'] {
  if (g.userData.faces) return g.userData.faces as Close['faces'] // the game keeps the files it has read, and this one has been here before
  const P = g.morphAttributes.position,
    N = g.morphAttributes.normal
  if (P?.length !== SHAPES.length || N?.length !== SHAPES.length) return undefined
  let count = 0
  const n = P[0].count
  g.morphAttributes = {} // or three.js keeps them, and draws with its own way of mixing
  for (let k = 0; k < SHAPES.length; k++)
    for (let i = n - 1; i >= count; i--)
      if (P[k].getX(i) || P[k].getY(i) || P[k].getZ(i) || N[k].getX(i) || N[k].getY(i) || N[k].getZ(i)) {
        count = i + 1
        break
      }
  const wide = ACROSS * 2,
    high = Math.max(1, Math.ceil(count / ACROSS)) * SHAPES.length,
    d = new Uint16Array(wide * high * 4),
    half = THREE.DataUtils.toHalfFloat
  for (let k = 0; k < SHAPES.length; k++)
    for (let i = 0; i < count; i++) {
      const at = ((Math.floor(i / ACROSS) * SHAPES.length + k) * wide + (i % ACROSS) * 2) * 4
      d[at] = half(P[k].getX(i))
      d[at + 1] = half(P[k].getY(i))
      d[at + 2] = half(P[k].getZ(i))
      d[at + 4] = half(N[k].getX(i) * 2)
      d[at + 5] = half(N[k].getY(i) * 2)
      d[at + 6] = half(N[k].getZ(i) * 2)
    }
  const map = new THREE.DataTexture(d, wide, high, THREE.RGBAFormat, THREE.HalfFloatType)
  map.minFilter = map.magFilter = THREE.NearestFilter
  map.needsUpdate = true
  return (g.userData.faces = {
    map,
    count,
    eyes: [0, 1].map(i => new THREE.Vector4().fromArray(eyes?.[i] ?? [0, 0, 0, 0])),
  })
}
