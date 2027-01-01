type Three = [number, number, number]
type Four = [number, number, number, number]

interface Packed {
  byteOffset?: number
  byteLength: number
  byteStride: number
  count: number
  mode: string
  filter?: string
}

interface Sparse {
  count: number
  indices: { bufferView: number }
  values: { bufferView: number }
}

interface Accessor {
  bufferView: number
  byteOffset?: number
  componentType: 5120 | 5121 | 5122 | 5123 | 5125 | 5126
  count: number
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4'
  normalized?: boolean
  sparse?: Sparse
}

interface BufferView {
  byteOffset?: number
  byteLength: number
  byteStride?: number
  extensions?: { EXT_meshopt_compression?: Packed }
}

export interface Primitive {
  attributes: Record<string, number>
  indices: number
  material?: number
  targets?: Record<string, number>[]
}

interface GltfNode {
  name: string
  mesh?: number
  skin?: number
  children?: number[]
  translation?: Three
  rotation?: Four
  scale?: Three
  extras?: object
}

interface Material {
  name: string
  normalTexture?: object
  occlusionTexture?: object
  pbrMetallicRoughness?: { baseColorTexture?: object; metallicRoughnessTexture?: object }
}

interface Picture {
  name: string
  bufferView: number
  mimeType: string
}

export interface Gltf {
  scene?: number
  scenes: { nodes: number[] }[]
  nodes: GltfNode[]
  meshes: { name: string; primitives: Primitive[] }[]
  accessors: Accessor[]
  bufferViews: BufferView[]
  images?: Picture[]
  materials?: Material[]
  textures?: object[]
  skins?: { joints: number[] }[]
  extensionsRequired?: string[]
}

export interface Glb {
  file: Buffer
  g: Gltf
  start: number
  from: (accessor: number) => number
  bytes: (view: number) => Buffer
}

export function openGlb(file: Buffer): Glb {
  const long = file.readUInt32LE(12),
    start = 28 + long,
    g = JSON.parse(file.toString('utf8', 20, 20 + long)) as Gltf
  return {
    file,
    g,
    start,
    from: accessor => {
      const { bufferView, byteOffset = 0 } = g.accessors[accessor]
      return start + (g.bufferViews[bufferView].byteOffset ?? 0) + byteOffset
    },
    bytes: view => {
      const { byteOffset = 0, byteLength } = g.bufferViews[view]
      return file.subarray(start + byteOffset, start + byteOffset + byteLength)
    },
  }
}

export function unpainted(g: Gltf, plain: (material: Material) => object): object {
  const gone = ['images', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired']
  return {
    ...Object.fromEntries(Object.entries(g).filter(([key]) => !gone.includes(key))),
    materials: g.materials?.map(plain),
  }
}
