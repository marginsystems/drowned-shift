import * as THREE from 'three'
import { clamp, jitter, mix } from '../build.ts'
import {
  DRIVE,
  GATE,
  HINGES,
  hinges,
  lifted,
  moment,
  RATIO,
  REST,
  roller,
  when,
  type Axle,
  type Moment,
} from '../machine.ts'
import type { Look } from '../materials.ts'
import { BRAKE, LIMIT, type Parts } from './parts.ts'
import { RINGS, type Works } from './works.ts'

const { slat: SLAT, drum: DRUM, guide: GUIDE, chain: CHAIN, teeth: TEETH, run: RUN } = GATE

export interface Motion {
  readonly now: Readonly<Moment>
  set: (k: number, t: number) => void
}

const a: Axle = { y: 0, z: 0 },
  b: Axle = { y: 0, z: 0 }

function toothAt(y: number, z: number, off: (far: number, high: number) => number): number {
  let best = 0,
    near = 9
  for (let k = 0; k < CHAIN.links; k++) {
    roller(k, CHAIN.slack, a)
    const d = off(Math.hypot(a.y - y, a.z - z), a.y)
    if (d < near) {
      near = d
      best = Math.atan2(a.y - y, a.z - z)
    }
  }
  return best
}

export function createMotion(look: Look, parts: Parts, works: Works, high: number): Motion {
  const z = new Float64Array(HINGES),
    y = new Float64Array(HINGES),
    now: Moment = { drum: 0, motor: 0, lift: 0, lag: 0, slack: 0, brake: 0, contact: 0, strain: 0 },
    glow = new THREE.Color()

  const turnBig = parts.real ? 0 : Math.PI / TEETH.big,
    turnSmall = parts.real ? 0 : Math.PI / TEETH.small,
    start = toothAt(DRUM.y, DRUM.z, far => Math.abs(far - DRIVE.R)),
    low = toothAt(DRIVE.y, DRIVE.z, (far, up) => Math.abs(far - DRIVE.r) + (up > DRIVE.y ? 1 : 0))

  const rolled = works.slats.map(m => look.solid.placed.find(p => p.o === m)!)
  let shown = -1,
    raised = -1
  function set(k: number, t: number) {
    if (t === shown && k === raised) return
    shown = t
    raised = k
    moment(t, now)
    if (t <= 0) now.lift = k * (high - 0.06)
    hinges(now, z, y)
    const last = HINGES - 1,
      up = when('off') + 0.4

    const speed = t > 0 ? clamp((lifted(t + 0.02) - lifted(t - 0.02)) / 0.04) : 0,
      hung = Math.round((GUIDE.y - RUN.catch.lift - 0.5) / SLAT.pitch)
    let left = 0
    for (; left < last && z[left] !== GUIDE.z; left++);

    for (let i = left; i <= last; i++)
      z[i] +=
        (speed * 0.0026 * Math.sin(t * 51 + i * 1.9) + now.strain * 0.0016 * Math.sin(t * 143 + i * 2.6)) *
        clamp((i - left) / 3)
    for (let j = 1; j <= last; j++) {
      rolled[last - j].covered =
        j < left && (left - j) * SLAT.pitch > 2 * Math.PI * Math.hypot(y[left] - DRUM.y, z[left] - DRUM.z) + 0.15
      const m = works.slats[last - j],
        dy = y[j - 1] - y[j],
        dz = z[j - 1] - z[j],
        tilt = j > left ? (clamp((j - left - hung + 10) / 10) * now.lag) / SLAT.w : 0
      m.position.set(jitter(j * 7.7) * 0.0025, y[j], z[j])
      m.rotation.set(Math.atan2(dz, dy), 0, -tilt)
    }
    works.bar.position.set(0, now.lift, z[last])
    works.bar.rotation.set(t > up ? 0 : speed * 0.012 * Math.sin(t * 33), 0, -now.lag / SLAT.w)
    works.drum.rotation.x = REST + now.drum
    works.big.rotation.x = turnBig - start + now.drum
    works.small.rotation.x = turnSmall - low + now.motor / RATIO.box
    works.brakeDrum.rotation.x = works.fan.rotation.x = now.motor
    for (let i = 0; i < CHAIN.links; i++) {
      const u = i + (now.drum * TEETH.big) / (2 * Math.PI)
      roller(u, now.slack, a)
      roller(u + 1, now.slack, b)
      const m = works.links[i % 2][i >> 1]
      m.position.y = (a.y + b.y) / 2
      m.position.z = (a.z + b.z) / 2
      m.rotation.x = Math.atan2(a.y - b.y, b.z - a.z)
    }
    const open = now.brake * BRAKE.opens
    works.arms[0].rotation.x = open
    works.arms[1].rotation.x = -open
    works.armature.position.set(works.core[0], works.core[1] - now.brake * 0.012, works.core[2])
    works.bridge.position.set(works.pulls[0], works.pulls[1], works.pulls[2] - now.contact * 0.006)

    const touch = Math.asin(clamp((now.lift + LIMIT.stud + LIMIT.near - LIMIT.y) / LIMIT.arm, -1, 1))
    works.lever.rotation.z = -Math.min(
      LIMIT.struck,
      Math.max(-LIMIT.rest, t > when('off') + 0.1 ? LIMIT.struck : touch),
    )

    const s = t - when('stop'),
      swing =
        t <= 0
          ? 0
          : (0.006 * Math.max(speed, now.strain) + (s > 0 ? 0.045 * Math.exp(-s * 1.1) : 0)) * Math.sin(t * 2.9),
      half = works.hand.length / 2
    for (let i = 0; i < works.hand.length; i++) {
      const side = i < half ? 1 : -1,
        d = (i % half) * RINGS.many * RINGS.step,
        m = works.hand[i],
        f = d / 1.7
      m.position.set(
        works.handAt[0] - swing * f * f * 0.4,
        works.handAt[1] - d,
        works.handAt[2] + side * 0.075 + swing * 4 * f * f,
      )
      m.rotation.set((-swing * 4 * 2 * f) / 1.7, 0, -swing * 0.4)
    }
    works.lit[0](glow.setScalar(mix(1, 0.05, now.contact || Number(t > when('off')))))
    works.lit[1](glow.setScalar(t > 0 ? mix(0.05, 1, clamp(t * 20)) : 0.05))
  }

  return { now, set }
}
