// What the player looks at and stands near enough to use. Seen from above: every thing is a line on the floor with a front.
import { Vector3 } from 'three'
import type { Ctx, Spot } from '../contract.ts'
import { USE } from './table.ts'

export type Kind = 'weapon' | 'door' | 'perk' | 'crate' | 'board'
export interface Thing<S extends Spot = Spot> {
  kind: Kind
  spot: S
  width: number
  /** The unit vector out of its front, and the one along it. */
  fx: number
  fz: number
  rx: number
  rz: number
  /** The last look at it through world.ray. */
  seenAt: number
  seen: boolean
}

export function thing<S extends Spot>(kind: Kind, spot: S, width: number): Thing<S> {
  const s = Math.sin(spot.yaw),
    c = Math.cos(spot.yaw)
  return { kind, spot, width, fx: -s, fz: -c, rx: c, rz: -s, seenAt: -1, seen: false }
}

const look = new Vector3(),
  eye = new Vector3(),
  dir = new Vector3()

/** The best thing in front of the player that `usable` says yes to, or null. The one from the last step wins a draw. */
export function lookedAt(
  ctx: Ctx,
  things: readonly Thing[],
  usable: (t: Thing) => boolean,
  last: Thing | null,
): Thing | null {
  const at = ctx.player.position
  ctx.player.look(look)
  ctx.player.eye(eye)
  const flat = Math.hypot(look.x, look.z)
  if (flat < 1e-4) return null
  const lx = look.x / flat,
    lz = look.z / flat
  let best: Thing | null = null,
    bestScore = -Infinity
  for (let i = 0; i < things.length; i++) {
    const t = things[i]!,
      p = t.spot.position
    const dx = at.x - p.x,
      dz = at.z - p.z,
      reach = USE.reach[t.kind],
      half = t.width / 2
    if (Math.abs(at.y - p.y) > USE.height || Math.abs(dx) > reach + half || Math.abs(dz) > reach + half) continue
    // The player in the frame of the thing: x along it, y out of its front.
    const x = dx * t.rx + dz * t.rz,
      y = dx * t.fx + dz * t.fz
    if (t.kind !== 'door' && y < -0.2) continue
    const near = Math.hypot(x - clamp(x, half), y)
    if (near > reach) continue
    // The point of it that the look meets, or the end of it that is nearest to that.
    const ax = lx * t.rx + lz * t.rz,
      ay = lx * t.fx + lz * t.fz
    const hitX = clamp(ay * y < 0 ? x - (ax * y) / ay : x, half)
    const tx = hitX - x,
      ty = -y,
      len = Math.hypot(tx, ty)
    const cos = len < 0.25 ? 1 : (tx * ax + ty * ay) / len
    if (cos < USE.cone) continue
    const score = cos - near * 0.25 + (t === last ? 0.05 : 0)
    if (score <= bestScore || !usable(t)) continue
    if (ctx.now - t.seenAt > USE.fresh || t.seenAt > ctx.now) {
      t.seenAt = ctx.now
      dir.set(p.x + t.rx * hitX, p.y + USE.aim, p.z + t.rz * hitX).sub(eye)
      const d = dir.length(),
        hit = d > 0.05 ? ctx.world.ray(eye, dir.divideScalar(d), d) : null
      t.seen = !hit || hit.distance > d - USE.slack
    }
    if (t.seen) {
      best = t
      bestScore = score
    }
  }
  return best
}
const clamp = (v: number, half: number) => Math.max(-half, Math.min(half, v))
