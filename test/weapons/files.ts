import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { openGlb, unpainted, type Primitive } from '../../tools/gltf.ts'

interface Scene {
  scene: THREE.Object3D
  animations: []
}
const read = new Map<string, THREE.Object3D>()

export async function gltf(path: string): Promise<Scene> {
  let scene = read.get(path)
  if (!scene) {
    const { file: b, g, start } = openGlb(readFileSync(`public/${path}`)),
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
    const solid = (p: Primitive) => {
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
  const { file, g, start } = openGlb(readFileSync(`public/${path}`)),
    text = JSON.stringify(unpainted(g, ({ name }) => ({ name }))),
    json = Buffer.from(text.padEnd(text.length + ((4 - (Buffer.byteLength(text) % 4)) % 4))),
    head = Buffer.alloc(20),
    bin = file.subarray(start - 8)
  head.write('glTF')
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(20 + json.length + bin.length, 8)
  head.writeUInt32LE(json.length, 12)
  head.write('JSON', 16)
  return new GLTFLoader().parseAsync(new Uint8Array(Buffer.concat([head, json, bin])).buffer, '')
}
