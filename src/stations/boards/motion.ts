import * as THREE from 'three'
import { clamp, mix } from '../build.ts'
import { swings } from './loose.ts'
import { At, between, HELD, restore, type Plank } from './plank.ts'
import { fall, inHands, join, loose, onWall, strained } from './pose.ts'
import { hold } from './reach.ts'
import type { Window } from './window.ts'

const v = new THREE.Vector3(),
  Z = new THREE.Vector3(0, 0, 1)

export function settle(w: Window, dt: number): void {
  w.rattle *= Math.exp(-7 * dt)
  if (w.rattle < 0.01) w.rattle = 0
  for (const k of w.planks) {
    if (k.seat !== k.struck && k.state !== At.Off) k.seat += clamp(k.struck - k.seat, -dt / HELD.drive, dt / HELD.drive)
    if (k.apart && k.left > 0 && k.state !== At.Hands && (k.left -= dt) <= 0) {
      k.stub.vel.set(0, 0, 0.45)
      k.stub.spin.set(1.5, 0, k.end * 2.5)
    }
    if (k.state === At.On) swings(k, dt)
  }
}

function onTheWall(k: Plank, t: number, strain: number, rattle: number): void {
  loose(k, t, strain)
  if (k.strain) strained(k)
  else {
    onWall(k)
    k.bend = strain * 0.004 * Math.sin(t * 11 + k.i * 2) + rattle * 0.007 * Math.sin(t * 95 + k.i * 2)
  }
}

function stump(k: Plank, t: number, dt: number, rattle: number): void {
  if (k.left <= 0) {
    fall(k.stub, k.i + 6, k.home.z + 0.05, dt)
    return
  }
  k.droop += (0.22 - k.droop) * (1 - Math.exp(-1.3 * dt))
  const [x, y] = k.nails[1]
  k.stub.q.setFromAxisAngle(Z, -k.end * k.droop + rattle * 0.03 * Math.sin(t * 80)).multiply(k.stubQ)
  k.stub.pos
    .set(x - k.middle, y, 0)
    .applyQuaternion(k.stubQ)
    .add(k.stubFrom)
    .sub(v.set(x - k.middle, y, 0).applyQuaternion(k.stub.q))
}

function plank(k: Plank, moved: boolean, t: number, dt: number, strain: number, rattle: number): boolean {
  let live = k.live || moved
  k.live = moved
  if (k.state === At.On) {
    if (k.strain || strain || rattle || k.gapeV || k.hangV || k.seat < 3) live = k.live = true
    if (live) onTheWall(k, t, strain, rattle)
  } else if (k.state === At.Hands) {
    inHands(k)
    live = true
  } else if (k.state === At.Loose && !k.body.still) {
    fall(k.body, k.i, k.home.z, dt)
    k.bend *= Math.exp(-5 * dt)
    if (!k.body.inside && k.body.pos.y < -2) k.state = At.Off
    if (!k.apart) join(k)
    live = true
  }
  if (k.apart && k.state !== At.Hands && !k.stub.still) {
    stump(k, t, dt, rattle)
    live = true
  }
  return live
}

export function draw(w: Window, a: number, t: number, dt: number): void {
  const strain = mix(w.strain0, w.strain, a),
    rattle = mix(w.rattle0, w.rattle, a)
  let move = false
  for (const k of w.planks)
    if (plank(k, between(k, a), t, dt, strain, rattle)) {
      w.write(k)
      move = true
    }
  if (move) w.flush()
  hold(w, a)
}

export function undraw(w: Window): void {
  for (const k of w.planks) restore(k)
}
