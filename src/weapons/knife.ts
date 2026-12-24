// The gutting knife: a short lunge at a body in reach, a cut, and back to the gun.
import * as THREE from 'three'
import type { Ctx, ZombieHit } from '../contract.ts'
import type { Body } from '../player/index.ts'
import { clamp } from '../player/spring.ts'
import type { Shot } from './shot.ts'
import { KNIFE as K } from './table.ts'

export function createKnife(ctx: Ctx, shot: Shot) {
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), to = new THREE.Vector3()
  // Negative: not in use.
  let t = -1, cut = false, side = 1

  function strike(b: Body) {
    b.eye(eye); b.look(dir)
    const wall = ctx.world.ray(eye, dir, K.reach + 0.3), hits = ctx.zombies.near(eye, dir, K.reach, K.wide)
    let best: ZombieHit | null = null
    for (const h of hits) if ((!wall || h.distance < wall.distance + 0.3) && (!best || h.distance < best.distance)) best = h
    if (best) { ctx.zombies.damage(best, K.damage, { weapon: 'knife', dir: shot.ring().copy(dir), push: K.push, by: 'melee' }); b.kick(-0.012, 0.012 * side); b.shake(0.007, 0.14) }
    else if (wall && wall.distance < 1.3) { ctx.bus.emit('weapon:impact', { point: shot.ring().copy(wall.point), normal: shot.ring().copy(wall.normal), surface: wall.surface, weapon: 'knife' }); b.shake(0.005, 0.1) }
    ctx.bus.emit('melee', { hit: !!best })
  }
  return {
    get time() { return t },
    get side() { return side },
    reset() { t = -1; cut = false },
    /** @returns whether it was free to cut. */
    start(b: Body): boolean {
      if (t >= 0 && t < K.ready) return false
      t = 0; cut = false; side = -side
      b.eye(eye); b.look(dir)
      const near = ctx.zombies.near(eye, dir, K.find, K.cone)[0]
      b.steady(K.all)
      if (near) {
        // Up to arm's length and no closer, on the floor, and never against a wall that stands between.
        to.subVectors(near.point, eye).setY(0); const far = to.length(), way = clamp(far - K.keep, 0, K.lunge)
        if (way > 0.02 && !ctx.world.ray(eye, dir, Math.min(far, near.distance))) { to.multiplyScalar(way / K.dash / far); b.dash(to.x, to.z, K.dash) }
      }
      return true
    },
    step(dt: number, b: Body) {
      if (t < 0) return
      t += dt
      if (!cut && t >= K.hit) { cut = true; strike(b) }
      if (t >= K.all) t = -1
    },
  }
}
