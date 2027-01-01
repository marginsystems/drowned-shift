import * as THREE from 'three'
import type { World } from '../../contract.ts'
import { match, travel, type Rig } from '../motion.ts'
import { HEIGHT, RADIUS } from '../tuning.ts'
import { long, wrap } from '../turns.ts'
import type { SimCtx } from './context.ts'
import type { Drowned } from './drowned.ts'
import { PACE, type Playback } from './playback.ts'

export interface Walk {
  turnTo: (z: Drowned, yaw: number, most: number) => number
  walked: (z: Drowned, dt: number) => number
  go: (z: Drowned, ahead: number, dt: number) => ReturnType<World['move']>
  halt: (z: Drowned, dt: number, fade?: number) => boolean
  out: (z: Drowned, dt: number) => number
  shift: (z: Drowned, x: number, w: number, down?: number) => void
  settle: (z: Drowned) => void
}

export const BRAKE = 14

const D = new THREE.Vector3()

export function createWalk(ctx: SimCtx, rig: Rig, playback: Playback): Walk {
  const { clip, play, gaitClip, kept, like, stand } = playback

  function turnTo(z: Drowned, yaw: number, most: number) {
    const d = wrap(yaw - z.yaw)
    z.yaw = wrap(z.yaw + Math.min(most, Math.max(-most, d)))
    return Math.abs(d)
  }

  function walked(z: Drowned, dt: number) {
    return Math.max(0, travel(z.clip, z.at + dt * z.rate) - travel(z.clip, z.at)) * z.size * rig.bodies[z.body].hip
  }

  function go(z: Drowned, ahead: number, dt: number) {
    const s = Math.sin(z.yaw),
      c = Math.cos(z.yaw),
      x = z.position.x,
      w = z.position.z
    z.vy = Math.max(-6, z.vy - 9.8 * dt)
    const impact = z.impact,
      vx = z.pushX + impact.vx,
      vz = z.pushZ + impact.vz
    ahead *= impact.drive
    D.set(-s * ahead + vx * dt, Math.min(z.vy, -1.2) * dt, -c * ahead + vz * dt)
    const px = D.x,
      pz = D.z,
      m = ctx.world.move(z.position, D, RADIUS, HEIGHT)
    if (m.ground) z.vy = 0
    const bx = z.position.x - x - px,
      bz = z.position.z - w - pz,
      back = long(bx, bz, 0)
    if (back > 0.003) {
      z.wall = 0.15
      z.wallX = bx / back
      z.wallZ = bz / back
    }
    z.going = Math.max(0, Math.min(ahead, long(z.position.x - x - vx * dt, z.position.z - w - vz * dt))) / dt
    return m
  }

  function halt(z: Drowned, dt: number, fade = 0.35) {
    if (z.clip.travel > 0.05 && z.clip.loop && z.pace > 0.25 * like(z, z.clip)) {
      z.rate = z.pace -= PACE * like(z, z.clip)
      go(z, walked(z, dt), dt)
      return false
    }
    stand(z, fade)
    go(z, 0, dt)
    return true
  }

  function out(z: Drowned, dt: number) {
    return Math.max(0, z.going - BRAKE * dt) * dt
  }

  function shift(z: Drowned, x: number, w: number, down = 0.01) {
    const n = Math.max(1, Math.ceil(long(x, w) / 0.12))
    for (let i = 0; i < n; i++) ctx.world.move(z.position, D.set(x / n, -down / n, w / n), RADIUS, HEIGHT)
  }

  function settle(z: Drowned) {
    const n = gaitClip(z)
    const a = z.yaw + Math.PI,
      s = Math.sin(a),
      c = Math.cos(a),
      x = z.shown.p[0] * z.size,
      w = z.shown.p[2] * z.size,
      px = z.position.x,
      pz = z.position.z
    shift(z, x * c + w * s, w * c - x * s)
    const dx = z.position.x - px,
      dz = z.position.z - pz
    z.shown.p[0] -= (dx * c - dz * s) / z.size
    z.shown.p[2] -= (dx * s + dz * c) / z.size
    play(z, n, 0.35, match(clip(n), z.shown))
    z.pace = kept(z, z.clip)
  }

  return { turnTo, walked, go, halt, out, shift, settle }
}
