import { MeshoptEncoder } from 'meshoptimizer'
await MeshoptEncoder.ready

export interface Shape {
  positions: Float32Array
  normals: Float32Array
  uvs: Uint16Array
  index: Uint32Array
  points: number
}

export interface Parts {
  generator: string
  extensions: readonly string[]
  roots: readonly number[]
  nodes: readonly object[]
  meshes: readonly object[]
}

export interface Writer {
  readonly size: number
  addBytes(bytes: Uint8Array): number
  addShape(shape: Shape): { attributes: { POSITION: number; NORMAL: number; TEXCOORD_0: number }; indices: number }
  write(parts: Parts, more?: object): Buffer
}

export function frame(json: object, size: number, chunks: readonly Buffer[]): Buffer {
  const bare = Buffer.from(JSON.stringify(json)),
    text = Buffer.concat([bare, Buffer.alloc(-bare.length & 3, 32)]),
    head = Buffer.alloc(20),
    mid = Buffer.alloc(8)
  head.write('glTF', 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + text.length + size, 8)
  head.writeUInt32LE(text.length, 12)
  head.write('JSON', 16)
  mid.writeUInt32LE(size, 0)
  mid.write('BIN\0', 4)
  return Buffer.concat([head, text, mid, ...chunks])
}

function bounds(packed: Uint8Array, points: number): { min: number[]; max: number[] } {
  const bits = new Int32Array(packed.buffer, packed.byteOffset, points * 3),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < points * 3; i++) {
    const v = ((bits[i] << 8) >> 8) * 2 ** (bits[i] >> 24)
    lo[i % 3] = Math.min(lo[i % 3], v)
    hi[i % 3] = Math.max(hi[i % 3], v)
  }
  return { min: lo.map(Math.fround), max: hi.map(Math.fround) }
}

export function createGlb(): Writer {
  const chunks: Buffer[] = [],
    views: object[] = [],
    accessors: object[] = []
  let size = 0,
    open = 0

  function add(bytes: Uint8Array): number {
    const at = size,
      pad = -bytes.length & 3
    chunks.push(Buffer.from(bytes), Buffer.alloc(pad))
    size += bytes.length + pad
    return at
  }

  function stream(data: Uint8Array, count: number, stride: number, mode: string, filter: string, target: number) {
    const packed = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode),
      long = count * stride
    views.push({
      buffer: 1,
      byteOffset: open,
      byteLength: long,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
      target,
      extensions: {
        EXT_meshopt_compression: {
          buffer: 0,
          byteOffset: add(packed),
          byteLength: packed.length,
          byteStride: stride,
          count,
          mode,
          ...(filter ? { filter } : {}),
        },
      },
    })
    open += long + (-long & 3)
    return views.length - 1
  }

  return {
    get size() {
      return size
    },
    addBytes(bytes) {
      views.push({ buffer: 0, byteOffset: add(bytes), byteLength: bytes.length })
      return views.length - 1
    },
    addShape({ positions, normals, uvs, index, points }) {
      const first = accessors.length,
        near = MeshoptEncoder.encodeFilterExp(positions, points, 12, 15),
        turned = MeshoptEncoder.encodeFilterOct(normals, points, 4, 8),
        short = points < 65536,
        corners = new Uint8Array((short ? Uint16Array.from(index) : index).buffer)
      accessors.push(
        {
          bufferView: stream(near, points, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962),
          componentType: 5126,
          count: points,
          type: 'VEC3',
          ...bounds(near, points),
        },
        {
          bufferView: stream(turned, points, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962),
          componentType: 5120,
          normalized: true,
          count: points,
          type: 'VEC3',
        },
        {
          bufferView: stream(new Uint8Array(uvs.buffer), points, 4, 'ATTRIBUTES', '', 34962),
          componentType: 5123,
          normalized: true,
          count: points,
          type: 'VEC2',
        },
        {
          bufferView: stream(corners, index.length, short ? 2 : 4, 'TRIANGLES', '', 34963),
          componentType: short ? 5123 : 5125,
          count: index.length,
          type: 'SCALAR',
        },
      )
      return { attributes: { POSITION: first, NORMAL: first + 1, TEXCOORD_0: first + 2 }, indices: first + 3 }
    },
    write({ generator, extensions, roots, nodes, meshes }, more = {}) {
      const json = {
        asset: { version: '2.0', generator },
        extensionsUsed: extensions,
        extensionsRequired: extensions,
        scene: 0,
        scenes: [{ name: 'Scene', nodes: roots }],
        nodes,
        meshes,
        accessors,
        bufferViews: views,
        ...more,
        buffers: [
          { byteLength: size },
          { byteLength: open, extensions: { EXT_meshopt_compression: { fallback: true } } },
        ],
      }
      return frame(json, size, chunks)
    },
  }
}
