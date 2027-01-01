import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

interface Packed {
  byteOffset?: number
  byteLength: number
  byteStride: number
  count: number
  mode: string
  filter?: string
}
interface GltfNode {
  name: string
  mesh?: number
  children?: number[]
  translation?: number[]
  rotation?: number[]
  scale?: number[]
  extras?: object
}

interface Accessor {
  count: number
  bufferView: number
  byteOffset?: number
  componentType: number
}

interface BufferView {
  byteOffset?: number
  byteLength: number
  byteStride?: number
  extensions?: { EXT_meshopt_compression?: Packed }
}

interface Gltf {
  scene?: number
  scenes: { nodes: number[] }[]
  nodes: GltfNode[]
  meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[]
  accessors: Accessor[]
  bufferViews: BufferView[]
}
interface Scene {
  scene: THREE.Object3D
  animations: []
}
const read = new Map<string, THREE.Object3D>()

export async function gltf(path: string): Promise<Scene> {
  let scene = read.get(path)
  if (!scene) {
    const b = readFileSync(`public/${path}`),
      long = b.readUInt32LE(12),
      g = JSON.parse(b.toString('utf8', 20, 20 + long)) as Gltf,
      start = 28 + long,
      paint = new THREE.MeshStandardMaterial()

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

export const every = (path: string): Promise<Scene> =>
  gltf(path === 'weapons/hands.glb' ? '../tools/weapons/hands.glb' : path)

export async function skinned(path: string): Promise<GLTF> {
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
