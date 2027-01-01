// The last step of shop.py: node pack.ts <folder with gun.json, mesh.bin and the pictures> <out.glb>. Points and triangles go through meshopt, which the game reads
// (src/core/assets.ts). Places keep to a hundredth of a millimetre. No node is scaled, so that whatever hangs on a part stays in metres.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder as M } from 'meshoptimizer'
await M.ready
/** What shop.py writes: where the numbers of each shape are in mesh.bin, and its marks and pictures. */
interface Gun {
  name: string
  nodes: { name: string; at: number; points: number; corners: number; home: number[] }[]
  marks: Record<string, number[]>
  images: { name: string; file: string }[]
}
interface Node {
  name: string
  mesh?: number
  children?: number[]
  translation?: number[]
}
const [dir, out] = process.argv.slice(2),
  gun = JSON.parse(readFileSync(`${dir}/gun.json`, 'utf8')) as Gun,
  blob = readFileSync(`${dir}/mesh.bin`)
const chunks: Buffer[] = [],
  views: object[] = [],
  accessors: object[] = [],
  meshes: { name: string; primitives: object[] }[] = [],
  nodes: Node[] = [{ name: 'gun', children: [] }]
let size = 0,
  open = 0
const add = (bytes: Uint8Array) => {
  const at = size
  chunks.push(Buffer.from(bytes))
  size += bytes.length
  const pad = -size & 3
  if (pad) {
    chunks.push(Buffer.alloc(pad))
    size += pad
  }
  return at
}
/** One stream: what it is when it is open, and what it is in the file. */
function stream(data: Uint8Array, count: number, stride: number, mode: string, filter: string, target: number) {
  const packed = M.encodeGltfBuffer(data, count, stride, mode),
    at = open
  open += count * stride + (-(count * stride) & 3)
  views.push({
    buffer: 1,
    byteOffset: at,
    byteLength: count * stride,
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
  return views.length - 1
}
for (const n of gun.nodes) {
  const all = new Float32Array(blob.buffer.slice(blob.byteOffset + n.at, blob.byteOffset + n.at + n.points * 32)),
    index = new Uint32Array(
      blob.buffer.slice(blob.byteOffset + n.at + n.points * 32, blob.byteOffset + n.at + n.points * 32 + n.corners * 4),
    )
  const [remap, points] = M.reorderMesh(index, true, true),
    pos = new Float32Array(points * 3),
    nor = new Float32Array(points * 4),
    uv = new Uint16Array(points * 2)
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < n.points; i++) {
    const j = remap[i]
    if (j === 0xffffffff) continue
    for (let k = 0; k < 3; k++) {
      pos[j * 3 + k] = Math.round(all[i * 8 + k] * 1e5) / 1e5
      nor[j * 4 + k] = all[i * 8 + 3 + k]
    }
    for (let k = 0; k < 2; k++) uv[j * 2 + k] = Math.round(Math.min(1, Math.max(0, all[i * 8 + 6 + k])) * 65535)
  }
  const near = M.encodeFilterExp(pos, points, 12, 15),
    open_ = new Int32Array(near.buffer, near.byteOffset, points * 3)
  // The bounds are those of the numbers as they come out again: a mantissa of 24 bits and its power of two.
  for (let i = 0; i < points * 3; i++) {
    const v = ((open_[i] << 8) >> 8) * 2 ** (open_[i] >> 24)
    lo[i % 3] = Math.min(lo[i % 3], v)
    hi[i % 3] = Math.max(hi[i % 3], v)
  }
  const a = accessors.length
  accessors.push(
    {
      bufferView: stream(near, points, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962),
      componentType: 5126,
      count: points,
      type: 'VEC3',
      min: lo.map(Math.fround),
      max: hi.map(Math.fround),
    },
    {
      bufferView: stream(M.encodeFilterOct(nor, points, 4, 8), points, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962),
      componentType: 5120,
      normalized: true,
      count: points,
      type: 'VEC3',
    },
    {
      bufferView: stream(new Uint8Array(uv.buffer), points, 4, 'ATTRIBUTES', '', 34962),
      componentType: 5123,
      normalized: true,
      count: points,
      type: 'VEC2',
    },
    {
      bufferView:
        points < 65536
          ? stream(new Uint8Array(Uint16Array.from(index).buffer), index.length, 2, 'TRIANGLES', '', 34963)
          : stream(new Uint8Array(index.buffer), index.length, 4, 'TRIANGLES', '', 34963),
      componentType: points < 65536 ? 5123 : 5125,
      count: index.length,
      type: 'SCALAR',
    },
  )
  meshes.push({
    name: n.name,
    primitives: [{ attributes: { POSITION: a, NORMAL: a + 1, TEXCOORD_0: a + 2 }, indices: a + 3, material: 0 }],
  })
  // `barrel/shell` hangs on `barrel` and goes along with it.
  const [name, under] = n.name.split('/').reverse(),
    holder = under ? nodes.find(o => o.name === under)! : nodes[0],
    from = (under && holder.translation) || [0, 0, 0],
    home = n.home.map((v, i) => Math.round((v - from[i]) * 1e6) / 1e6)
  meshes.at(-1)!.name = name
  ;(holder.children ??= []).push(
    nodes.push({ name, mesh: meshes.length - 1, ...(home.some(v => v) ? { translation: home } : {}) }) - 1,
  )
  console.log(`  ${n.name}: ${index.length / 3} triangles, ${points} points`)
}
for (const [name, at] of Object.entries(gun.marks)) nodes[0].children!.push(nodes.push({ name, translation: at }) - 1)
const shapes = size
const images = gun.images.map(im => {
  const b = readFileSync(im.file)
  console.log(`  ${im.name}: ${Math.round(b.length / 1000)} kB`)
  views.push({ buffer: 0, byteOffset: add(b), byteLength: b.length })
  return { name: `${gun.name} ${im.name}`, mimeType: 'image/webp', bufferView: views.length - 1 }
})
const file = {
  asset: { version: '2.0', generator: 'Drowned Shift, tools/weapons/models' },
  extensionsUsed: ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'],
  scene: 0,
  scenes: [{ name: 'Scene', nodes: [0] }],
  nodes,
  meshes,
  accessors,
  bufferViews: views,
  materials: [
    {
      name: gun.name,
      normalTexture: { index: 1 },
      occlusionTexture: { index: 2 },
      pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } },
    },
  ],
  textures: images.map((_, i) => ({ sampler: 0, extensions: { EXT_texture_webp: { source: i } } })),
  samplers: [{ magFilter: 9729, minFilter: 9987 }],
  images,
  buffers: [{ byteLength: size }, { byteLength: open, extensions: { EXT_meshopt_compression: { fallback: true } } }],
}
let text = Buffer.from(JSON.stringify(file))
text = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)])
const head = Buffer.alloc(20),
  mid = Buffer.alloc(8)
head.write('glTF', 0)
head.writeUInt32LE(2, 4)
head.writeUInt32LE(28 + text.length + size, 8)
head.writeUInt32LE(text.length, 12)
head.write('JSON', 16)
mid.writeUInt32LE(size, 0)
mid.write('BIN\0', 4)
writeFileSync(out, Buffer.concat([head, text, mid, ...chunks]))
console.log(`  shapes: ${Math.round(shapes / 1000)} kB. All: ${Math.round((28 + text.length + size) / 1000)} kB`)
