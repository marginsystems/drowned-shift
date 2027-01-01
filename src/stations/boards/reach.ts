import * as THREE from 'three'
import { MAX_BOARDS, type Ctx, type Gait, type Stations, type WindowId, type ZombieView } from '../../contract.ts'
import { clamp, jitter, mix } from '../build.ts'
import { At, type Plank } from './plank.ts'
import { loose, onWall, strained } from './pose.ts'
import type { Window } from './window.ts'

export interface Pull {
  every: number
  whole: number
}

export const PULL: Record<Gait, Pull> = {
  walk: { every: 0.62, whole: 1.83 },
  run: { every: 0.46, whole: 1.25 },
  sprint: { every: 0.35, whole: 0.9 },
  crawl: { every: 0.7, whole: 2.1 },
}

const NEAR = { deep: 1.55, side: 0.7 }

interface Reach {
  plank: number
  who: number
  low: boolean
  x: number
  apart: number
  on: [number, number]
  from: THREE.Vector3
}

export interface Grip extends Reach {
  id: WindowId
  root: THREE.Object3D
  at: [THREE.Vector3, THREE.Vector3]
  q: [THREE.Quaternion, THREE.Quaternion]
}

export type Held = NonNullable<ReturnType<NonNullable<Stations['grip']>>>

const v = new THREE.Vector3(),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  Z = new THREE.Vector3(0, 0, 1),
  FLIP = new THREE.Quaternion(0, 0, 1, 0)

export const reach = (): Reach => ({
  plank: -1,
  who: -1,
  low: false,
  x: 0,
  apart: 0.16,
  on: [0, 0],
  from: new THREE.Vector3(0, 1.6, -0.35),
})

export function copy(to: Reach, from: Reach): void {
  to.plank = from.plank
  to.who = from.who
  to.low = from.low
  to.x = from.x
  to.apart = from.apart
  to.on[0] = from.on[0]
  to.on[1] = from.on[1]
  to.from.copy(from.from)
}

export function puller(ctx: Ctx, w: Window, c: number): ZombieView | null {
  if (!c) return null
  if (c < MAX_BOARDS) {
    v.copy(ctx.player.position)
    w.root.worldToLocal(v)
    if (v.z > -0.2 && v.z < NEAR.deep && Math.abs(v.x) < w.spot.width / 2 + NEAR.side && Math.abs(v.y) < 1.2)
      return null
  }
  let best: ZombieView | null = null,
    far = Infinity
  for (const z of ctx.zombies.list) {
    if (
      z.state !== 'window' ||
      (z.position.distanceToSquared(w.spot.outside) > 2.6 && z.position.distanceToSquared(w.spot.position) > 2.6)
    )
      continue
    v.copy(z.position)
    w.root.worldToLocal(v)
    if (v.z > -0.25) continue
    const d = z.id === w.hand.who ? -1 : Math.abs(v.x)
    if (d < far) {
      far = d
      best = z
    }
  }
  return best
}

export function seize(w: Window, z: ZombieView | null, next: number, dt: number): void {
  const g = w.hand,
    low = z?.gait === 'crawl',
    fresh = low !== g.low
  if (fresh && g.on[0] + g.on[1] > 0) z = null

  const on = z && w.planks[next].state === At.On && !(low && next === 1) ? next : -1
  if (z) {
    v.copy(z.position)
    w.root.worldToLocal(v)
    const x = clamp(v.x, -w.spot.width / 2 + 0.32, w.spot.width / 2 - 0.32),
      here = (z.id !== g.who || fresh) && g.on[0] + g.on[1] === 0
    g.x += (x - g.x) * (here ? 1 : 1 - Math.exp(-6 * dt))
    v.x = x
    v.y += low ? 0.9 : 1.46
    v.z += 0.33
    if (here) g.from.copy(v)
    else g.from.lerp(v, 1 - Math.exp(-6 * dt))
    g.who = z.id
    g.low = low

    if (here) {
      w.hand0.x = x
      w.hand0.from.copy(v)
    }
  } else if (g.on[0] + g.on[1] === 0) g.who = -1
  if (g.plank !== on && g.on[0] + g.on[1] === 0) g.plank = on

  const free = on >= 0 && on < 4 && w.planks[on].work < 0.86 ? g.who % 2 : -1
  const apart = free < 0 ? 0.16 : 0.07
  g.apart += (apart - g.apart) * (g.on[0] + g.on[1] === 0 ? 1 : 1 - Math.exp(-9 * dt))
  for (let s = 0; s < 2; s++)
    g.on[s] = clamp(
      g.on[s] + (on >= 0 && g.plank === on && s !== free ? dt / (s ? 0.34 : 0.26) : -dt / (s ? 0.13 : 0.16)),
    )
}

export function hold(w: Window, a: number): void {
  const g = w.grip,
    now = w.hand,
    was = w.hand0
  copy(g, now)
  g.x = mix(was.x, now.x, a)
  g.apart = mix(was.apart, now.apart, a)
  g.from.lerpVectors(was.from, now.from, a)
  for (let s = 0; s < 2; s++) g.on[s] = mix(was.on[s], now.on[s], a)
  const k = w.planks[g.plank]
  if (k?.state === At.On) lay(g, k, g.at, g.q)
}

function lay(g: Reach, k: Plank, at: readonly THREE.Vector3[], q: readonly THREE.Quaternion[]) {
  const far = k.long - Math.abs(k.crack + (k.end * k.long) / 2)
  for (let s = 0; s < 2; s++) {
    const x = clamp(g.x + (s ? -g.apart : g.apart), -k.long / 2 + 0.25, k.long / 2 - 0.25),
      u = clamp(((x - k.crack) * k.end) / far)
    at[s]
      .set(x, (k.edge * k.high) / 2 + Math.sin(x * 5) * 0.002, k.bend * 4 * u * (1 - u))
      .applyQuaternion(k.body.q)
      .add(k.body.pos)
    q[s].copy(k.body.q)
    if (k.edge < 0) q[s].multiply(FLIP)
    q[s].multiply(q1.setFromAxisAngle(Z, (s ? -1 : 1) * 0.1 + jitter(k.i * 5 + s) * 0.1))
  }
}

export function tell(w: Window, now: number): void {
  const g = w.hand,
    k = w.planks[g.plank],
    { on, at, turn } = w.told
  on[0] = g.on[0]
  on[1] = g.on[1]
  if (k?.state !== At.On) return
  loose(k, now, w.strain)
  if (k.strain) strained(k)
  else onWall(k)
  lay(g, k, at, turn)
  w.root.getWorldQuaternion(q2)
  for (let s = 0; s < 2; s++) {
    w.root.localToWorld(at[s])
    turn[s].premultiply(q2)
  }
}
