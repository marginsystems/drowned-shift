import * as THREE from 'three'

interface Marks {
  geometry: THREE.InstancedBufferGeometry
  place: THREE.InstancedBufferAttribute
  form: THREE.InstancedBufferAttribute
  at: Float32Array
  how: Float32Array
}

export function createMarks(most: number): Marks {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5], 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const at = new Float32Array(most * 4),
    how = new Float32Array(most * 4),
    place = new THREE.InstancedBufferAttribute(at, 4),
    form = new THREE.InstancedBufferAttribute(how, 4)
  place.setUsage(THREE.DynamicDrawUsage)
  form.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('place', place)
  geometry.setAttribute('form', form)
  return { geometry, place, form, at, how }
}
