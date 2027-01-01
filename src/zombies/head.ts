// A cleaver leaves the head intact. Hand the current head and jaw to another
// instance of the same skin at the instant the body loses them.
import { Quaternion, Vector3 } from 'three'
import { STEP, type World } from '../contract.ts'
import { SHAPES } from './face.ts'
import { B, BONES, type Rig } from './motion.ts'
import type { Drowned } from './sim.ts'
import { SWINGS } from './swing.ts'
import { SEVER } from './tuning.ts'
import type { Shown } from './view.ts'
import { Wounds } from './wounds.ts'

const down = new Vector3(0, -1, 0),
  axis = new Vector3(),
  old = new Vector3(),
  turn = new Quaternion(),
  q = new Quaternion()
const joint = B.head * 3

class Head implements Shown {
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
  gone = new Float32Array(BONES).fill(1).fill(0, B.head, B.jaw + 1)
  wounds = new Wounds()
  gaze = new Float32Array(2)
  face = { was: new Float32Array(SHAPES.length), now: new Float32Array(SHAPES.length) }
  swings = { pq: new Float32Array(SWINGS * 4), wq: new Float32Array(SWINGS * 4) }
  private centre = new Vector3()
  private speed = new Vector3()
  private spin = new Vector3()
  private radius = 0
  private life = 0
  private still = false

  take(z: Drowned, rig: Rig, point: Vector3, dir: Vector3, push: number) {
    this.body = z.body
    this.size = z.size
    this.outfit = z.outfit
    this.seed = z.seed
    this.wet = z.wet
    this.moon = z.moon
    this.still = false
    this.fade = this.life = 0
    this.wp.set(z.wp)
    this.wq.set(z.wq)
    this.wounds.copyFrom(z.wounds)
    this.gaze.set(z.gaze)
    this.face.was.set(z.face.now)
    this.face.now.set(z.face.now)
    this.swings.wq.set(z.swings.wq)
    this.swings.pq.set(z.swings.wq)
    const body = rig.bodies[z.body],
      at = this.centre.fromArray(z.wp, joint)
    axis
      .fromArray(body.top)
      .sub(old.fromArray(body.rest, joint))
      .multiplyScalar(z.size)
      .applyQuaternion(q.fromArray(z.wq, B.head * 4))
    this.radius = 0.105 * body.girth * z.size
    // View folds every missing ancestor into the root joint. Tuck those
    // vertices inside the neck, leaving the posed head and jaw untouched.
    old
      .copy(at)
      .addScaledVector(axis, 0.09)
      .toArray(this.wp, B.pelvis * 3)
    this.pp.set(this.wp)
    this.pq.set(this.wq)
    const impulse = Math.min(4, push * 0.58)
    this.speed
      .subVectors(at, old.fromArray(z.pp, joint))
      .divideScalar(STEP)
      .clampLength(0, 1.5)
      .addScaledVector(dir, impulse)
    // The physics pivot lives inside the skull, separate from the skin joints.
    this.centre.addScaledVector(axis, 0.37)
    // The same stroke catching opposite sides of the head gives opposite spin.
    this.spin
      .subVectors(point, this.centre)
      .cross(dir)
      .multiplyScalar(impulse / (this.radius * this.radius))
      .clampLength(0, 19)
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
    if (this.still) return
    this.pp.set(this.wp)
    this.pq.set(this.wq)
    this.swings.pq.set(this.swings.wq)

    const at = this.centre,
      v = this.speed,
      w = this.spin,
      r = this.radius
    old.copy(at)
    v.y -= 9.81 * dt
    const travel = v.length() * dt
    axis.copy(v).normalize()
    const wall = world.ray(old, axis, travel + r)
    if (wall && wall.normal.y < 0.55 && v.dot(wall.normal) < 0) {
      at.addScaledVector(axis, Math.max(0, wall.distance - r))
      v.addScaledVector(wall.normal, -1.26 * v.dot(wall.normal)).multiplyScalar(0.82)
    } else at.addScaledVector(v, dt)
    // A separate vertical sweep lets the head land on a table or roll off it.
    const floor = world.ray(axis.set(at.x, old.y + r, at.z), down, 2 * r + Math.max(0, old.y - at.y) + 0.01)
    if (floor && at.y <= floor.point.y + r) {
      at.y = floor.point.y + r
      if (v.y < 0) {
        v.y = v.y < -0.9 ? -0.24 * v.y : 0
        const grip = v.y ? 0.72 : Math.exp(-3.4 * dt)
        v.x *= grip
        v.z *= grip
        w.lerp(axis.set(v.z / r, 0, -v.x / r), 0.4)
        this.still = v.lengthSq() < 0.0005 && w.lengthSq() < 0.08
      }
    }
    const speed = w.length()
    turn.setFromAxisAngle(axis.copy(w).normalize(), speed * dt)
    for (const b of parts) {
      axis
        .fromArray(this.pp, b * 3)
        .sub(old)
        .applyQuaternion(turn)
        .add(at)
        .toArray(this.wp, b * 3)
      q.fromArray(this.pq, b * 4)
        .premultiply(turn)
        .normalize()
        .toArray(this.wq, b * 4)
    }
    for (let i = 0; i < SWINGS * 4; i += 4)
      q.fromArray(this.swings.pq, i).premultiply(turn).normalize().toArray(this.swings.wq, i)
    if (this.still) {
      this.pp.set(this.wp)
      this.pq.set(this.wq)
      this.swings.pq.set(this.swings.wq)
    }
  }
}
const parts = [B.pelvis, B.head, B.jaw]

export const HEADS = 6
export class LooseHeads {
  readonly slots = Array.from({ length: HEADS }, () => new Head())
  private next = 0
  private rig: Rig
  constructor(rig: Rig) {
    this.rig = rig
  }
  clear() {
    this.next = 0
    for (const head of this.slots) head.body = -1
  }
  step(world: World, dt: number) {
    for (const head of this.slots) head.step(world, dt)
  }
  release(z: Drowned, point: Vector3, dir: Vector3, push: number) {
    if (z.gone[B.head]) return
    this.slots[this.next].take(z, this.rig, point, dir, push)
    this.next = (this.next + 1) % this.slots.length
  }
}
