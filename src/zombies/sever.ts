// A detached limb is another instance of the same skin. Keep the pose and outfit at impact, including the
// curl of each finger. Only the bones on the far side of the cut travel with it. The other bones shrink to
// the inside of that end, so the same triangles close over the wound on the body and on what came off.
import { Quaternion, Vector3 } from 'three'
import { STEP, type World } from '../contract.ts'
import { B, BONES } from './motion.ts'
import { P, THICK } from './points.ts'
import type { Drowned } from './sim.ts'
import { SEVER } from './tuning.ts'
import type { Shown } from './view.ts'
import { Wounds } from './wounds.ts'

const down = new Vector3(0, -1, 0),
  delta = new Vector3(),
  axis = new Vector3(),
  turn = new Quaternion(),
  q = new Quaternion()

/** A joint follows its momentum. Sweep its path against the world and remember the surface under it
 *  for the length constraints. Only an incoming hit bounces. */
class Joint {
  at = new Vector3()
  old = new Vector3()
  from = new Vector3()
  along = new Vector3()
  radius = 0
  length = 0
  floor = -Infinity
  move(world: World, dt: number) {
    const p = this.at,
      r = this.radius
    delta.subVectors(p, this.old).multiplyScalar(0.994)
    delta.y -= 9.81 * dt * dt
    this.old.copy(p)
    const distance = delta.length()
    if (distance > 1e-5) {
      const wall = world.ray(p, axis.copy(delta).divideScalar(distance), distance + r)
      if (wall && wall.normal.y < 0.55) {
        const incoming = delta.dot(wall.normal)
        if (incoming < 0) {
          p.addScaledVector(delta, Math.max(0, Math.min(1, (wall.distance - r) / distance)))
          delta.addScaledVector(wall.normal, -1.23 * incoming).multiplyScalar(0.68)
          this.old.copy(p).sub(delta)
          delta.set(0, 0, 0)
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
  delta.multiplyScalar((0.5 * (length - (length < min ? min : max))) / length)
  a.at.add(delta)
  b.at.sub(delta)
}

// Three moving links per branch. The fingers ride with the hand, and
// the ball of the foot rides with the boot. The hip stays on the pelvis.
const branches = [
  { upper: B.armL, end: B.handL, extra: B.indexL, root: P.armL, left: true, leg: false },
  { upper: B.armR, end: B.handR, extra: B.indexR, root: P.armR, left: false, leg: false },
  { upper: B.thighL, end: B.ballL, extra: B.ballL, root: P.thighL, left: true, leg: true },
  { upper: B.thighR, end: B.ballR, extra: B.ballR, root: P.thighR, left: false, leg: true },
]
type Branch = (typeof branches)[number]

export class DetachedLimb implements Shown {
  body = -1
  size = 1
  outfit = 0
  seed = 0
  wet = 0
  moon = 0
  fade = 0
  wq = new Float32Array(BONES * 4)
  pq = new Float32Array(BONES * 4)
  wp = new Float32Array(BONES * 3)
  pp = new Float32Array(BONES * 3)
  gone = new Float32Array(BONES)
  wounds = new Wounds()
  /** Plane at either end of the loose segment. A second, higher cut keeps the first cut too. */
  stump = new Float32Array(B.ballR + 1)
  cutBone = 0
  cutFrom = 0
  private bind = new Float32Array(BONES * 3)
  private pose = new Float32Array(BONES * 4)
  private joints = [new Joint(), new Joint(), new Joint(), new Joint()]
  private start = 0
  private stop = 0
  private branch = branches[0]
  private extras = 0
  private life = 0
  private still = 0

  /** Only what still lies beyond the cut travels with it. */
  take(z: Drowned, branch: Branch, bone: number, dir: Vector3, push: number, from = 0) {
    const { left, upper, extra, root, leg } = (this.branch = branch)
    this.start = bone - upper
    this.stop = z.gone[upper + 1] ? 1 : z.gone[upper + 2] ? 2 : 3
    this.cutBone = bone
    this.cutFrom = from
    this.stump.fill(0)
    const last = upper + this.stop - 1,
      until = (this.stump[last] = z.stump[last])
    this.body = z.body
    this.size = z.size
    this.outfit = z.outfit
    this.seed = z.seed
    this.wet = z.wet
    this.moon = z.moon
    this.fade = this.life = this.still = 0
    this.wounds.copyFrom(z.wounds)
    this.wp.set(z.wp)
    this.wq.set(z.wq)
    this.bind.set(z.wp)
    this.pose.set(z.wq)
    this.gone.fill(1)
    this.gone.fill(0, bone, upper + this.stop)
    this.extras = this.stop === 3 && !z.gone[extra] ? (leg ? 1 : 10) : 0
    this.gone.fill(0, extra, extra + this.extras)
    const a = z.yaw + Math.PI,
      away = (left ? 1 : -1) * (0.55 + z.seed * 0.7)
    for (let i = this.start; i <= this.stop; i++) {
      const j = this.joints[i],
        b = (i === 3 && !leg ? extra + 3 : upper + i) * 3
      // The simulated link spans only the part that came off. Rotate the skin about
      // its actual new end so the wrist and fingers keep their positions on release.
      j.at.fromArray(z.wp, b)
      delta.fromArray(z.pp, b)
      if (i === this.start && from) {
        j.at.lerp(axis.fromArray(z.wp, b + 3), from)
        delta.lerp(axis.fromArray(z.pp, b + 3), from)
      } else if (i === this.stop && until) {
        j.at.lerp(axis.fromArray(z.wp, b - 3), 1 - until)
        delta.lerp(axis.fromArray(z.pp, b - 3), 1 - until)
      } else if (leg && i === 3 && this.start === 2) {
        // A strike at the ball can leave only the toe. Use a point
        // farther along the boot for rotation so the link still has
        // length even when the cut is exactly at the joint.
        j.at.lerp(axis.fromArray(z.wp, b - 3), -0.36)
        delta.lerp(axis.fromArray(z.pp, b - 3), -0.36)
      }
      j.from.copy(j.at)
      j.radius = (leg ? THICK[root + i] : i < 2 ? 0.059 : i === 2 ? 0.041 : 0.032) * z.size
      // The impact twists it: the severed end moves faster than the extremity. Limit the speed inherited
      // from the clip, e.g. when it was reaching for a board just as the shot came.
      delta.sub(j.at).clampLength(0, 2.5 * STEP)
      // A whole leg is heavier. A clipped boot can skid away like a hand.
      const kick = (0.65 + Math.min(8, push) * 0.31) * (leg && this.start < 2 ? 0.72 : 1)
      j.old
        .copy(j.at)
        .add(delta)
        .addScaledVector(dir, -STEP * kick * (1.2 - 0.23 * (i - this.start)))
      j.old.x -= STEP * away * Math.cos(a)
      j.old.z += STEP * away * Math.sin(a)
      j.old.y -= STEP * (0.8 - 0.42 * (i - this.start))
      if (i > this.start) {
        const before = this.joints[i - 1]
        before.along.subVectors(j.at, before.at)
        before.length = before.along.length()
        before.along.normalize()
      }
    }
    this.place()
    this.pq.set(this.wq)
    this.pp.set(this.wp)
  }

  step(world: World, dt: number) {
    if (this.body < 0) return
    this.life += dt
    if (this.life >= SEVER.seconds) {
      this.body = -1
      return
    }
    this.fade = Math.max(0, 1 - (SEVER.seconds - this.life) / SEVER.fade)
    this.wounds.step(this.wq, dt)
    if (this.still > 0.2) return
    this.pq.set(this.wq)
    this.pp.set(this.wp)
    const joints = this.joints
    for (let i = this.start; i <= this.stop; i++) joints[i].move(world, dt)
    for (let n = 0; n < 5; n++) {
      for (let i = this.start; i < this.stop; i++) {
        const j = joints[i],
          next = joints[i + 1]
        link(j, next, j.length, j.length)
        if (i + 2 <= this.stop) {
          // The knee and elbow can fold further than the ankle and wrist.
          const span = j.length + next.length
          const limit = this.branch.leg ? (i === 0 ? 0.43 : 0.74) : i === 0 ? 0.33 : 0.71
          link(j, joints[i + 2], span * limit, span)
        }
      }
      for (let i = this.start; i <= this.stop; i++) {
        const j = joints[i]
        j.at.y = Math.max(j.at.y, j.floor)
      }
    }
    let slow = true
    for (let i = this.start; i <= this.stop; i++) {
      const j = joints[i]
      if (j.at.distanceToSquared(j.old) > 0.000001) slow = false
    }
    this.still = slow ? this.still + dt : 0
    this.place()
    if (this.still > 0.2) {
      this.pq.set(this.wq)
      this.pp.set(this.wp)
    }
  }

  private place() {
    const { upper, extra } = this.branch
    for (let i = this.start; i < this.stop; i++) {
      const j = this.joints[i],
        end = this.joints[i + 1],
        b = upper + i
      axis.subVectors(end.at, j.at).normalize()
      turn.setFromUnitVectors(j.along, axis)
      q.fromArray(this.pose, b * 4)
        .premultiply(turn)
        .toArray(this.wq, b * 4)
      delta
        .fromArray(this.bind, b * 3)
        .sub(j.from)
        .applyQuaternion(turn)
        .add(j.at)
        .toArray(this.wp, b * 3)
      // All missing parents join at the pelvis. Put it just inside the cut, so the ragged rim faces out.
      if (i === this.start)
        delta
          .copy(j.at)
          .addScaledVector(axis, this.cutFrom ? 0 : 0.024 * this.size)
          .toArray(this.wp, 0)
      if (i + 1 === this.stop && !this.extras)
        delta
          .fromArray(this.bind, (b + 1) * 3)
          .sub(j.from)
          .applyQuaternion(turn)
          .add(j.at)
          .toArray(this.wp, (b + 1) * 3)
      if (i === 2)
        for (let f = extra; f < extra + this.extras; f++) {
          delta
            .fromArray(this.bind, f * 3)
            .sub(j.from)
            .applyQuaternion(turn)
            .add(j.at)
            .toArray(this.wp, f * 3)
          q.fromArray(this.pose, f * 4)
            .premultiply(turn)
            .toArray(this.wq, f * 4)
        }
    }
  }
}

export class LooseArms {
  slots = Array.from({ length: SEVER.keep }, () => new DetachedLimb())
  private next = 0
  clear() {
    this.next = 0
    for (const arm of this.slots) arm.body = -1
  }
  step(world: World, dt: number) {
    for (const arm of this.slots) arm.step(world, dt)
  }
  /** Remove the same branch from the skin, the ray capsules and the melee targets. */
  release(z: Drowned, bone: number, dir: Vector3, push: number, point?: Vector3) {
    if (z.gone[bone]) return false
    const branch = branches.find(b => bone >= b.upper && bone <= b.end)
    if (!branch) return false
    const { upper, end, extra, root, leg } = branch
    let at = 0
    // The terminal joint has no following bone. The wrist caps the
    // forearm, and the ball of the foot caps the ankle-to-toe segment.
    if (bone === end && (point || leg)) {
      bone--
      at = 1
    } else if (point) {
      const i = bone * 3
      delta.fromArray(z.wp, i)
      axis.fromArray(z.wp, i + 3).sub(delta)
      at = Math.max(0, Math.min(1, delta.subVectors(point, delta).dot(axis) / (axis.lengthSq() || 1)))
      // A second swipe at the exposed end cannot take the missing piece again.
      if (z.stump[bone] && at >= z.stump[bone] - 0.001) return false
    }
    const first = at === 1 && !(leg && bone + 1 === end) ? bone + 1 : bone
    if (z.gone[first]) return false
    this.slots[this.next].take(z, branch, first, dir, push, first === bone ? at : 0)
    this.next = (this.next + 1) % this.slots.length
    z.stump.fill(0, bone, end + 1)
    z.stump[bone] = at
    // Keep the hip or shoulder as part of the torso, even for a whole limb.
    for (let i = Math.min(end, bone + 1); i <= end; i++) z.fall.detached |= 1 << (root + i - upper)
    z.gone.fill(1, at ? bone + 1 : bone, end + 1)
    if (!leg) z.gone.fill(1, extra, extra + 10)
    return true
  }
}
