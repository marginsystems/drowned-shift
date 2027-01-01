import * as THREE from 'three'

const TONE = [0.78, 0.87, 0.92]
const LEAST = [0.085, 0.1, 0.108]

function mist(map: THREE.Texture): THREE.MeshStandardMaterial {
  const paint = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0,
    emissive: new THREE.Color().fromArray(LEAST),
  })
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight /= 1.0 + 1.7 * outgoingLight;\n#include <opaque_fragment>',
    )
  }
  return paint
}

interface Mist {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  place: Float32Array
  tint: Float32Array
  uv: Float32Array
  at: THREE.BufferAttribute
  dye: THREE.BufferAttribute
  cut: THREE.BufferAttribute
}

export function addQuad(index: number[], v: number): void {
  index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
}

export function createMist(name: string, count: number, index: number[], map: THREE.Texture, order: number): Mist {
  const place = new Float32Array(count * 3),
    tint = new Float32Array(count * 4),
    uv = new Float32Array(count * 2),
    above = new Float32Array(count * 3)
  for (let v = 0; v < count; v++) {
    tint.set(TONE, v * 4)
    above[v * 3 + 1] = 1
  }
  const shape = new THREE.BufferGeometry(),
    at = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage),
    dye = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage),
    cut = new THREE.BufferAttribute(uv, 2)
  shape.setAttribute('position', at)
  shape.setAttribute('color', dye)
  shape.setAttribute('uv', cut)
  shape.setAttribute('normal', new THREE.BufferAttribute(above, 3))
  shape.setIndex(index)

  const mesh = new THREE.Mesh(shape, mist(map))
  mesh.name = name
  mesh.frustumCulled = false
  mesh.renderOrder = order
  return { mesh, place, tint, uv, at, dye, cut }
}
