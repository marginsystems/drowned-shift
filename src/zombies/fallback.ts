// What the drowned are made of when no file can be read: a skeleton, a few clips from sines and a body from capsules.
// Plain, but it rises, climbs, hunts and dies. The tests run on it too.
import * as THREE from 'three'
import { B, BODY, BONES, type Cast, type ClipFile, type RigFile } from './motion.ts'
import { shapes } from './hits.ts'

const JOINTS = [
  [0, 0.969, 0.007],
  [0, 1.058, -0.026],
  [0, 1.129, -0.017],
  [0, 1.19, -0.035],
  [0, 1.537, 0.013],
  [0, 1.63, 0.042],
  [0, 1.68, 0.053],
  [0.024, 1.46, 0.029],
  [0.187, 1.432, 0.015],
  [0.357, 1.242, 0.022],
  [0.485, 1.122, 0.202],
  [-0.024, 1.46, 0.029],
  [-0.187, 1.432, 0.015],
  [-0.357, 1.242, 0.022],
  [-0.485, 1.122, 0.202],
  [0.116, 0.951, -0.004],
  [0.156, 0.528, 0.03],
  [0.19, 0.072, 0.007],
  [0.192, 0.009, 0.139],
  [-0.116, 0.951, -0.004],
  [-0.156, 0.528, 0.03],
  [-0.19, 0.072, 0.007],
  [-0.192, 0.009, 0.139],
  [0.514, 1.083, 0.303],
  [0.518, 1.067, 0.326],
  [0.531, 1.07, 0.285],
  [0.539, 1.043, 0.308],
  [0.539, 1.062, 0.267],
  [0.549, 1.036, 0.283],
  [0.54, 1.051, 0.247],
  [0.547, 1.032, 0.256],
  [0.486, 1.115, 0.249],
  [0.464, 1.107, 0.272],
  [-0.514, 1.083, 0.303],
  [-0.518, 1.067, 0.326],
  [-0.531, 1.07, 0.285],
  [-0.539, 1.043, 0.308],
  [-0.539, 1.062, 0.267],
  [-0.549, 1.036, 0.283],
  [-0.54, 1.051, 0.247],
  [-0.547, 1.032, 0.256],
  [-0.486, 1.115, 0.249],
  [-0.464, 1.107, 0.272],
]
const PARENT = [
  -1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 9, 3, 11, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21, 10, 23, 10, 25, 10, 27, 10, 29, 10, 31,
  14, 33, 14, 35, 14, 37, 14, 39, 14, 41,
]
export const plainRig: RigFile = {
  bones: [],
  parent: PARENT,
  lods: 1,
  bodies: [
    {
      name: 'plain',
      joints: JOINTS,
      top: [0.0, 1.789, 0.045],
      toe: [
        [0.188, 0.014, 0.212],
        [-0.188, 0.014, 0.212],
      ],
      girth: 1,
    },
  ],
}

const swipe = [{ clip: 'swipe', hit: 0.3, end: 1.15 }]
export const plainCast: Cast = {
  idle: ['idle'],
  walk: ['walk_drag'],
  run: ['run_plain'],
  sprint: ['sprint'],
  crawl: ['crawl'],
  stare: ['idle'],
  blow: { walk: swipe, run: swipe, crawl: [] },
  flinch: { head: ['hit_chest'], body: ['hit_chest'], knock: ['hit_chest'] },
  death: { forward: ['die_a'], backward: ['die_b'], left: ['die_b'], right: ['die_b'], head: ['die_b'] },
  up: ['idle'],
  climb: { up: 'climb' },
}
type Key = (u: number, set: (bone: number, x: number, y: number, z: number) => void) => { y?: number; sole?: number }
const PER = 3 + BODY * 4 + 2,
  TAU = Math.PI * 2
const legs = (u: number, a: number, set: (b: number, x: number, y: number, z: number) => void) => {
  const s = Math.sin(u * TAU) * a
  set(B.thighL, -s, 0, 0)
  set(B.thighR, s, 0, 0)
  set(B.calfL, Math.max(0, Math.cos(u * TAU)) * a * 1.3, 0, 0)
  set(B.calfR, Math.max(0, -Math.cos(u * TAU)) * a * 1.3, 0, 0)
  return { y: -0.02 * a, sole: Math.cos(u * TAU) < 0 ? 1 : 2 }
}
const arms = (set: (b: number, x: number, y: number, z: number) => void, x: number, wide = 0.7) => {
  set(B.armL, -x, 0, -wide)
  set(B.armR, -x, 0, wide)
}
const LIST: [string, number, number, Key][] = [
  [
    'idle',
    2.4,
    0,
    (u, s) => {
      s(B.spine2, 0.12 + 0.03 * Math.sin(u * TAU), 0, 0)
      arms(s, 0.05)
      return { sole: 3 }
    },
  ],
  [
    'walk_drag',
    1.5,
    0.8,
    (u, s) => {
      s(B.spine2, 0.25, 0, 0.08 * Math.sin(u * TAU))
      arms(s, 0.7)
      return legs(u, 0.4, s)
    },
  ],
  [
    'run_plain',
    0.7,
    1.9,
    (u, s) => {
      s(B.spine2, 0.4, 0, 0)
      arms(s, 0.9)
      return legs(u, 0.8, s)
    },
  ],
  [
    'sprint',
    0.6,
    2.7,
    (u, s) => {
      s(B.spine2, 0.35, 0, 0)
      arms(s, 0.5)
      return legs(u, 1, s)
    },
  ],
  [
    'crawl',
    1.6,
    0.9,
    (u, s) => {
      s(B.pelvis, 1.45, 0, 0)
      s(B.neck, -0.7, 0, 0)
      s(B.armL, -2.4 - 0.5 * Math.sin(u * TAU), 0, -0.6)
      s(B.armR, -2.4 + 0.5 * Math.sin(u * TAU), 0, 0.6)
      return { y: -0.86 }
    },
  ],
  [
    'climb',
    1.6,
    0,
    (u, s) => {
      const k = Math.sin(Math.PI * u)
      s(B.spine1, k, 0, 0)
      s(B.thighL, -1.9 * k, 0, 0)
      s(B.thighR, -1.9 * k, 0, 0)
      s(B.calfL, 2.2 * k, 0, 0)
      s(B.calfR, 2.2 * k, 0, 0)
      return { y: -0.42 * k }
    },
  ],
  [
    'swipe',
    1.2,
    0,
    (u, s) => {
      const k = u < 0.25 ? u * 4 : Math.max(0, 1 - (u - 0.25) * 4)
      s(B.armR, -2.2 * k, 0, 0.8)
      s(B.armL, -0.4, 0, -0.7)
      s(B.spine3, 0.3 - 0.4 * k, -0.5 * k, 0)
      return { sole: 3 }
    },
  ],
  [
    'hit_chest',
    0.6,
    0,
    (u, s) => {
      s(B.spine2, -0.5 * Math.sin(Math.PI * u), 0, 0)
      arms(s, 0.3)
      return { sole: 3 }
    },
  ],
  [
    'die_a',
    1.6,
    0,
    (u, s) => {
      const k = Math.min(1, u * 1.6),
        e = k * k
      s(B.pelvis, 1.5 * e, 0, 0)
      arms(s, 1.2 * e)
      return { y: -0.86 * e }
    },
  ],
  [
    'die_b',
    1.6,
    0,
    (u, s) => {
      const k = Math.min(1, u * 1.6),
        e = k * k
      s(B.pelvis, -1.5 * e, 0, 0)
      arms(s, 0.4 * e, 0.4)
      return { y: -0.86 * e }
    },
  ],
]
export function plainClips(): { table: ClipFile; bin: ArrayBuffer } {
  const clips: ClipFile['clips'] = [],
    out: number[] = [],
    q = new THREE.Quaternion(),
    e = new THREE.Euler()
  for (const [name, seconds, travel, key] of LIST) {
    const frames = Math.round(seconds * 30) + 1
    clips.push({ name, at: out.length, frames, loop: travel > 0 || name === 'idle', travel })
    for (let f = 0; f < frames; f++) {
      const u = f / (frames - 1),
        turns = new Float32Array(BODY * 4).fill(0).map((_, i) => (i % 4 === 3 ? 1 : 0)),
        r = key(u, (b, x, y, z) => {
          q.setFromEuler(e.set(x, y, z))
          turns.set([q.x, q.y, q.z, q.w], b * 4)
        })
      out.push(
        0,
        Math.round((JOINTS[0][1] + (r.y ?? 0)) * 8192),
        0,
        ...Array.from(turns, v => Math.round(v * 32767)),
        Math.round(travel * u * 4096),
        r.sole ?? 0,
      )
    }
  }
  return { table: { fps: 30, bones: BODY, per: PER, clips }, bin: Int16Array.from(out).buffer }
}
export function plainBody() {
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    at: number[] = [],
    by: number[] = [],
    index: number[] = [],
    top = plainRig.bodies[0].top,
    v = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    q = new THREE.Quaternion()
  for (const [b, to, r, share = 1] of shapes) {
    const a = new THREE.Vector3(...JOINTS[b]),
      c =
        to >= 0
          ? new THREE.Vector3(...JOINTS[to])
          : to === -1
            ? new THREE.Vector3(...top)
            : new THREE.Vector3(...JOINTS[b + 1]).multiplyScalar(1.45).addScaledVector(a, -0.45)
    if (to >= 0) c.sub(a).multiplyScalar(share).add(a)
    const g = new THREE.CapsuleGeometry(r, a.distanceTo(c), 3, 8),
      n0 = pos.length / 3
    q.setFromUnitVectors(up, v.subVectors(c, a).normalize())
    g.applyQuaternion(q).translate((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2)
    pos.push(...g.attributes.position.array)
    nor.push(...g.attributes.normal.array)
    uv.push(...g.attributes.uv.array)
    for (let i = 0; i < g.attributes.position.count; i++) {
      at.push(b, 0, 0, 0)
      by.push(1, 0, 0, 0)
    }
    for (const i of g.index!.array) index.push(i + n0)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('skinIndex', new THREE.Float32BufferAttribute(at, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(by, 4))
  g.setIndex(index)
  void BONES
  return [[{ geometry: g, material: new THREE.MeshStandardMaterial({ color: 0x5a6660, roughness: 0.45 }) }]]
}
