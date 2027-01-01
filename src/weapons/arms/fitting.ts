import * as THREE from 'three'
import { clamp } from '../../player/spring.ts'
import { PRESS, createClearance } from './clearance.ts'
import type { Finger } from './finger.ts'
import { slerp, type Pose } from './joints.ts'
import { HEAP, TRIANGLE, type Metal } from './metal.ts'
import { back, until } from './search.ts'
import type { Skin } from './skin.ts'

const SEATS = 0.012

const SLANTS = 10

const BEYOND = 1.25,
  CURLS = 1.75,
  WRAPS = 2.6

const FURTHER = [0.9, 1.3, 1],
  FURTHER_THUMB = [0.5, 0.7, 0.8]

const AHEAD = new THREE.Vector3(0, 0, -1),
  X = new THREE.Vector3(1, 0, 0),
  Z = new THREE.Vector3(0, 0, 1)

const v = new THREE.Vector3(),
  p = new THREE.Quaternion(),
  q = new THREE.Quaternion()

export interface Fitted {
  touches: boolean[]
  gaps: number[]
  pull: number | null
  seat: number
}

interface Trigger {
  at: THREE.Vector3
  ahead: THREE.Vector3
}

interface Curl {
  f: number
  first: number
  more: readonly number[]
  open: Float32Array
  pose: Pose
  slant: number
  off: boolean
  least: number
}

type Close = (
  pose: Pose,
  open: Float32Array,
  around: Metal,
  trigger: Trigger | null,
  seated: boolean,
  wraps?: readonly number[],
) => Fitted

export function createClose(cupAtRest: THREE.Quaternion, skin: Skin, finger: Finger): Close {
  const clearance = createClearance(skin, finger),
    { row, rests } = finger,
    { length } = skin

  function put(c: Curl, i: number, s: number) {
    const at = (c.first + i) * 4
    slerp(row, i * 4, c.open, at, c.pose.q, at, c.off ? 1 : Math.min(s, 1))
    q.fromArray(row, i * 4)
    if (s > 1 || c.off) q.multiply(p.setFromAxisAngle(X, (1 - s) * c.more[i]))
    if (c.slant && !i) q.multiply(p.setFromAxisAngle(Z, c.slant))
    q.toArray(row, i * 4)
  }

  function seatPalm(pose: Pose, { tris, heaps }: Metal, trigger: Trigger | null): number {
    clearance.pick(rests[0], 0.075)
    const cup = new THREE.Quaternion().fromArray(pose.q, 0).multiply(cupAtRest.clone().invert()),
      room = (z: number) => clearance.ofPalm(z, cup),
      z = room(-SEATS) < 0 ? NaN : until(room, -SEATS, SEATS, 1)
    if (Number.isNaN(z)) return 0
    pose.at.add(v.set(0, 0, -z).applyQuaternion(pose.turn))
    for (let k = 0; k < tris.length; k++) if (k % TRIANGLE < 12 && (k % TRIANGLE) % 3 === 2) tris[k] += z
    for (let k = 2; k < heaps.length; k += HEAP) heaps[k] += z
    if (trigger) trigger.at.z += z
    return z
  }

  function speedOf({ f, first, more, open, pose }: Curl, whole: number): number {
    const turned = (i: number) => {
      const at = (first + i) * 4,
        alike = open.slice(at, at + 4).reduce((s, x, k) => s + x * pose.q[at + k], 0)
      return Math.max(more[i], 2 * Math.acos(clamp(Math.abs(alike), 0, 1)))
    }
    return turned(0) * whole + turned(1) * (whole - length[f * 3]) + turned(2) * length[f * 3 + 2]
  }

  function firstTouch(c: Curl, free: (s: number) => number, speed: number): number {
    for (let a = 1; a <= SLANTS && c.f < 4 && free(1) < 0; a++)
      for (const way of [a, -a]) {
        c.slant = (way * Math.PI) / 180
        if (free(1) >= 0) break
      }
    if (free(1) < 0) c.slant = 0
    const s = free(1) >= 0 ? until(free, 1, BEYOND, speed) : back(free, 1, 0)
    if (!Number.isNaN(s) || !(free(1) < 0)) return s
    if (c.off) c.least = 1
    else c.off = true
    return free(1) >= 0 ? until(free, 1, BEYOND, speed) : back(free, 1, 0)
  }

  function lay(c: Curl, whole: number, wraps: boolean): boolean {
    const { f, pose } = c,
      speed = speedOf(c, whole),
      t = [1, 1, 1]
    let bone = 0,
      s = 0,
      found = false
    while (bone < 3) {
      const from = bone,
        free = (s: number) => {
          for (let i = 0; i < 3; i++) put(c, i, i < from ? t[i] : s)
          return clearance.ofFinger(f, pose.q, Math.max(from, c.least))
        }
      s = from ? until(free, s, CURLS, speed) : firstTouch(c, free, speed)
      if (Number.isNaN(s)) {
        for (let i = from; i < 3; i++) t[i] = from ? Math.max(1, t[from]) : 1
        break
      }
      found = true
      for (let i = from; i < 3; i++) t[i] = s
      bone = clearance.touched + 1
    }
    if (wraps) {
      const tip = (s: number) => {
          for (let i = 0; i < 3; i++) put(c, i, i < 2 ? t[i] : s)
          return clearance.ofFinger(f, pose.q, 2, true)
        },
        s = until(tip, t[2], WRAPS, speed)
      if (!Number.isNaN(s)) t[2] = s
    }
    for (let i = 0; i < 3; i++) put(c, i, t[i])
    return found
  }

  function padOf(pose: Pose, pulled: Float32Array): THREE.Vector3 {
    row.set(pulled.subarray(4, 16))
    finger.bend(0, pose.q)
    return finger.padNow().clone()
  }

  function pullTrigger(pose: Pose, pulled: Float32Array, trigger: Trigger | null): number {
    const ahead = trigger?.ahead ?? AHEAD.clone().applyQuaternion(pose.turn.clone().invert()),
      goal = trigger ? trigger.at.clone().addScaledVector(ahead, skin.pad.r) : padOf(pose, pulled)
    goal.addScaledVector(ahead, -0.0015)
    let best = -1,
      pull = pulled
    for (let k = 0; k < 24 && best < 0; k++) {
      const to = finger.reach(pose, goal.addScaledVector(ahead, 0.0005), pulled),
        gap = clearance.ofFinger(0, pose.q, 1)
      if (gap > best) {
        best = gap
        pull = to
      }
    }
    pose.trigger = pull
    return best - PRESS
  }

  return (pose, open, around, trigger, seated, wraps = []) => {
    clearance.around(around)
    const told: Fitted = {
      touches: [],
      gaps: [],
      pull: null,
      seat: seated ? seatPalm(pose, around, trigger) : 0,
    }
    for (let f = 0; f < 5; f++) {
      const first = 1 + f * 3,
        whole = length[f * 3] + length[f * 3 + 1] + length[f * 3 + 2],
        more = f < 4 ? FURTHER : FURTHER_THUMB,
        curl: Curl = { f, first, more, open, pose, slant: 0, off: f === 4, least: 0 }
      clearance.pick(rests[first], whole + 0.012)
      told.touches.push(lay(curl, whole, wraps.includes(f)))
      told.gaps.push(clearance.ofFinger(f, pose.q, curl.least) - PRESS)
      pose.q.set(row, first * 4)
      if (f === 0 && pose.trigger) told.pull = pullTrigger(pose, pose.trigger, trigger)
    }
    return told
  }
}
