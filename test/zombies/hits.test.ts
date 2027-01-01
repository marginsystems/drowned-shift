import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { HitPart } from '../../src/contract.ts'
import { B, BONES } from '../../src/zombies/bones.ts'
import { sweep } from '../../src/zombies/hits.ts'
import type { Drowned } from '../../src/zombies/sim/drowned.ts'
import { stage, files } from './stage.ts'

const at = (z: { wp: Float32Array }, a: number, b: number, k = 0.5) =>
  new THREE.Vector3(
    z.wp[a * 3] * (1 - k) + z.wp[b * 3] * k,
    z.wp[a * 3 + 1] * (1 - k) + z.wp[b * 3 + 1] * k,
    z.wp[a * 3 + 2] * (1 - k) + z.wp[b * 3 + 2] * k,
  )

describe.each([
  ['the bodies', false],
  ['the plain body', true],
])('hits on %s', (_n, plain) => {
  it('report the part that was struck, in every moment of the walk, from all sides', () => {
    const s = stage({ plain, boards: 0, seed: 4 })
    s.spawn('w1')
    const z = s.sim.list[0]
    for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
    expect(z.state).toBe('chase')
    s.player.position.set(3, 0, 3.5)
    const want: [HitPart, number, number, number][] = [
      ['head', B.head, B.head, 0],
      ['torso', B.spine2, B.spine3, 0.5],
      ['leg', B.calfL, B.footL, 0.4],
      ['leg', B.thighR, B.calfR, 0.6],
      ['arm', B.foreL, B.handL, 0.8],
      ['arm', B.foreR, B.handR, 0.8],
    ]
    const miss: Record<string, number> = {}
    let n = 0
    for (let k = 0; k < 40; k++) {
      s.run(0.08)
      if (z.state !== 'chase') continue
      for (const [part, a, b, m] of want)
        for (let i = 0; i < 8; i++) {
          const p = at(z, a, b, m)
          if (part === 'head') p.y += 0.06
          const o = p.clone().add(new THREE.Vector3(Math.sin(i * 0.785) * 4, 0.3, Math.cos(i * 0.785) * 4)),
            d = p.clone().sub(o).normalize(),
            h = s.sim.ray(o, d, 20)[0]
          n++

          expect(h?.id).toBe(z.id)
          expect(h.distance).toBeLessThan(o.distanceTo(p) + (part === 'arm' ? 0.8 : 0.01))
          expect(h.normal.length()).toBeCloseTo(1, 3)
          if (h.part !== part) miss[part] = (miss[part] ?? 0) + 1
        }
    }
    expect(n).toBeGreaterThan(1000)
    expect(miss.head ?? 0).toBeLessThan((n / 6) * 0.08)
    expect(miss.torso ?? 0).toBeLessThan((n / 6) * 0.3)
    expect(miss.leg ?? 0).toBeLessThan((n / 3) * 0.1)
    expect(miss.arm ?? 0).toBeLessThan((n / 3) * 0.35)
  })
  it('miss when they pass beside or above, and stop at max', () => {
    const s = stage({ plain, boards: 0 })
    s.spawn('w1')
    const z = s.sim.list[0]
    for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
    expect(z.state).toBe('chase')
    const h = z.position,
      side = new THREE.Vector3(h.x + 1.4, 1, h.z + 4),
      dir = new THREE.Vector3(0, 0, -1)
    expect(s.sim.ray(side, dir, 10)).toHaveLength(0)
    expect(s.sim.ray(new THREE.Vector3(h.x, 2.6, h.z + 4), dir, 10)).toHaveLength(0)
    expect(s.sim.ray(new THREE.Vector3(h.x, 1, h.z + 4), dir, 2)).toHaveLength(0)
    expect(s.sim.ray(new THREE.Vector3(h.x, 1, h.z + 4), dir, 10)).toHaveLength(1)
  })
  it('a knife finds what is in front, a blast stops at a wall, and all fall together', () => {
    const s = stage({ plain, boards: 0 })
    for (const w of ['w1', 'w2', 'w4', 'w3']) s.spawn(w, 'run')
    s.run(14)
    const z = s.sim.list.filter(a => a.alive)[0],
      p = z.position.clone().add(new THREE.Vector3(0, 1.6, 1.2))
    void p
    const eye = z.position.clone().add(new THREE.Vector3(0, 1.6, 1.1)),
      look = new THREE.Vector3(0, -0.15, -1).normalize()
    expect(s.sim.near(eye, look, 1.9, 0.6).map(h => h.id)).toContain(z.id)
    expect(s.sim.near(eye, look.clone().negate(), 1.9, 0.6).map(h => h.id)).not.toContain(z.id)
    s.sim.blast(new THREE.Vector3(z.position.x, 0.4, z.position.z + 0.8), 3, 500, 'harpoon')
    expect(z.alive).toBe(false)
    const outside = s.spawn('w3')
    expect(outside).not.toBeNull()
    s.sim.killAll('pickup')
    expect(s.sim.alive).toBe(0)
    expect(s.log.filter(l => l.name === 'zombie:die').length).toBe(5)
  })
})

interface Gltf {
  nodes: { name: string; mesh: number }[]
  meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[]
  accessors: { bufferView: number; count: number; componentType: number }[]
  bufferViews: { byteOffset: number }[]
}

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
