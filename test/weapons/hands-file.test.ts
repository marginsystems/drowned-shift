import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

type Four = [number, number, number, number]
interface Grip {
  hold: { at: [number, number, number]; turn: Four }
  bones: Record<string, Four>
}
interface GltfNode {
  name: string
  children?: number[]
  rotation: Four
  skin: number
  extras: { grips: Record<'R' | 'L', Record<string, Grip>> }
}
interface Accessor {
  bufferView: number
  byteOffset?: number
  componentType: 5121 | 5122 | 5123 | 5125 | 5126
  count: number
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4'
}

interface Gltf {
  nodes: GltfNode[]
  meshes: {
    name: string
    primitives: { attributes: Record<'WEIGHTS_0' | 'JOINTS_0' | 'TEXCOORD_0', number> }[]
  }[]
  skins: { joints: number[] }[]
  accessors: Accessor[]
  bufferViews: { byteOffset?: number; byteStride?: number }[]
}
const file = readFileSync('public/weapons/arms.glb'),
  long = file.readUInt32LE(12),
  g = JSON.parse(file.toString('utf8', 20, 20 + long)) as Gltf,
  start = 28 + long
const read = (i: number) => {
  const a = g.accessors[i],
    v = g.bufferViews[a.bufferView],
    n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
    out: number[][] = []
  const [size, get] = (
    {
      5126: [4, 'readFloatLE'],
      5123: [2, 'readUInt16LE'],
      5121: [1, 'readUInt8'],
      5122: [2, 'readInt16LE'],
      5125: [4, 'readUInt32LE'],
    } as const
  )[a.componentType]
  for (let k = 0; k < a.count; k++)
    out.push(
      Array.from({ length: n }, (_, j) =>
        file[get](start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + k * (v.byteStride ?? n * size) + j * size),
      ),
    )
  return out
}
const node = (name: string) => g.nodes.find(n => n.name === name)!
const FINGERS = ['index', 'middle', 'ring', 'little', 'thumb'],
  BENT = FINGERS.flatMap(k => [1, 2, 3].map(i => k + i)),
  ROOT = ['hand', 'cup', 'wrist_half', 'forearm', 'twist_half', 'twist', 'hold']
const NAMES = [
  'pistol',
  'pistol_trigger',
  'rifle',
  'rifle_trigger',
  'stock',
  'stock_trigger',
  'foreend',
  'mag_hold',
  'mag_push',
  'bolt',
  'cartridge',
  'shell_push',
  'lever',
  'break_open',
  'knife',
  'support',
  'open',
]
const grips = node('arms').extras.grips
const Q = (q: Four) => new THREE.Quaternion(...q)

describe('the arms', () => {
  it('are small enough: both together at most 2.5 MB', () => expect(file.length).toBeLessThan(2.5e6))

  it.each(['R', 'L'])('have every bone of the README, under the right parent: %s', side => {
    const parent = (name: string) =>
      g.nodes.find(n => n.children?.includes(g.nodes.indexOf(node(`${name}_${side}`))))?.name
    for (const b of [...ROOT, ...BENT, ...BENT.map(b => b + '_half')]) expect(node(`${b}_${side}`), b).toBeDefined()
    for (const k of FINGERS)
      for (const i of [1, 2, 3])
        for (const half of ['', '_half'])
          expect(parent(k + i + half)).toBe(
            (i > 1 ? k + (i - 1) : k === 'ring' || k === 'little' ? 'cup' : 'hand') + '_' + side,
          )
    expect(parent('forearm')).toBe('hand_' + side)
    expect(parent('twist')).toBe('forearm_' + side)
    expect(parent('hold')).toBe('hand_' + side)
  })

  it.each(['R', 'L'] as const)('hang on their bones with weights that add up: %s', side => {
    const at = g.meshes.find(m => m.name === 'arm_' + side)!.primitives[0].attributes,
      w = read(at.WEIGHTS_0),
      j = read(at.JOINTS_0),
      bones = g.skins[node('arm_' + side).skin].joints.length,
      full =
        g.accessors[at.WEIGHTS_0].componentType === 5121
          ? 255
          : g.accessors[at.WEIGHTS_0].componentType === 5123
            ? 65535
            : 1
    for (let i = 0; i < w.length; i++) {
      expect(Math.abs(w[i].reduce((a, b) => a + b) / full - 1)).toBeLessThan(0.005)
      expect(Math.max(...j[i])).toBeLessThan(bones)
    }
  })

  it('have all grips, for both hands, and each turns every joint of every finger', () => {
    for (const s of ['R', 'L'] as const) {
      expect(Object.keys(grips[s]).sort()).toEqual([...NAMES].sort())
      for (const [name, grip] of Object.entries(grips[s])) {
        for (const b of [...BENT, ...BENT.map(b => b + '_half'), 'cup'])
          expect(Q(grip.bones[b]).length(), name + b).toBeCloseTo(1, 4)
        expect(Q(grip.hold.turn).length()).toBeCloseTo(1, 4)
      }
    }
  })

  it('carry half of each turn in the helper beside the joint', () => {
    for (const s of ['R', 'L'] as const)
      for (const [name, grip] of Object.entries(grips[s]))
        for (const b of BENT) {
          const half = Q(node(`${b}_${s}`).rotation).slerp(Q(grip.bones[b]), 0.5)
          expect(half.angleTo(Q(grip.bones[b + '_half'])), `${name} ${b}_${s}`).toBeLessThan(0.02)
        }
  })

  it('close by a negative turn around x, on both hands', () => {
    for (const s of ['R', 'L'] as const)
      for (const b of ['index2', 'middle2', 'ring2', 'little2']) {
        const turn = Q(node(`${b}_${s}`).rotation)
            .invert()
            .multiply(Q(grips[s].knife.bones[b])),
          x = 2 * Math.atan2(turn.x, turn.w)
        expect(THREE.MathUtils.radToDeg(x), b + s).toBeLessThan(-35)
      }
  })

  it('are each other in a mirror, grip by grip', () => {
    for (const name of NAMES) {
      const r = grips.R[name],
        l = grips.L[name]
      expect(l.hold.at[0]).toBeCloseTo(-r.hold.at[0], 5)
      expect(l.hold.at[1]).toBeCloseTo(r.hold.at[1], 5)
      for (const b of BENT) {
        const [x, y, z, w] = r.bones[b]
        expect(Q([x, -y, -z, w]).angleTo(Q(l.bones[b])), name + b).toBeLessThan(0.01)
      }
    }
  })

  it('do not look like one hand in a mirror: the left glove has its own back', () => {
    const uv = (s: string) => read(g.meshes.find(m => m.name === 'arm_' + s)!.primitives[0].attributes.TEXCOORD_0),
      r = uv('R'),
      l = uv('L')
    expect(r.filter((p, i) => Math.abs(p[0] - l[i][0]) > 1000).length).toBeGreaterThan(1000)
  })
})
