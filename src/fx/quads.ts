import * as THREE from 'three'

interface Quads {
  data: Float32Array
  geometry: THREE.InstancedBufferGeometry
  changed: (slot?: number) => void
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
  geometry.instanceCount = 0
  return {
    data,
    geometry,
    changed(slot) {
      if (slot === undefined) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, data.length)
        buffer.needsUpdate = true
        return
      }
      const ranges = buffer.updateRanges,
        start = slot * floats,
        end = start + floats
      let merged = false
      for (const r of ranges) {
        const rEnd = r.start + r.count
        if (start <= rEnd && end >= r.start) {
          const lo = Math.min(r.start, start),
            hi = Math.max(rEnd, end)
          r.start = lo
          r.count = hi - lo
          merged = true
          break
        }
      }
      if (!merged) {
        if (ranges.length < 2) buffer.addUpdateRange(start, floats)
        else {
          buffer.clearUpdateRanges()
          buffer.addUpdateRange(0, data.length)
        }
      } else if (ranges.length === 2) {
        const [a, b] = ranges,
          aEnd = a.start + a.count,
          bEnd = b.start + b.count
        if (a.start <= bEnd && b.start <= aEnd) {
          const lo = Math.min(a.start, b.start),
            hi = Math.max(aEnd, bEnd)
          a.start = lo
          a.count = hi - lo
          ranges.pop()
        }
      }
      buffer.needsUpdate = true
    },
  }
}
