// The weapon is drawn in a 52° lens, in its own slice of the depth buffer.
// Project the sharpened edge through that lens, then test the visible flesh
// beneath each point only as far as the player's outstretched arm can reach.
import { Quaternion, Vector3 } from 'three'
import type { Ctx, ZombieHit } from '../contract.ts'
import { CHOP } from './blades.ts'
import { GUN_FOV } from './rig.ts'
import { facing } from './strokes.ts'

const HALF = Math.tan((GUN_FOV * Math.PI) / 360)
const UP = new Vector3(0, 1, 0)
const SPANS = 16
/** A deep downward swing brings the shoulder lower. Intersect the same
 * screen ray with a sphere around that shoulder. This buys vertical reach
 * at the player's boots without extending the swing across the room. */
export function edgeReach(extension: number, rayY: number, eyeHeight: number) {
  const radius = CHOP.reach * Math.min(1, extension / 0.71)
  const bend = Math.max(0, Math.min(1, (-rayY - 0.45) / 0.45))
  const drop = Math.min(radius * 0.5, Math.max(0, eyeHeight - 1.09)) * bend * bend * (3 - 2 * bend)
  return Math.sqrt(radius * radius - drop * drop * (1 - rayY * rayY)) - drop * rayY
}
/** Heel to toe, in metres from the grip. The slight belly follows cross
 * sections of the SimReady mesh. Neither the spine nor the handle cuts. */
export function bevel(u: number, p: Vector3) {
  const z = 0.048 + 0.182 * u,
    d = z - 0.163
  return p.set(0, -0.1001 + d * d * (d < 0 ? 0.65 : 0.88), -z)
}

export function createEdge(ctx: Ctx) {
  const right = new Vector3(),
    up = new Vector3(),
    ray = new Vector3(),
    turn = new Quaternion()
  const sample = new Vector3(),
    palm = new Vector3(),
    at = new Float64Array(9)
  const spot = new Vector3(),
    anchor = new Vector3(),
    local = new Vector3(),
    inverse = new Quaternion()
  const wallPoint = new Vector3(),
    wallNormal = new Vector3()
  let contact = -1
  return {
    get contact() {
      return contact
    },
    reset() {
      contact = -1
    },
    /** Hold the exact point on the steel against the world hit while the
     * camera finishes its interpolated step and reacts to the impact. */
    seat(pose: Float64Array, weight: number) {
      if (contact < 0 || weight <= 0) return
      const camera = ctx.camera
      local.subVectors(spot, camera.position).applyQuaternion(inverse.copy(camera.quaternion).invert())
      if (local.z > -0.05) return
      const scale = ((anchor.z / local.z) * HALF) / Math.tan((camera.fov * Math.PI) / 360)
      pose[0] += weight * Math.max(-0.04, Math.min(0.04, local.x * scale - anchor.x))
      pose[1] += weight * Math.max(-0.04, Math.min(0.04, local.y * scale - anchor.y))
    },
    /** Subdivide the blade travel, including the first and last fractional
     * ticks. Return immediately while the pooled hit still names this bone. */
    trace(
      eye: Vector3,
      look: Vector3,
      start: number,
      end: number,
      pose: (t: number, out: Float64Array) => void,
      cut: readonly number[],
      checkWall: boolean,
    ): ZombieHit | null {
      right.crossVectors(look, UP).normalize()
      up.crossVectors(right, look)
      const wide = Math.tan((ctx.camera.fov * Math.PI) / 360) / HALF
      const steps = Math.max(1, Math.ceil((end - start) * 360 - 1e-7))
      const extent = HALF * ctx.camera.aspect
      for (let j = 0; j <= steps; j++) {
        const t = start + ((end - start) * j) / steps
        pose(t, at)
        facing(at, turn)
        palm.fromArray(at)
        for (let i = SPANS; i >= 0; i--) {
          bevel(i / SPANS, sample)
            .applyQuaternion(turn)
            .add(palm)
          const depth = -sample.z
          if (depth <= 0 || Math.abs(sample.x) > extent * depth || Math.abs(sample.y) > HALF * depth) continue
          ray
            .copy(look)
            .multiplyScalar(depth)
            .addScaledVector(right, sample.x * wide)
            .addScaledVector(up, sample.y * wide)
            .normalize()
          // The view model is foreshortened. Reach peaks at full extension
          // and falls as the hand draws back. An overlapping silhouette alone cannot score.
          const reach = edgeReach(sample.length(), ray.y, eye.y - ctx.player.position.y)
          const h = ctx.zombies.surfaceRay
            ? ctx.zombies.surfaceRay(eye, ray, reach)
            : ctx.zombies.ray(eye, ray, reach)[0]
          const wall = (h || (checkWall && j === steps)) && ctx.world.ray(eye, ray, h ? h.distance : reach)
          if (wall) {
            if (checkWall && j === steps) {
              ctx.bus.emit('weapon:impact', {
                point: wallPoint.copy(wall.point),
                normal: wallNormal.copy(wall.normal),
                surface: wall.surface,
                weapon: 'cleaver',
              })
              checkWall = false
            }
            continue
          }
          // Ignore a tangent skimming the outside of a rounded hit capsule.
          if (!h || cut.includes(h.id) || h.normal.dot(ray) > -0.12) continue
          contact = t
          spot.copy(h.point)
          anchor.copy(sample)
          return h
        }
      }
      return null
    },
  }
}
