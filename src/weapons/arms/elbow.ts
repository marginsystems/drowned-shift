import * as THREE from 'three'
import { smooth } from '../../player/spring.ts'

const UPPER = 0.3,
  FORE = 0.27

const SHOULDER = new THREE.Vector3(0.2, -0.27, 0.06),
  POLE = new THREE.Vector3(0.75, -1, 0).normalize()

const FOLLOW = 0.7

const SOFT = 0.03,
  NEAREST = 0.12

const ASIDE = 0.5,
  BENDS = 0.95,
  GIVES = 0.55

const ROLLS = 2

const UP = new THREE.Vector3(0, 1, 0),
  AHEAD = new THREE.Vector3(0, 0, -1)

const v = new THREE.Vector3(),
  w = new THREE.Vector3(),
  way = new THREE.Vector3(),
  bent = new THREE.Vector3(),
  out = new THREE.Vector3(),
  p = new THREE.Quaternion(),
  q = new THREE.Quaternion()

interface Sleeve {
  hand: THREE.Object3D
  forearm: THREE.Object3D
  wrist: THREE.Object3D
  twist: THREE.Object3D
  rolled: THREE.Object3D
}

interface Elbow {
  shoulder: THREE.Vector3
  pole: THREE.Vector3
  at: THREE.Vector3
  bend(): void
}

export function createElbow({ hand, forearm, wrist, twist, rolled }: Sleeve, sign: 1 | -1): Elbow {
  const straight = forearm.quaternion.clone(),
    down = UP.clone().applyQuaternion(straight),
    shoulder = SHOULDER.clone(),
    pole = POLE.clone(),
    elbow = new THREE.Vector3()
  shoulder.x *= sign
  pole.x *= sign

  function place() {
    const from = hand.position,
      turned = hand.quaternion
    way.copy(from).sub(shoulder)
    let far = way.length()
    if (far > 1e-6) way.divideScalar(far)
    else way.copy(AHEAD)

    const most = UPPER + FORE
    if (far > most - SOFT) far = most - SOFT * Math.exp((most - SOFT - far) / SOFT)
    else if (far < NEAREST + SOFT) far = NEAREST + SOFT * Math.exp((far - NEAREST - SOFT) / SOFT)
    const a = (FORE * FORE + far * far - UPPER * UPPER) / (2 * far),
      h = Math.sqrt(Math.max(0, FORE * FORE - a * a))

    bent
      .copy(pole)
      .addScaledVector(AHEAD, -pole.dot(AHEAD))
      .normalize()
      .applyQuaternion(q.setFromUnitVectors(AHEAD, way))
    v.copy(down).applyQuaternion(turned)
    v.addScaledVector(way, -v.dot(way))
    bent.addScaledVector(v, FOLLOW).normalize()

    out.crossVectors(bent, way).multiplyScalar(sign)
    elbow.copy(from).addScaledVector(way, -a).addScaledVector(bent, h)
  }

  function spareWrist() {
    const from = hand.position,
      turned = hand.quaternion
    v.copy(elbow).sub(from).divideScalar(FORE).applyQuaternion(p.copy(turned).invert())
    const along = v.dot(down)
    w.copy(v).addScaledVector(down, -along)
    const beside = w.length()
    if (beside <= 1e-6) return
    w.divideScalar(beside)
    const bends = Math.atan2(beside, along),
      limit = 1 / Math.hypot(w.x / ASIDE, w.z / BENDS),
      free = limit * GIVES
    if (bends <= free) return
    const to = free + (limit - free) * Math.tanh((bends - free) / (limit - free))
    v.copy(down).multiplyScalar(Math.cos(to)).addScaledVector(w, Math.sin(to))
    elbow.copy(v).multiplyScalar(FORE).applyQuaternion(turned).add(from)
  }

  function roll() {
    out.applyQuaternion(p).applyQuaternion(q.copy(forearm.quaternion).invert())
    let angle = Math.atan2(out.x, out.z)
    const over = Math.abs(angle) - ROLLS
    if (over > 0) angle = (Math.sign(angle) * (Math.PI - Math.abs(angle)) * ROLLS) / (Math.PI - ROLLS)
    angle *= smooth(Math.hypot(out.x, out.z) / 0.3)
    twist.quaternion.setFromAxisAngle(UP, angle)
    rolled.quaternion.setFromAxisAngle(UP, angle / 2)
  }

  return {
    shoulder,
    pole,
    at: elbow,
    bend() {
      place()
      spareWrist()
      forearm.quaternion.setFromUnitVectors(down, v).multiply(straight)
      wrist.quaternion.copy(straight).slerp(forearm.quaternion, 0.5)
      roll()
    },
  }
}
