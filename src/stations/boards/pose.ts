import * as THREE from 'three'
import { smooth } from '../build.ts'
import { slack } from './loose.ts'
import { BOARDS, held, HELD, LAST, SPLIT, type Body, type Plank } from './plank.ts'

interface Mount {
  at: THREE.Vector3
  q: THREE.Quaternion
}

export const mount: Mount = { at: new THREE.Vector3(), q: new THREE.Quaternion() }

const v = new THREE.Vector3(),
  n = new THREE.Vector3(),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1)

export function join(k: Plank): void {
  k.stub.q.copy(k.body.q)
  k.stub.pos.set(k.middle, 0, 0).applyQuaternion(k.body.q).add(k.body.pos)
}

export function hung(k: Plank, gape: number, hang: number): void {
  const [x, y] = k.nails[1],
    h = held(k.seat)

  mount.q
    .setFromAxisAngle(Y, (-k.end * gape) / (k.long - 0.07))
    .multiply(q1.setFromAxisAngle(Z, -k.end * hang))
    .multiply(k.homeQ)
  mount.at
    .set(x, y, 0)
    .applyQuaternion(k.homeQ)
    .add(k.home)
    .sub(v.set(x, y, 0).applyQuaternion(mount.q))
  mount.at.z += gape * 0.42
  if (h > 0) {
    mount.q
      .premultiply(q1.setFromAxisAngle(Z, h * HELD.turn))
      .premultiply(q1.setFromAxisAngle(Y, (-h * (HELD.right - HELD.left)) / k.long))
    mount.at.z += (h * (HELD.right + HELD.left)) / 2
  }
}

export function onWall(k: Plank): void {
  k.body.pos.copy(mount.at)
  k.body.q.copy(mount.q)
  join(k)
}

export function loose(k: Plank, t: number, strain: number): void {
  const shiver = slack(k) * strain
  hung(k, k.gape + shiver * 0.009 * Math.sin(t * 31 + k.i * 2), k.hang + shiver * 0.012 * Math.sin(t * 23 + k.i))
}

export function strained(k: Plank): void {
  const { body, stub, end, strain, brink } = k,
    a = strain * strain,
    x = k.beat % 1,
    heave = 0.18 + LAST.heave * brink,
    jerk = x < heave ? smooth(x / heave) : Math.pow(1 - smooth((x - heave) / (1 - heave)), 1.6),
    open = smooth(strain, SPLIT, 0.95) * (0.012 + 0.02 * jerk) * (1 + LAST.crack * brink)
  const swing = a * (0.045 + 0.135 * jerk),
    tilt = a * (0.05 + 0.05 * jerk),
    twist = a * jerk * 0.2
  k.bend = a * (0.012 + 0.045 * jerk) * (1 + LAST.bow * brink)

  stub.q.copy(q1.setFromAxisAngle(Y, -end * swing * (0.12 + LAST.lean * brink))).multiply(mount.q)
  stub.pos.set(k.middle, 0, 0).applyQuaternion(mount.q).add(mount.at)
  body.q
    .setFromAxisAngle(Y, -end * swing)
    .multiply(q1.setFromAxisAngle(Z, end * k.up * tilt))
    .multiply(mount.q)
    .multiply(q1.setFromAxisAngle(X, twist))
  body.pos
    .set(k.crack, 0, 0)
    .applyQuaternion(mount.q)
    .add(mount.at)
    .sub(v.set(k.crack - end * open, 0, 0).applyQuaternion(body.q))
  body.pos.z += (twist * k.high) / 2
}

export function inHands(k: Plank): void {
  const up = smooth(k.p / BOARDS.raise),
    arc = Math.sin(up * Math.PI),
    b = k.body
  hung(k, 0, 0)
  b.pos.lerpVectors(k.from, mount.at, up)
  b.pos.y += arc * 0.12
  b.pos.z += arc * 0.1
  b.q.slerpQuaternions(k.fromQ, mount.q, up)
  if (!k.apart) {
    join(k)
    return
  }

  const in_ = smooth(k.p / (BOARDS.raise * 0.7))
  v.set(k.middle, 0, 0).applyQuaternion(b.q).add(b.pos)
  k.stub.pos.lerpVectors(k.stubFrom, v, in_)
  k.stub.q.slerpQuaternions(k.stubQ, b.q, in_)
  if (in_ >= 1) k.apart = false
}

export function fall(b: Body, i: number, home: number, dt: number): void {
  b.vel.y -= 9.8 * dt
  if (!b.inside && b.vel.z > -3.4) b.vel.z -= 15 * dt
  b.pos.addScaledVector(b.vel, dt)
  const spin = b.spin.length()
  if (spin > 1e-4) b.q.premultiply(q1.setFromAxisAngle(v.copy(b.spin).divideScalar(spin), spin * dt))
  if (!b.inside) return

  const low =
    Math.abs(v.set(b.long / 2, 0, 0).applyQuaternion(b.q).y) +
    Math.abs(v.set(0, b.high / 2, 0).applyQuaternion(b.q).y) +
    BOARDS.thick / 2
  if (b.pos.z < home) {
    b.pos.z = home
    b.vel.z = Math.abs(b.vel.z) * 0.3
  }
  if (b.pos.y < low) {
    b.pos.y = low
    if (b.vel.y < -0.5) b.vel.y *= -0.28
    else b.vel.y = 0
    b.vel.x *= 0.72
    b.vel.z *= 0.72
    b.spin.multiplyScalar(0.6)
  }
  if (b.pos.y <= low + 0.01 || b.settle > 0) {
    n.copy(Z).applyQuaternion(b.q)
    q2.setFromUnitVectors(n, v.copy(Y).multiplyScalar(n.y < 0 ? -1 : 1)).multiply(b.q)
    const a = 1 - Math.exp(-9 * dt)
    b.q.slerp(q2, a)
    b.settle += dt
    if (b.settle > 1.4) {
      b.still = true
      b.pos.y = BOARDS.thick / 2 + 0.002 + i * 0.002
      b.q.copy(q2)
    }
  }
}
