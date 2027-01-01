import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'

interface Mesh {
  name: string
  props: boolean
  vertices: number
  triangles: number
  short: boolean
  index: number
  p: number
  t: number
}
interface ProbeBox {
  zone: string
  low: number[]
  step: number[]
  count: number[]
  first: number
}
interface Probes {
  boxes: ProbeBox[]
  width: number
  height: number
  depth: number
  moon: number
  lamps: number
}

const file = readFileSync(new URL('../../public/world/cannery.bin', import.meta.url)),
  data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  head = new DataView(data).getUint32(0, true),
  begin = 4 + head

export const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head))) as {
  meshes: Mesh[]
  probes: Probes
}

export const halves = (at: number, count: number): Uint16Array => new Uint16Array(data, begin + at, count)

export const positions = (m: Mesh): Float32Array => new Float32Array(data, begin + m.p, m.vertices * 3)

export const tints = (m: Mesh): Uint8Array => new Uint8Array(data, begin + m.t, m.vertices * 4)

export const indices = (m: Mesh): Uint32Array =>
  new Uint32Array(m.short ? halves(m.index, m.triangles * 3) : new Uint32Array(data, begin + m.index, m.triangles * 3))

function treeOf(m: Mesh): MeshBVH {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions(m), 3))
  g.setIndex(new THREE.BufferAttribute(indices(m), 1))
  return new MeshBVH(g)
}

export const drawn = (which: (name: string) => boolean): MeshBVH[] => info.meshes.filter(m => which(m.name)).map(treeOf)

export const named = (meshes: readonly Mesh[]): { name: string; bvh: MeshBVH }[] =>
  meshes.map(m => ({ name: m.name, bvh: treeOf(m) }))
