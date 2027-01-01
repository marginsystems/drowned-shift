import * as THREE from 'three'
import { V } from './vector.ts'

export const FINGER = /^(index|middle|ring|little|thumb)[23]/

export type Surface = (p: THREE.Vector3) => number

export function metal(node: THREE.Object3D, others: ReadonlySet<THREE.Object3D>, margin = 0): Surface {
  const C = 0.008,
    whole = new THREE.Box3(),
    all: number[] = [],
    boxes = new Map<number, THREE.Triangle[]>(),
    key = (x: number, y: number, z: number) =>
      (Math.floor(x / C) + 512) * 1048576 + (Math.floor(y / C) + 512) * 1024 + Math.floor(z / C) + 512,
    back = node.matrixWorld.clone().invert()
  const walk = (o: THREE.Object3D) => {
    if (o !== node && others.has(o)) return
    const m = o as THREE.Mesh
    if (m.isMesh) {
      const at = m.geometry.getAttribute('position'),
        index = m.geometry.index!,
        to = back.clone().multiply(m.matrixWorld),
        P = [V(), V(), V()]
      for (let i = 0; i < index.count; i += 3) {
        P.forEach((p, k) => p.fromBufferAttribute(at, index.getX(i + k)).applyMatrix4(to))
        const t = new THREE.Triangle(...(P.map(p => p.clone()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]))
        if (t.getArea() < 1e-12) continue
        for (const p of P) all.push(p.x, p.y, p.z)
        const b = new THREE.Box3().setFromPoints(P)
        whole.union(b)
        for (let x = Math.floor(b.min.x / C); x <= Math.floor(b.max.x / C); x++)
          for (let y = Math.floor(b.min.y / C); y <= Math.floor(b.max.y / C); y++)
            for (let z = Math.floor(b.min.z / C); z <= Math.floor(b.max.z / C); z++) {
              const k = key((x + 0.5) * C, (y + 0.5) * C, (z + 0.5) * C)
              let l = boxes.get(k)
              if (!l) boxes.set(k, (l = []))
              l.push(t)
            }
      }
    }
    for (const c of o.children) walk(c)
  }
  walk(node)
  whole.expandByScalar(margin)
  const on = V(),
    n = V(),
    far = new Map<number, { at: THREE.Vector3; d: number }>()

  const look = (p: THREE.Vector3, ring: number, last: number) => {
    let best = Infinity,
      out = Infinity,
      sure = 0
    for (; best > (ring - 1) * C && ring < last; ring++)
      for (let x = -ring; x <= ring; x++)
        for (let y = -ring; y <= ring; y++)
          for (let z = -ring, by = Math.max(Math.abs(x), Math.abs(y)) === ring ? 1 : ring * 2 || 1; z <= ring; z += by)
            for (const t of boxes.get(key(p.x + x * C, p.y + y * C, p.z + z * C)) ?? []) {
              t.closestPointToPoint(p, on)
              const d = on.distanceTo(p)
              if (d > best + 1e-6) continue

              t.getNormal(n)
              const side = n.dot(on.sub(p).negate()) / Math.max(d, 1e-9)
              if (d > best - 1e-6 && Math.abs(side) <= sure) continue
              best = Math.min(best, d)
              sure = Math.abs(side)
              out = Math.sign(side) * d
            }
    return out
  }

  const sees = new Map<number, boolean>(),
    within = (p: THREE.Vector3) => {
      const M = 0.002,
        k = (Math.floor(p.x / M) + 2048) * 16777216 + (Math.floor(p.y / M) + 2048) * 4096 + Math.floor(p.z / M) + 2048
      let is = sees.get(k)
      if (is !== undefined) return is
      let sum = 0
      for (let i = 0; i < all.length; i += 9) {
        const ax = all[i] - p.x,
          ay = all[i + 1] - p.y,
          az = all[i + 2] - p.z,
          bx = all[i + 3] - p.x,
          by = all[i + 4] - p.y,
          bz = all[i + 5] - p.z,
          cx = all[i + 6] - p.x,
          cy = all[i + 7] - p.y,
          cz = all[i + 8] - p.z,
          a = Math.sqrt(ax * ax + ay * ay + az * az),
          b = Math.sqrt(bx * bx + by * by + bz * bz),
          c = Math.sqrt(cx * cx + cy * cy + cz * cz)
        sum += Math.atan2(
          ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx),
          a * b * c +
            (ax * bx + ay * by + az * bz) * c +
            (bx * cx + by * cy + bz * cz) * a +
            (cx * ax + cy * ay + cz * az) * b,
        )
      }
      sees.set(k, (is = Math.abs(sum) / (2 * Math.PI) > 0.5))
      return is
    }

  return (p: THREE.Vector3) => {
    if (!whole.containsPoint(p)) return 1
    let d = look(p, 0, 4)

    if (d === Infinity) {
      const k = key(p.x, p.y, p.z)
      let one = far.get(k)
      if (!one) far.set(k, (one = { at: p.clone(), d: look(p, 4, 128) }))
      const least = Math.max(3 * C, Math.abs(one.d) - one.at.distanceTo(p))
      d = one.d < 0 ? -least : least
    }
    return d < -0.003 && !within(p) ? -d : d
  }
}

export function grains(node: THREE.Object3D, others: ReadonlySet<THREE.Object3D>): Float32Array {
  const G = 0.004,
    seen = new Set<string>(),
    at: number[] = [],
    back = node.matrixWorld.clone().invert(),
    T = [V(), V(), V()] as const,
    q = V()
  const walk = (o: THREE.Object3D) => {
    if (o !== node && others.has(o)) return
    const m = o as THREE.Mesh
    if (m.isMesh) {
      const a = m.geometry.getAttribute('position'),
        index = m.geometry.index!,
        to = back.clone().multiply(m.matrixWorld)
      for (let i = 0; i < index.count; i += 3) {
        T.forEach((t, k) => t.fromBufferAttribute(a, index.getX(i + k)).applyMatrix4(to))
        const n = Math.min(
          60,
          Math.max(1, Math.ceil(Math.max(T[0].distanceTo(T[1]), T[1].distanceTo(T[2]), T[2].distanceTo(T[0])) / G)),
        )
        for (let x = 0; x <= n; x++)
          for (let y = 0; y <= n - x; y++) {
            q.copy(T[0])
              .multiplyScalar(1 - (x + y) / n)
              .addScaledVector(T[1], x / n)
              .addScaledVector(T[2], y / n)
            const k = `${Math.round(q.x / G)},${Math.round(q.y / G)},${Math.round(q.z / G)}`
            if (!seen.has(k)) {
              seen.add(k)
              at.push(q.x, q.y, q.z)
            }
          }
      }
    }
    o.children.forEach(walk)
  }
  walk(node)
  return new Float32Array(at)
}
export interface Skin {
  mesh: THREE.SkinnedMesh
  i: number[]
  bone: number[]
  name: string[]
  own: THREE.Vector3[]
  at: Float32Array
  out: Float32Array
  near: Map<number, number[]>
}

export function skin(mesh: THREE.SkinnedMesh, each = 3, cup = false): Skin {
  const index = mesh.geometry.getAttribute('skinIndex'),
    weight = mesh.geometry.getAttribute('skinWeight'),
    normal = mesh.geometry.getAttribute('normal'),
    s: Skin = {
      mesh,
      i: [],
      bone: [],
      name: [],
      own: [],
      at: new Float32Array(0),
      out: new Float32Array(0),
      near: new Map(),
    }
  for (let i = 0; i < index.count; i += each) {
    let most = 0,
      bone = 0
    for (let k = 0; k < 4; k++)
      if (weight.getComponent(i, k) > most) {
        most = weight.getComponent(i, k)
        bone = index.getComponent(i, k)
      }
    const name = mesh.skeleton.bones[bone].name
    if (/^(hand|index|middle|ring|little|thumb)/.test(name) || (cup && name.startsWith('cup'))) {
      s.i.push(i)
      s.bone.push(bone)
      s.name.push(name)
      s.own.push(V().fromBufferAttribute(normal, i))
    }
  }
  s.at = new Float32Array(s.i.length * 3)
  s.out = new Float32Array(s.i.length * 3)
  return s
}

const W = 0.016,
  box16 = (x: number, y: number, z: number) =>
    ((Math.floor(x / W) & 1023) * 1024 + (Math.floor(y / W) & 1023)) * 1024 + (Math.floor(z / W) & 1023)

export function lay(s: Skin): void {
  const v = V(),
    turn = s.mesh.skeleton.bones.map((b, k) =>
      new THREE.Matrix4().multiplyMatrices(b.matrixWorld, s.mesh.skeleton.boneInverses[k]).multiply(s.mesh.bindMatrix),
    )
  s.near.clear()
  s.mesh.skeleton.update()
  s.i.forEach((i, k) => {
    s.mesh
      .getVertexPosition(i, v)
      .applyMatrix4(s.mesh.matrixWorld)
      .toArray(s.at, k * 3)
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          const b = box16(v.x + x * W, v.y + y * W, v.z + z * W),
            l = s.near.get(b)
          if (l) l.push(k * 3)
          else s.near.set(b, [k * 3])
        }
    v.copy(s.own[k])
      .transformDirection(turn[s.bone[k]])
      .toArray(s.out, k * 3)
  })
}

interface Depth {
  mm: number
  name: string
}
const inside: Depth = { mm: 0, name: '' }
export function sunk(s: Skin, p: THREE.Vector3): Depth {
  let near = 1,
    at = 0
  inside.mm = 0
  const l = s.near.get(box16(p.x, p.y, p.z))
  if (!l) return inside
  for (const k of l) {
    const x = s.at[k] - p.x,
      y = s.at[k + 1] - p.y,
      z = s.at[k + 2] - p.z,
      d = x * x + y * y + z * z
    if (d < near) {
      near = d
      at = k
    }
  }
  const into =
    (s.at[at] - p.x) * s.out[at] + (s.at[at + 1] - p.y) * s.out[at + 1] + (s.at[at + 2] - p.z) * s.out[at + 2]
  inside.mm = into > Math.sqrt(near) / 2 ? into * 1000 : 0
  inside.name = s.name[at / 3]!
  return inside
}
