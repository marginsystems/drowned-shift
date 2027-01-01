import * as THREE from 'three'
import { FAN, RADIUS } from '../tuning.ts'
import { long } from '../turns.ts'
import type { SimCtx } from './context.ts'
import { Mode, WAYS, type Drowned } from './drowned.ts'
import type { Roster } from './roster.ts'

export interface Route {
  findWay: (z: Drowned) => void
  lane: (z: Drowned, x: number, w: number, far: number) => number
  inDoor: (z: Drowned) => boolean
}

const V = new THREE.Vector3(),
  D = new THREE.Vector3()

export function createRoute(ctx: SimCtx, { list }: Roster): Route {
  function straight(z: Drowned, dx: number, dz: number, d: number) {
    const sx = (-dz / d) * RADIUS,
      sz = (dx / d) * RADIUS
    D.set(dx / d, 0, dz / d)
    return (
      !ctx.world.ray(V.set(z.position.x + sx, z.position.y + 0.35, z.position.z + sz), D, d) &&
      !ctx.world.ray(V.set(z.position.x - sx, z.position.y + 0.35, z.position.z - sz), D, d) &&
      !ctx.world.ray(V.set(z.position.x, z.position.y + 1.2, z.position.z), D, d)
    )
  }

  function findWay(z: Drowned) {
    const p = ctx.player.position
    z.wayAt = ctx.now + 0.25
    const dx = p.x - z.position.x,
      dz = p.z - z.position.z,
      d = long(dx, dz),
      level = Math.abs(p.y - z.position.y) < 0.6
    z.direct = level && d < 7 && d > 0.01 && straight(z, dx, dz, d)
    z.lane = 0
    z.leg = 0
    if (z.direct) {
      z.way[0] = p.x
      z.way[1] = p.y
      z.way[2] = p.z
      z.ways = 1
      z.left = d
      return
    }
    takePath(z, ctx.world.path(z.position, p))
    if (!z.ways) z.left = d + 30
  }

  function takePath(z: Drowned, pts: readonly THREE.Vector3[]) {
    z.ways = Math.min(WAYS, pts.length)
    let x = z.position.x,
      y = z.position.y,
      w = z.position.z
    z.left = 0
    for (let i = 0; i < z.ways; i++) {
      const q = pts[i]
      z.way[i * 3] = q.x
      z.way[i * 3 + 1] = q.y
      z.way[i * 3 + 2] = q.z
      z.left += long(q.x - x, q.y - y, q.z - w)
      x = q.x
      y = q.y
      w = q.z
    }
  }

  function inDoor(z: Drowned) {
    for (const d of ctx.world.doors)
      if (long(d.position.x - z.position.x, d.position.z - z.position.z) < 1.7) return true
    for (const w of ctx.world.windows) if (long(w.inside.x - z.position.x, w.inside.z - z.position.z) < 1.1) return true
    return false
  }

  function lane(z: Drowned, x: number, w: number, far: number) {
    if (far < 1.4) return 1e-6
    let l =
        (((z.seed * 7919) % 1) * 2 - 1 + FAN.sway * Math.sin(ctx.now * 0.45 + z.seed * 90)) *
        Math.min(FAN.wide / far, FAN.share),
      near = FAN.ahead
    const ix = x / far,
      iz = w / far

    for (const o of list) {
      if (o === z || !o.alive || o.left >= z.left || o.mode < Mode.Chase) continue
      const ox = o.position.x - z.position.x,
        oz = o.position.z - z.position.z,
        along = ox * ix + oz * iz,
        off = oz * ix - ox * iz
      if (along > 0.2 && along < near && Math.abs(off) < FAN.off) {
        near = along
        const past = (off > 0 || (off === 0 && z.mirror) ? -1 : 1) * (FAN.off + 0.15)
        l = Math.max(-FAN.turn, Math.min(FAN.turn, (off + past) / Math.max(0.5, along)))
      }
      if (near < 0.3) break
    }
    for (let k = 0; k < 2; k++, l *= 0.4) {
      const tx = x - w * l,
        tz = w + x * l,
        d = long(tx, tz),
        side = Math.sign(l) * RADIUS
      D.set(tx / d, 0, tz / d)
      V.set(z.position.x - D.z * side, z.position.y + 0.35, z.position.z + D.x * side)
      if (!ctx.world.ray(V, D, Math.min(d, 3) + RADIUS)) return l
    }
    return 1e-6
  }

  return { findWay, lane, inDoor }
}
