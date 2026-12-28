// A detached arm is another instance of the same skin. Keep the pose and outfit at impact, including the
// curl of each finger. Only the bones on the far side of the cut travel with it. The other bones shrink to
// the inside of that end, so the same triangles close over the wound on the body and on what came off.
import { Quaternion, Vector3 } from 'three'
import { STEP, type World } from '../contract.ts'
import { B, BONES } from './motion.ts'
import { P } from './points.ts'
import type { Drowned } from './sim.ts'
import { SEVER } from './tuning.ts'
import type { Shown } from './view.ts'
import { Wounds } from './wounds.ts'

const down = new Vector3(0, -1, 0), delta = new Vector3(), axis = new Vector3(), turn = new Quaternion(), q = new Quaternion()

/** A joint follows its momentum. Sweep its path against the world and remember the surface under it
 *  for the length constraints. Only an incoming hit bounces. */
class Joint {
  at = new Vector3(); old = new Vector3(); from = new Vector3(); along = new Vector3()
  radius = 0; length = 0; floor = -Infinity
  move(world: World, dt: number) {
    const p = this.at, r = this.radius
    delta.subVectors(p, this.old).multiplyScalar(0.994); delta.y -= 9.81 * dt * dt
    this.old.copy(p)
    const distance = delta.length()
    if (distance > 1e-5) {
      const wall = world.ray(p, axis.copy(delta).divideScalar(distance), distance + r)
      if (wall && wall.normal.y < 0.55) {
        const incoming = delta.dot(wall.normal)
        if (incoming < 0) {
          p.addScaledVector(delta, Math.max(0, Math.min(1, (wall.distance - r) / distance)))
          delta.addScaledVector(wall.normal, -1.23 * incoming).multiplyScalar(0.68)
          this.old.copy(p).sub(delta); delta.set(0, 0, 0)
        }
      }
    }
    p.add(delta)
    const floor = world.ray(axis.set(p.x, this.old.y + r, p.z), down, 2 * r + Math.max(0, this.old.y - p.y) + 0.05)
    this.floor = floor ? floor.point.y + r : -Infinity
    if (p.y <= this.floor) {
      p.y = this.floor
      this.old.set(p.x - delta.x * 0.68, p.y + Math.min(0, delta.y + 0.01) * 0.22, p.z - delta.z * 0.68)
    }
  }
}

function link(a: Joint, b: Joint, min: number, max: number) {
  delta.subVectors(b.at, a.at)
  const length = delta.length()
  if (length < 1e-6 || (length >= min && length <= max)) return
  delta.multiplyScalar(0.5 * (length - (length < min ? min : max)) / length)
  a.at.add(delta); b.at.sub(delta)
}

export class Arm implements Shown {
  body = -1; size = 1; outfit = 0; seed = 0; wet = 0; moon = 0; fade = 0
  wq = new Float32Array(BONES * 4); pq = new Float32Array(BONES * 4)
  wp = new Float32Array(BONES * 3); pp = new Float32Array(BONES * 3)
  gone = new Float32Array(BONES); wounds = new Wounds()
  private bind = new Float32Array(BONES * 3); private pose = new Float32Array(BONES * 4)
  private joints = [new Joint(), new Joint(), new Joint(), new Joint()]
  private start = 0; private stop = 0; private upper = 0; private index = 0; private life = 0; private still = 0

  /** From the shoulder or elbow. If the forearm is already gone, only the upper arm can fall. */
  take(z: Drowned, bone: number, dir: Vector3, push: number) {
    const left = bone < B.armR, upper = this.upper = left ? B.armL : B.armR, index = this.index = left ? B.indexL : B.indexR
    this.start = bone - upper; this.stop = z.gone[upper + 1] ? 1 : 3
    this.body = z.body; this.size = z.size; this.outfit = z.outfit; this.seed = z.seed; this.wet = z.wet; this.moon = z.moon
    this.fade = this.life = this.still = 0; this.wounds.copyFrom(z.wounds)
    this.wp.set(z.wp); this.wq.set(z.wq); this.bind.set(z.wp); this.pose.set(z.wq)
    this.gone.fill(1); this.gone.fill(0, bone, upper + this.stop)
    if (this.stop === 3) this.gone.fill(0, index, index + 10)
    const a = z.yaw + Math.PI, away = (left ? 1 : -1) * (0.55 + z.seed * 0.7)
    for (let i = this.start; i <= this.stop; i++) {
      const j = this.joints[i], b = (i === 3 ? index + 3 : upper + i) * 3
      j.at.fromArray(z.wp, b); j.from.copy(j.at); j.radius = (i < 2 ? 0.059 : i === 2 ? 0.041 : 0.032) * z.size
      // The impact twists it: the severed end moves faster than the hand. Limit the speed inherited
      // from the clip, e.g. when it was reaching for a board just as the shot came.
      delta.fromArray(z.pp, b).sub(j.at).clampLength(0, 2.5 * STEP)
      j.old.copy(j.at).add(delta).addScaledVector(dir, -STEP * (0.65 + Math.min(8, push) * 0.31) * (1.2 - 0.23 * (i - this.start)))
      j.old.x -= STEP * away * Math.cos(a); j.old.z += STEP * away * Math.sin(a)
      j.old.y -= STEP * (0.8 - 0.42 * (i - this.start))
      if (i > this.start) {
        const before = this.joints[i - 1]
        before.along.subVectors(j.at, before.at); before.length = before.along.length(); before.along.normalize()
      }
    }
    this.place(); this.pq.set(this.wq); this.pp.set(this.wp)
  }

  step(world: World, dt: number) {
    if (this.body < 0) return
    this.life += dt
    if (this.life >= SEVER.seconds) { this.body = -1; return }
    this.fade = Math.max(0, 1 - (SEVER.seconds - this.life) / SEVER.fade)
    this.wounds.step(this.wq, dt)
    if (this.still > 0.2) return
    this.pq.set(this.wq); this.pp.set(this.wp)
    const joints = this.joints
    for (let i = this.start; i <= this.stop; i++) joints[i].move(world, dt)
    for (let n = 0; n < 5; n++) {
      for (let i = this.start; i < this.stop; i++) {
        const j = joints[i], next = joints[i + 1]
        link(j, next, j.length, j.length)
        if (i + 2 <= this.stop) { // The elbow can fold much further than the wrist.
          const span = j.length + next.length
          link(j, joints[i + 2], span * (i === 0 ? 0.33 : 0.71), span)
        }
      }
      for (let i = this.start; i <= this.stop; i++) { const j = joints[i]; j.at.y = Math.max(j.at.y, j.floor) }
    }
    let slow = true
    for (let i = this.start; i <= this.stop; i++) {
      const j = joints[i]
      if (j.at.distanceToSquared(j.old) > 0.000001) slow = false
    }
    this.still = slow ? this.still + dt : 0
    this.place()
    if (this.still > 0.2) { this.pq.set(this.wq); this.pp.set(this.wp) }
  }

  private place() {
    for (let i = this.start; i < this.stop; i++) {
      const j = this.joints[i], end = this.joints[i + 1], b = this.upper + i
      axis.subVectors(end.at, j.at).normalize()
      turn.setFromUnitVectors(j.along, axis)
      q.fromArray(this.pose, b * 4).premultiply(turn).toArray(this.wq, b * 4)
      j.at.toArray(this.wp, b * 3)
      // All missing parents join at the pelvis. Put it just inside the cut, so the ragged rim faces out.
      if (i === this.start) delta.copy(j.at).addScaledVector(axis, 0.024 * this.size).toArray(this.wp, 0)
      if (i === 2) for (let f = this.index; f < this.index + 10; f++) {
        delta.fromArray(this.bind, f * 3).sub(j.from).applyQuaternion(turn).add(j.at).toArray(this.wp, f * 3)
        q.fromArray(this.pose, f * 4).premultiply(turn).toArray(this.wq, f * 4)
      }
    }
    // The elbow at the opposite end of an upper arm that came off on its own.
    if (this.stop === 1) this.joints[1].at.toArray(this.wp, (this.upper + 1) * 3)
  }
}

export class LooseArms {
  slots = Array.from({ length: SEVER.keep }, () => new Arm())
  private next = 0
  clear() { this.next = 0; for (const arm of this.slots) arm.body = -1 }
  step(world: World, dt: number) { for (const arm of this.slots) arm.step(world, dt) }
  /** Remove the same branch from the skin, the ray capsules and the melee targets, including every finger. */
  release(z: Drowned, bone: number, dir: Vector3, push: number) {
    if (z.gone[bone]) return false
    this.slots[this.next].take(z, bone, dir, push); this.next = (this.next + 1) % this.slots.length
    const left = bone < B.armR, index = left ? B.indexL : B.indexR
    z.fall.detached |= 1 << (left ? P.handL : P.handR)
    if (bone === B.armL || bone === B.armR) z.fall.detached |= 1 << (left ? P.foreL : P.foreR)
    z.gone.fill(1, bone, (left ? B.handL : B.handR) + 1)
    z.gone.fill(1, index, index + 10)
    return true
  }
}
