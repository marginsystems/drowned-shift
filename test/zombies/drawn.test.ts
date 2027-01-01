import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { sweep } from '../../src/zombies/hits.ts'
import { BONES } from '../../src/zombies/motion.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { files } from './stage.ts'

interface Gltf {
  nodes: { name: string; mesh: number }[]
  meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[]
  accessors: { bufferView: number; count: number; componentType: number }[]
  bufferViews: { byteOffset: number }[]
}
/** The mesh as it is drawn, straight from the file. */
function drawn(name: string): THREE.BufferGeometry {
  const file = readFileSync(new URL('../../public/zombies/bodies.glb', import.meta.url)),
    n = file.readUInt32LE(12),
    g = JSON.parse(file.toString('utf8', 20, 20 + n)) as Gltf,
    bin = 28 + n,
    node = g.nodes.find(o => o.name === name)!,
    prim = g.meshes[node.mesh].primitives[0]
  const at = (k: number, type: number) => {
    const a = g.accessors[k]
    expect(a.componentType).toBe(type)
    return { from: bin + g.bufferViews[a.bufferView].byteOffset, count: a.count }
  }
  const P = at(prim.attributes.POSITION, 5126),
    I = at(prim.indices, 5123),
    p = new Float32Array(P.count * 3),
    index = Array.from({ length: I.count }, (_, i) => file.readUInt16LE(I.from + i * 2))
  for (let i = 0; i < p.length; i++) p[i] = file.readFloatLE(P.from + i * 4)
  const o = new THREE.BufferGeometry()
  o.setAttribute('position', new THREE.BufferAttribute(p, 3))
  o.setIndex(index)
  return o
}
describe('what is drawn is what is hit', () => {
  const { rig } = files()
  it.each(rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: nine shots in ten that meet the body count, few beside it do',
    (_n, k) => {
      const body = rig.bodies[k],
        mesh = new THREE.Mesh(drawn(`body${k}_2`), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
        z = {
          wq: new Float32Array(BONES * 4),
          wp: Float32Array.from(body.rest),
          gone: new Float32Array(BONES),
          size: 1,
        } as unknown as Drowned
      for (let i = 0; i < BONES; i++) z.wq[i * 4 + 3] = 1
      const ray = new THREE.Raycaster(),
        o = new THREE.Vector3(),
        d = new THREE.Vector3(),
        nn = new THREE.Vector3(),
        hit = { distance: 0, bone: -1 }
      let both = 0,
        missed = 0,
        beside = 0
      for (let a = 0; a < 4; a++) {
        const w = (a * Math.PI) / 2 + 0.3
        d.set(-Math.sin(w), 0, -Math.cos(w))
        for (let y = 0.05; y < 2; y += 0.05)
          for (let x = -0.9; x <= 0.9; x += 0.05) {
            o.set(Math.sin(w) * 4 + Math.cos(w) * x, y, Math.cos(w) * 4 - Math.sin(w) * x)
            ray.set(o, d)
            const seen = ray.intersectObject(mesh).length > 0,
              counts = sweep(z, body, o, d, 30, hit, nn)
            if (seen && counts) both++
            else if (seen) missed++
            else if (counts) beside++
          }
      }
      expect(both).toBeGreaterThan(250)
      expect(both / (both + missed)).toBeGreaterThan(0.9)
      expect(beside / (both + beside)).toBeLessThan(0.27)
    },
  )
})

it('every point of every version has a normal: one without a length is not a number in the shader, and the wet floor spreads that over the picture', () => {
  const file = readFileSync(new URL('../../public/zombies/bodies.glb', import.meta.url)),
    n = file.readUInt32LE(12),
    g = JSON.parse(file.toString('utf8', 20, 20 + n)) as Gltf & {
      meshes: { name: string; primitives: { attributes: { NORMAL: number } }[] }[]
    }
  expect(g.meshes.length).toBe(18)
  for (const m of g.meshes) {
    const a = g.accessors[m.primitives[0].attributes.NORMAL],
      from = 28 + n + g.bufferViews[a.bufferView].byteOffset
    let short = 0
    expect(a.componentType).toBe(5120)
    for (let i = 0; i < a.count; i++)
      if (
        Math.hypot(file.readInt8(from + i * 4), file.readInt8(from + i * 4 + 1), file.readInt8(from + i * 4 + 2)) <
        0.9 * 127
      )
        short++
    expect(short, m.name).toBe(0)
  }
})
