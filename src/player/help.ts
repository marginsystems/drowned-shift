// Aim help for thumbs: gamepad and touch only, never the mouse. Two small things and no snapping. Over a body the look is slower, and
// while the player moves, the view follows a part of the way that body moves across it.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { clamp } from './spring.ts'

/** Radians round the middle of the view in which it helps, how far it reaches, how much slower and how much of the way. */
const HELP = { wide: 0.075, body: 0.35, reach: 24, slow: 0.45, follow: 0.45, most: 1.2 }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function createHelp(ctx: Ctx) {
  const eye = new THREE.Vector3(),
    to = new THREE.Vector3(),
    dir = new THREE.Vector3()
  let id = -1,
    yaw = 0,
    pitch = 0,
    tick = 0
  const help = {
    /** What the look is multiplied with. */
    slow: 1,
    reset() {
      id = -1
      help.slow = 1
    },
    /** Adds what it follows to `turn`. */
    step(dt: number, turn: { yaw: number; pitch: number }) {
      if (ctx.input.device === 'mouse' || !ctx.player.alive) {
        help.reset()
        return
      }
      ctx.player.eye(eye)
      ctx.player.look(dir)
      const myYaw = Math.atan2(-dir.x, -dir.z),
        myPitch = Math.asin(clamp(dir.y, -1, 1))
      let best = 1e9,
        found = -1,
        bestYaw = 0,
        bestPitch = 0
      for (const z of ctx.zombies.list) {
        if (z.state === 'gone' || z.state === 'dying' || z.state === 'outside') continue
        to.copy(z.position).sub(eye)
        to.y += z.gait === 'crawl' ? 0.35 : 1.25
        const far = to.length()
        if (far > HELP.reach || far < 0.5) continue
        const y = Math.atan2(-to.x, -to.z),
          p = Math.asin(to.y / far),
          off = Math.hypot(wrap(y - myYaw) * Math.cos(p), (p - myPitch) * 0.6)
        if (off < HELP.wide + HELP.body / far && off < best) {
          best = off
          found = z.id
          bestYaw = y
          bestPitch = p
        }
      }
      // Not through walls. Looked up a few times a second, that is enough.
      if (found >= 0 && (found !== id || ++tick % 8 === 0)) {
        const z = ctx.zombies.list.find(o => o.id === found)!
        to.copy(z.position).sub(eye)
        to.y += z.gait === 'crawl' ? 0.35 : 1.25
        const far = to.length()
        if (ctx.world.ray(eye, to.multiplyScalar(1 / far), far - 0.3)) found = -1
      }
      if (found < 0) {
        help.reset()
        return
      }
      const moves = Math.hypot(ctx.input.move.x, ctx.input.move.y) > 0.15
      if (found === id && moves) {
        const most = HELP.most * dt
        turn.yaw += clamp(wrap(bestYaw - yaw) * HELP.follow, -most, most)
        turn.pitch += clamp((bestPitch - pitch) * HELP.follow, -most, most)
      }
      id = found
      yaw = bestYaw
      pitch = bestPitch
      help.slow = HELP.slow + (1 - HELP.slow) * (best / (HELP.wide + 0.02 + HELP.body)) ** 2
      help.slow = clamp(help.slow, HELP.slow, 1)
    },
  }
  return help
}
