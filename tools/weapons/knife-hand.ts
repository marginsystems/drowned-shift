// Takes the hand that holds the knife out of tools/weapons/hands.glb, with its pictures, and writes public/weapons/hands.glb. Nothing in it is packed or
// rounded anew: every byte is the one of the large file. The other 18 hands are not shipped, since the arms of arms.glb hold the guns.
// node tools/weapons/knife-hand.ts   after build.py has made the hands
import { readFileSync, writeFileSync } from 'node:fs'

export const FROM = 'tools/weapons/hands.glb',
  TO = 'public/weapons/hands.glb'

/** As much of a GLB as is read here. The rest goes along unread. */
interface Glb {
  scene?: number
  scenes: object[]
  nodes: { name: string; mesh: number }[]
  accessors: { bufferView: number }[]
  bufferViews: { byteOffset?: number; byteLength: number }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
  images: { bufferView: number }[]
}
/** A GLB with the one node of that name, and every material and picture of the old one. */
export function only(file: Buffer, name: string) {
  const long = file.readUInt32LE(12),
    g = JSON.parse(file.toString('utf8', 20, 20 + long)) as Glb,
    old = file.subarray(28 + long)
  const node = g.nodes.find(n => n.name === name)
  if (!node) throw new Error(`There is no ${name}`)
  const accessors: object[] = [],
    views: object[] = [],
    parts: Buffer[] = []
  let end = 0
  const view = (i: number) => {
    const v = g.bufferViews[i],
      from = v.byteOffset ?? 0,
      gap = -end & 3
    parts.push(Buffer.alloc(gap), old.subarray(from, from + v.byteLength))
    views.push({ ...v, byteOffset: end + gap })
    end += gap + v.byteLength
    return views.length - 1
  }
  const accessor = (i: number) => accessors.push({ ...g.accessors[i], bufferView: view(g.accessors[i].bufferView) }) - 1
  const mesh = g.meshes[node.mesh],
    primitives = mesh.primitives.map(p => ({
      ...p,
      attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, accessor(i)])),
      indices: accessor(p.indices),
    }))
  const images = g.images.map(i => ({ ...i, bufferView: view(i.bufferView) })),
    rest = -end & 3
  parts.push(Buffer.alloc(rest))
  end += rest
  const text = Buffer.from(
    JSON.stringify({
      ...g,
      scenes: [{ ...g.scenes[g.scene ?? 0], nodes: [0] }],
      scene: 0,
      nodes: [{ ...node, mesh: 0 }],
      meshes: [{ ...mesh, primitives }],
      images,
      accessors,
      bufferViews: views,
      buffers: [{ byteLength: end }],
    }),
  )
  const json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]),
    head = Buffer.alloc(20),
    between = Buffer.alloc(8)
  head.write('glTF')
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + json.length + end, 8)
  head.writeUInt32LE(json.length, 12)
  head.write('JSON', 16)
  between.writeUInt32LE(end)
  between.write('BIN\0', 4)
  return Buffer.concat([head, json, between, ...parts])
}

if (process.argv[1]?.endsWith('knife-hand.ts')) {
  const file = only(readFileSync(FROM), 'knife_hand')
  writeFileSync(TO, file)
  console.log(`${TO}: ${(file.length / 1e6).toFixed(2)} MB`)
}
