import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder as M } from 'meshoptimizer'
import { createGlb } from '../glb.ts'
await M.ready

interface GunNode {
  name: string
  at: number
  points: number
  corners: number
  home: number[]
}

interface Gun {
  name: string
  nodes: GunNode[]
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
const glb = createGlb(),
  meshes: { name: string; primitives: object[] }[] = [],
  nodes: Node[] = [{ name: 'gun', children: [] }]
for (const n of gun.nodes) {
  const all = new Float32Array(blob.buffer.slice(blob.byteOffset + n.at, blob.byteOffset + n.at + n.points * 32)),
    index = new Uint32Array(
      blob.buffer.slice(blob.byteOffset + n.at + n.points * 32, blob.byteOffset + n.at + n.points * 32 + n.corners * 4),
    )
  const [remap, points] = M.reorderMesh(index, true, true),
    pos = new Float32Array(points * 3),
    nor = new Float32Array(points * 4),
    uv = new Uint16Array(points * 2)
  for (let i = 0; i < n.points; i++) {
    const j = remap[i]
    if (j === 0xffffffff) continue
    for (let k = 0; k < 3; k++) {
      pos[j * 3 + k] = Math.round(all[i * 8 + k] * 1e5) / 1e5
      nor[j * 4 + k] = all[i * 8 + 3 + k]
    }
    for (let k = 0; k < 2; k++) uv[j * 2 + k] = Math.round(Math.min(1, Math.max(0, all[i * 8 + 6 + k])) * 65535)
  }
  const shape = glb.addShape({ positions: pos, normals: nor, uvs: uv, index, points })
  meshes.push({ name: n.name, primitives: [{ ...shape, material: 0 }] })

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
const shapes = glb.size
const images = gun.images.map(im => {
  const b = readFileSync(im.file)
  console.log(`  ${im.name}: ${Math.round(b.length / 1000)} kB`)
  return { name: `${gun.name} ${im.name}`, mimeType: 'image/webp', bufferView: glb.addBytes(b) }
})
const parts = {
  generator: 'Drowned Shift, tools/weapons/models',
  extensions: ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'],
  roots: [0],
  nodes,
  meshes,
}
const file = glb.write(parts, {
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
})
writeFileSync(out, file)
console.log(`  shapes: ${Math.round(shapes / 1000)} kB. All: ${Math.round(file.length / 1000)} kB`)
