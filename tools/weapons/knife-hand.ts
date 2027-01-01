import { readFileSync, writeFileSync } from 'node:fs'
import { openGlb } from '../gltf.ts'

export const FROM = 'tools/weapons/hands.glb',
  TO = 'public/weapons/hands.glb'

export function only(file: Buffer, name: string): Buffer {
  const { g, bytes } = openGlb(file),
    node = g.nodes.find(n => n.name === name)
  if (!node) throw new Error(`There is no ${name}`)
  if (node.mesh === undefined) throw new Error(`${name} has no mesh`)
  const accessors: object[] = [],
    views: object[] = [],
    parts: Buffer[] = []
  let end = 0
  const view = (i: number) => {
    const v = g.bufferViews[i],
      gap = -end & 3
    parts.push(Buffer.alloc(gap), bytes(i))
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
  const images = (g.images ?? []).map(i => ({ ...i, bufferView: view(i.bufferView) })),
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
