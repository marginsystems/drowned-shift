// Things with weight: shell cases, bits of plank, bits of the drowned. They fall, bounce off the level and lie still.
import * as THREE from 'three'
import type { World } from '../contract.ts'

export type Bit = 'brass' | 'shell' | 'plank' | 'gib' | 'bone'
const GRAVITY = 9.8, REST = 0.35 // m/s²; m/s below which it stays where it lies

interface Kind { mesh: THREE.InstancedMesh; next: number; from: number; room: number; bounce: number; radius: number }
export interface Debris {
  group: THREE.Group
  /** scale: 1 is as modelled. seconds: how long it lies there before it sinks away. */
  add(kind: Bit, x: number, y: number, z: number, vx: number, vy: number, vz: number, spin: number, scale: number, seconds: number, dice: () => number): void
  step(dt: number, world: World, onLand?: (kind: Bit, at: THREE.Vector3, speed: number) => void): void
  frame(alpha: number): void
  clear(): void
  readonly awake: number
}

/** A stone out of a sphere: every corner pushed in or out, the same way for corners that share a place. */
function lump(seed: number, flat: number) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 5.1 + seed) * Math.cos(y * 4.3 - seed) + Math.sin(z * 6.7 + seed * 2)
    const k = 1 + n * 0.22
    p.setXYZ(i, x * k, y * k * flat, z * k * 0.8)
  }
  g.computeVertexNormals()
  return g
}

export function createDebris(room: Record<Bit, number>): Debris {
  const total = Object.values(room).reduce((a, b) => a + b, 0)
  const at = new Float32Array(total * 3), was = new Float32Array(total * 3), speed = new Float32Array(total * 3)
  const turn = Array.from({ length: total }, () => new THREE.Quaternion()), axis = new Float32Array(total * 3), whirl = new Float32Array(total)
  const size = new Float32Array(total), left = new Float32Array(total), moving = new Uint8Array(total), dirty = new Uint8Array(total)
  const group = new THREE.Group(), kinds = {} as Record<Bit, Kind>
  group.name = 'fx:debris'
  const make = (name: Bit, geometry: THREE.BufferGeometry, material: THREE.Material, from: number, radius: number, bounce: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, room[name])
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'fx:' + name
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceMatrix.array.fill(0)
    group.add(mesh)
    kinds[name] = { mesh, next: 0, from, room: room[name], bounce, radius }
  }
  let o = 0
  const tube = (r: number, h: number) => new THREE.CylinderGeometry(r, r * 0.97, h, 8, 1)
  make('brass', tube(0.0055, 0.024), new THREE.MeshStandardMaterial({ color: 0xc79a4b, metalness: 1, roughness: 0.32 }), o, 0.006, 0.42); o += room.brass
  make('shell', tube(0.0105, 0.062), new THREE.MeshStandardMaterial({ color: 0x8d2a1d, metalness: 0, roughness: 0.55 }), o, 0.011, 0.3); o += room.shell
  make('plank', new THREE.BoxGeometry(0.035, 0.014, 0.16), new THREE.MeshStandardMaterial({ color: 0x6d5a43, metalness: 0, roughness: 0.95 }), o, 0.012, 0.25); o += room.plank
  make('gib', lump(1.7, 0.7), new THREE.MeshStandardMaterial({ color: 0x3a120f, metalness: 0, roughness: 0.5 }), o, 0.6, 0.12); o += room.gib
  make('bone', new THREE.CapsuleGeometry(0.28, 1.6, 2, 6), new THREE.MeshStandardMaterial({ color: 0x9a8f78, metalness: 0, roughness: 0.6 }), o, 0.3, 0.2)
  const names = Object.keys(kinds) as Bit[]
  const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4()
  let awake = 0

  return {
    group,
    get awake() { return awake },
    add(name, x, y, z, vx, vy, vz, spin, scale, seconds, dice) {
      const k = kinds[name], i = k.from + k.next, j = i * 3
      k.next = (k.next + 1) % k.room
      at[j] = was[j] = x; at[j + 1] = was[j + 1] = y; at[j + 2] = was[j + 2] = z
      speed[j] = vx; speed[j + 1] = vy; speed[j + 2] = vz
      p.set(dice() - 0.5, dice() - 0.5, dice() - 0.5).normalize()
      axis[j] = p.x; axis[j + 1] = p.y; axis[j + 2] = p.z
      whirl[i] = spin; size[i] = scale; left[i] = seconds; moving[i] = 1; dirty[i] = 1
      turn[i]!.set(dice() - 0.5, dice() - 0.5, dice() - 0.5, dice() - 0.5).normalize()
    },
    step(dt, world, onLand) {
      awake = 0
      for (const name of names) {
        const k = kinds[name]
        for (let i = k.from; i < k.from + k.room; i++) {
          if (left[i]! <= 0) continue
          const j = i * 3
          left[i]! -= dt
          if (left[i]! < 1) dirty[i] = 1 // it is sinking
          was[j] = at[j]!; was[j + 1] = at[j + 1]!; was[j + 2] = at[j + 2]!
          if (!moving[i]) continue
          awake++; dirty[i] = 1
          speed[j + 1]! -= GRAVITY * dt
          d.set(speed[j]!, speed[j + 1]!, speed[j + 2]!)
          const fast = d.length(), r = k.radius * size[i]!, hit = fast > 1e-4 ? world.ray(p.set(at[j]!, at[j + 1]!, at[j + 2]!), d.multiplyScalar(1 / fast), fast * dt + r) : null
          if (hit) {
            const n = hit.normal, into = (speed[j]! * n.x + speed[j + 1]! * n.y + speed[j + 2]! * n.z)
            at[j] = hit.point.x + n.x * r; at[j + 1] = hit.point.y + n.y * r; at[j + 2] = hit.point.z + n.z * r
            for (let c = 0; c < 3; c++) { const nc = n.getComponent(c), along = speed[j + c]! - into * nc; speed[j + c] = along * 0.62 - into * nc * k.bounce }
            whirl[i]! *= 0.55
            onLand?.(name, hit.point, -into)
            if (n.y > 0.6 && Math.hypot(speed[j]!, speed[j + 1]!, speed[j + 2]!) < REST) moving[i] = 0
          } else { at[j]! += speed[j]! * dt; at[j + 1]! += speed[j + 1]! * dt; at[j + 2]! += speed[j + 2]! * dt }
          if (at[j + 1]! < -30) left[i] = 0
          turn[i]!.premultiply(q.setFromAxisAngle(p.set(axis[j]!, axis[j + 1]!, axis[j + 2]!), whirl[i]! * dt))
        }
      }
    },
    frame(alpha) {
      for (const name of names) {
        const k = kinds[name]
        let any = false
        for (let i = k.from; i < k.from + k.room; i++) {
          if (!dirty[i]) continue
          const j = i * 3, out = left[i]! <= 0, sink = Math.min(left[i]!, 1), scale = out ? 0 : size[i]! * sink
          p.set(was[j]! + (at[j]! - was[j]!) * alpha, was[j + 1]! + (at[j + 1]! - was[j + 1]!) * alpha, was[j + 2]! + (at[j + 2]! - was[j + 2]!) * alpha)
          k.mesh.setMatrixAt(i - k.from, m.compose(p, turn[i]!, s.setScalar(scale)))
          any = true
          const settled = !moving[i] && was[j] === at[j] && was[j + 1] === at[j + 1] && was[j + 2] === at[j + 2]
          if (out || (settled && left[i]! > 1)) dirty[i] = 0
        }
        if (any) k.mesh.instanceMatrix.needsUpdate = true
      }
    },
    clear() { left.fill(0); moving.fill(0); dirty.fill(1); awake = 0; for (const name of names) kinds[name].next = 0 },
  }
}
