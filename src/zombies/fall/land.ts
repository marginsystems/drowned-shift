import * as THREE from 'three'
import type { World } from '../../contract.ts'
import { LOUD, P, THICK } from '../points.ts'
import { long } from '../turns.ts'
import { POINTS, type Fall } from './body.ts'

const V = new THREE.Vector3(),
  D = new THREE.Vector3()

const PULL = 0.09

const HIGH = 0.06

type Walls = Pick<World, 'ray'>

export function land(f: Fall, world: Walls, dt: number): void {
  stopAtWall(f, world)
  for (let i = 0; i < POINTS; i++) {
    if ((i + f.tick) % 3 === 0 || f.tick === 1 || f.hidden & (1 << i)) {
      if (i !== P.chest) comeOut(f, world, i)
      const k = i * 3,
        h = world.ray(V.set(f.x[k], Math.max(f.x[k + 1], f.o[k + 1]) + 0.35, f.x[k + 2]), D.set(0, -1, 0), 4)
      f.floor[i] = h ? h.point.y : -1e9
      if (h) f.under[i] = h.surface
    }
    touch(f, i, dt)
  }
}

export function keepAbove(f: Fall): void {
  const x = f.x
  for (let i = 0; i < POINTS; i++) {
    const up = f.floor[i] + THICK[i] * f.size - x[i * 3 + 1]
    if (up > 0 && (up < PULL || Math.abs(f.floor[i] - f.ground) < 0.05)) x[i * 3 + 1] += up
  }
}

function stopAtWall(f: Fall, world: Walls) {
  const x = f.x,
    o = f.o,
    a = f.air
  V.set(a[0], a[1], a[2])
  D.set(x[3] - V.x, x[4] - V.y, x[5] - V.z)
  const go = D.length()
  if (go > 1e-4) {
    D.multiplyScalar(1 / go)
    const r = THICK[P.chest] * f.size,
      h = world.ray(V, D, go + r)
    if (h && h.normal.y < 0.6) {
      const c = Math.max(0, h.distance - r)
      x[3] = V.x + D.x * c
      x[4] = V.y + D.y * c
      x[5] = V.z + D.z * c
      o[3] = x[3]
      o[5] = x[5]
    }
  }
  a[0] = x[3]
  a[1] = x[4]
  a[2] = x[5]
}

function comeOut(f: Fall, world: Walls, i: number) {
  const x = f.x,
    o = f.o,
    k = i * 3,
    r = THICK[i] * f.size
  V.set(x[3], x[4], x[5])
  D.set(x[k] - V.x, x[k + 1] - V.y, x[k + 2] - V.z)
  const d = D.length()
  if (d <= 1e-3) return
  D.multiplyScalar(1 / d)
  const h = world.ray(V, D, d + r * 0.5)
  if (!h || h.normal.y >= 0.6) {
    f.hidden &= ~(1 << i)
    return
  }
  const c = Math.max(0, h.distance - r * 0.6),
    dx = V.x + D.x * c + h.normal.x * r * 0.4 - x[k],
    dy = V.y + D.y * c - x[k + 1],
    dz = V.z + D.z * c + h.normal.z * r * 0.4 - x[k + 2],
    l = long(dx, dy, dz),
    s = Math.min(1, PULL / (l || 1))
  x[k] += dx * s
  x[k + 1] += dy * s
  x[k + 2] += dz * s
  o[k] = x[k] - dx * s * 0.2
  o[k + 2] = x[k + 2] - dz * s * 0.2
  if (s < 1) f.hidden |= 1 << i
  else f.hidden &= ~(1 << i)
}

function touch(f: Fall, i: number, dt: number) {
  const x = f.x,
    o = f.o,
    k = i * 3,
    y = f.floor[i] + THICK[i] * f.size,
    bit = 1 << i
  if (x[k + 1] > y + HIGH) f.high |= bit
  else if (x[k + 1] < y) {
    if (f.high & bit && !f.pin && (f.speed[i] = (o[k + 1] - x[k + 1]) / dt) >= LOUD) f.fell |= bit
    f.high &= ~bit
  }
  if (x[k + 1] >= y) return
  const deep = y - x[k + 1]
  x[k + 1] += Math.min(deep, PULL)
  const g = Math.min(0.9, 0.45 + deep * 30)
  o[k] += (x[k] - o[k]) * g
  o[k + 2] += (x[k + 2] - o[k + 2]) * g
  if (o[k + 1] < x[k + 1]) o[k + 1] = x[k + 1]
}
