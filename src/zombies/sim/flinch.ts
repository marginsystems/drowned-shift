import type * as THREE from 'three'
import type { ZombieHit } from '../../contract.ts'
import { B } from '../bones.ts'
import { long } from '../turns.ts'
import type { Drowned } from './drowned.ts'

export function flinch(z: Drowned, h: ZombieHit, d: THREE.Vector3, power: number, bone: number, left: boolean): void {
  const a = z.yaw + Math.PI,
    s = Math.sin(a),
    c = Math.cos(a),
    dx = d.x * c - d.z * s,
    dy = d.y,
    dz = d.x * s + d.z * c,
    wx = h.point.x - z.position.x,
    wz = h.point.z - z.position.z,
    px = wx * c - wz * s,
    pz = wx * s + wz * c,
    py = h.point.y - z.position.y
  const kick = (b: number, g: number) => {
    const v = b * 3,
      jx = z.wp[v] - z.position.x,
      jz = z.wp[v + 2] - z.position.z,
      rx = px - (jx * c - jz * s),
      ry = py - (z.wp[v + 1] - z.position.y),
      rz = pz - (jx * s + jz * c),
      l = Math.max(0.12, long(rx, ry, rz)),
      k = (g * power) / l
    z.fling[v] += Math.max(-26, Math.min(26, (ry * dz - rz * dy) * k))
    z.fling[v + 1] += Math.max(-26, Math.min(26, (rz * dx - rx * dz) * k))
    z.fling[v + 2] += Math.max(-26, Math.min(26, (rx * dy - ry * dx) * k))
  }
  if (h.part === 'head') {
    kick(B.neck, 9)
    kick(B.head, 13)
    kick(B.spine3, 3)
  } else if (h.part === 'arm') {
    const shoulder = bone < B.armR ? B.armL : B.armR
    kick(B.spine3, 8)
    kick(B.spine2, 5)
    kick(shoulder, 9)
    if (bone !== shoulder) kick(shoulder + 1, 11)
  } else if (h.part === 'leg') {
    kick(left ? B.thighL : B.thighR, 6)
    z.dipping += 1.5 * power
    kick(B.spine2, 2)
  } else {
    kick(B.spine1, 4)
    kick(B.spine2, 5)
    kick(B.spine3, 6)
    z.fling[B.head * 3] += -dz * 7 * power
  }
}
