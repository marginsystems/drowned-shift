import * as THREE from 'three'

export interface Quads {
  data: Float32Array
  geometry: THREE.InstancedBufferGeometry
  changed: () => void
}

export function createQuads(room: number, floats: number): Quads {
  const data = new Float32Array(room * floats),
    buffer = new THREE.InstancedInterleavedBuffer(data, floats)
  buffer.setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  for (let i = 0; i < floats / 4; i++)
    geometry.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4))
  geometry.instanceCount = room
  return {
    data,
    geometry,
    changed() {
      buffer.needsUpdate = true
    },
  }
}
