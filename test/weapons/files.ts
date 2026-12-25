// The real models from public/weapons/ in a test: shapes, places and joints. No pictures: nothing here looks at them.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'

interface Gltf {
  scene?: number; scenes: { nodes: number[] }[]
  nodes: { name: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; extras?: object }[]
  meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[]
  accessors: { count: number; bufferView: number; byteOffset?: number; componentType: number }[]; bufferViews: { byteOffset?: number; byteStride?: number }[]
}
const read = new Map<string, THREE.Object3D>()
/** What `ctx.assets.gltf` gives, without a browser. */
export async function gltf(path: string): Promise<{ scene: THREE.Object3D; animations: [] }> {
  let scene = read.get(path)
  if (!scene) {
    const b = readFileSync(`public/${path}`), long = b.readUInt32LE(12), g = JSON.parse(b.toString('utf8', 20, 20 + long)) as Gltf, start = 28 + long, paint = new THREE.MeshStandardMaterial()
    const place = (a: Gltf['accessors'][number]) => start + (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0)
    const solid = (p: Gltf['meshes'][number]['primitives'][number]) => {
      const P = g.accessors[p.attributes.POSITION], I = g.accessors[p.indices], every = g.bufferViews[P.bufferView].byteStride ?? 12, at = new Float32Array(P.count * 3), wide = I.componentType === 5125
      for (let i = 0; i < at.length; i++) at[i] = b.readFloatLE(place(P) + Math.floor(i / 3) * every + (i % 3) * 4)
      const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(at, 3)); s.setIndex(Array.from({ length: I.count }, (_, i) => wide ? b.readUInt32LE(place(I) + i * 4) : b.readUInt16LE(place(I) + i * 2)))
      return new THREE.Mesh(s, paint)
    }
    const make = (i: number): THREE.Object3D => {
      const n = g.nodes[i], all = n.mesh === undefined ? [] : g.meshes[n.mesh].primitives.map(solid), o = all.length === 1 ? all[0] : new THREE.Group()
      if (all.length > 1) o.add(...all)
      o.name = n.name; o.userData = structuredClone(n.extras ?? {}); if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale)
      for (const c of n.children ?? []) o.add(make(c)); return o
    }
    scene = new THREE.Group(); scene.add(...g.scenes[g.scene ?? 0].nodes.map(make)); read.set(path, scene)
  }
  return { scene, animations: [] }
}
