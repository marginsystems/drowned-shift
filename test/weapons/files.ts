// The real models from public/weapons/ in a test: shapes, places and joints. No pictures: nothing here looks at them.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

interface Gltf {
  scene?: number
  scenes: { nodes: number[] }[]
  nodes: {
    name: string
    mesh?: number
    children?: number[]
    translation?: number[]
    rotation?: number[]
    scale?: number[]
    extras?: object
  }[]
  meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[]
  accessors: { count: number; bufferView: number; byteOffset?: number; componentType: number }[]
  bufferViews: {
    byteOffset?: number
    byteLength: number
    byteStride?: number
    extensions?: {
      EXT_meshopt_compression?: {
        byteOffset?: number
        byteLength: number
        byteStride: number
        count: number
        mode: string
        filter?: string
      }
    }
  }[]
}
const read = new Map<string, THREE.Object3D>()
/** What `ctx.assets.gltf` gives, without a browser. */
export async function gltf(path: string): Promise<{ scene: THREE.Object3D; animations: [] }> {
  let scene = read.get(path)
  if (!scene) {
    const b = readFileSync(`public/${path}`),
      long = b.readUInt32LE(12),
      g = JSON.parse(b.toString('utf8', 20, 20 + long)) as Gltf,
      start = 28 + long,
      paint = new THREE.MeshStandardMaterial()
    // The guns from tools/weapons/models/ come packed, the others plain.
    await MeshoptDecoder.ready
    const views = g.bufferViews.map(v => {
      const e = v.extensions?.EXT_meshopt_compression
      if (!e) return b.subarray(start + (v.byteOffset ?? 0))
      const from = start + (e.byteOffset ?? 0),
        out = new Uint8Array(e.count * e.byteStride)
      MeshoptDecoder.decodeGltfBuffer(
        out,
        e.count,
        e.byteStride,
        b.subarray(from, from + e.byteLength),
        e.mode,
        e.filter,
      )
      return Buffer.from(out.buffer)
    })
    const solid = (p: Gltf['meshes'][number]['primitives'][number]) => {
      const P = g.accessors[p.attributes.POSITION],
        I = g.accessors[p.indices],
        every = g.bufferViews[P.bufferView].byteStride ?? 12,
        at = new Float32Array(P.count * 3),
        wide = I.componentType === 5125,
        points = views[P.bufferView],
        order = views[I.bufferView],
        first = P.byteOffset ?? 0,
        next = I.byteOffset ?? 0
      for (let i = 0; i < at.length; i++) at[i] = points.readFloatLE(first + Math.floor(i / 3) * every + (i % 3) * 4)
      const s = new THREE.BufferGeometry()
      s.setAttribute('position', new THREE.BufferAttribute(at, 3))
      s.setIndex(
        Array.from({ length: I.count }, (_, i) =>
          wide ? order.readUInt32LE(next + i * 4) : order.readUInt16LE(next + i * 2),
        ),
      )
      return new THREE.Mesh(s, paint)
    }
    const make = (i: number): THREE.Object3D => {
      const n = g.nodes[i],
        all = n.mesh === undefined ? [] : g.meshes[n.mesh].primitives.map(solid),
        o = all.length === 1 ? all[0] : new THREE.Group()
      if (all.length > 1) o.add(...all)
      o.name = n.name
      o.userData = structuredClone(n.extras ?? {})
      if (n.translation) o.position.fromArray(n.translation)
      if (n.rotation) o.quaternion.fromArray(n.rotation)
      if (n.scale) o.scale.fromArray(n.scale)
      for (const c of n.children ?? []) o.add(make(c))
      return o
    }
    scene = new THREE.Group()
    scene.add(...g.scenes[g.scene ?? 0].nodes.map(make))
    read.set(path, scene)
  }
  return { scene, animations: [] }
}

/** The same, but with every old hand and not only the one with the knife: from tools/weapons/hands.glb, which is not shipped. */
export const every = (path: string) => gltf(path === 'weapons/hands.glb' ? '../tools/weapons/hands.glb' : path)

/** The file with its skins, but without its pictures: there is nothing here that could unpack them. */
export async function skinned(path: string) {
  const b = readFileSync(`public/${path}`),
    long = b.readUInt32LE(12),
    g = JSON.parse(b.toString('utf8', 20, 20 + long)) as Record<string, unknown>
  for (const k of ['images', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired']) delete g[k]
  g.materials = (g.materials as { name: string }[]).map(m => ({ name: m.name }))
  const text = JSON.stringify(g),
    json = Buffer.from(text.padEnd(text.length + ((4 - (Buffer.byteLength(text) % 4)) % 4))),
    head = Buffer.alloc(20),
    bin = b.subarray(20 + long)
  head.write('glTF')
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(20 + json.length + bin.length, 8)
  head.writeUInt32LE(json.length, 12)
  head.write('JSON', 16)
  return new GLTFLoader().parseAsync(new Uint8Array(Buffer.concat([head, json, bin])).buffer, '')
}
