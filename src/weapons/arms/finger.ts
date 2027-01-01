import * as THREE from 'three'
import { JOINTS, slerp, type Pose } from './joints.ts'
import type { Skin } from './skin.ts'

const v = new THREE.Vector3(),
  w = new THREE.Vector3(),
  p = new THREE.Quaternion(),
  q = new THREE.Quaternion()

export interface Finger {
  readonly row: Float32Array
  readonly rests: readonly THREE.Vector3[]
  bend(f: number, cup: Float32Array): void
  carry(i: number, out: THREE.Vector3): THREE.Vector3
  padNow(): THREE.Vector3
  pad(from: Pose, to: Pose): THREE.Vector3
  reach(pose: Pose, goal: THREE.Vector3, like: Float32Array): Float32Array
  thumb(now: Float32Array, goal: THREE.Vector3, share: number): void
}

export function createFinger(rests: readonly THREE.Vector3[], flat: Float32Array, skin: Skin): Finger {
  const spot = [0, 1, 2].map(() => new THREE.Vector3()),
    axes = [0, 1, 2].map(() => new THREE.Quaternion()),
    row = new Float32Array(12)

  function bend(f: number, cup: Float32Array) {
    const o = 1 + f * 3
    spot[0].copy(rests[o])
    axes[0].fromArray(row, 0)
    if (f === 2 || f === 3) {
      p.fromArray(cup, 0)
      spot[0].applyQuaternion(p).add(rests[0])
      axes[0].premultiply(p)
    }
    for (let i = 1; i < 3; i++) {
      spot[i]
        .copy(rests[o + i])
        .applyQuaternion(axes[i - 1])
        .add(spot[i - 1])
      axes[i].copy(axes[i - 1]).multiply(q.fromArray(row, i * 4))
    }
  }
  const carry = (i: number, out: THREE.Vector3) => out.applyQuaternion(axes[i]).add(spot[i]),
    padNow = () => carry(2, v.copy(skin.pad.at))

  return {
    row,
    rests,
    bend,
    carry,
    padNow,

    pad(from, to) {
      row.set(from.q.subarray(4, 16))
      bend(0, from.q)
      return padNow()
        .applyQuaternion(from.turn)
        .add(from.at)
        .sub(to.at)
        .applyQuaternion(to.turn.clone().invert())
        .clone()
    },

    reach(pose, goal, like) {
      const root = rests[1],
        far = goal.distanceTo(root),
        to = pose.q.slice()
      const tip = (a: number) => {
        row.set(like.subarray(4, 16))
        for (let i = 1; i < 3; i++) slerp(row, i * 4, flat, (1 + i) * 4, like, (1 + i) * 4, a)
        bend(0, pose.q)
        return padNow()
      }
      let a = 0,
        b = 1.6
      for (let i = 0; i < 20; i++) {
        const m = (a + b) / 2
        if (tip(m).distanceTo(root) > far) a = m
        else b = m
      }
      const way = tip((a + b) / 2)
        .sub(root)
        .normalize()
      w.copy(goal).sub(root).normalize()
      q.setFromUnitVectors(way, w).multiply(p.fromArray(like, 4)).normalize().toArray(row, 0)
      to.set(row, 4)
      return to
    },

    thumb(now, goal, share) {
      const root = JOINTS.length - 3,
        offset = 4 * root,
        distance = goal.distanceTo(rests[root])
      for (let i = 0; i < 4; i++) row[i] = now[offset + i]
      let a = 0,
        b = 1.6
      for (let j = 0; j < 11; j++) {
        const t = (a + b) / 2
        for (let i = 4; i <= 8; i += 4) slerp(row, i, flat, offset + i, now, offset + i, t)
        bend(4, now)
        carry(2, v.copy(skin.thumbPad)).sub(rests[root])
        if (v.length() > distance) a = t
        else b = t
      }
      q.setFromUnitVectors(v.normalize(), w.copy(goal).sub(rests[root]).normalize())
        .multiply(p.fromArray(now, offset))
        .normalize()
        .toArray(row)
      for (let i = 0; i < 12; i += 4) slerp(now, offset + i, now, offset + i, row, i, share)
    },
  }
}
