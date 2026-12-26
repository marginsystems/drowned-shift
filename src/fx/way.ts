// What every shot from outside keeps to: the camera goes through no wall, has some room round it, and never looks at where the player stands.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'

const RAD = Math.PI / 180, ROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const
/** The place of the player stays so many degrees outside the picture: there is no body to be seen. */
export const MARGIN = 10

export interface Way {
  /** The way to a point is free, but for the last bit in front of it. */
  clear(from: THREE.Vector3, to: THREE.Vector3, less?: number): boolean
  /** Nothing is nearer than `far` on any side. */
  room(at: THREE.Vector3, far: number): boolean
  /** The place of the player is not in the picture that is taken from `at` towards `aim`. */
  alone(at: THREE.Vector3, aim: THREE.Vector3, fov: number): boolean
}
export function createWay(ctx: Ctx): Way {
  const way = new THREE.Vector3(), side = new THREE.Vector3()
  return {
    clear(from, to, less = 0) { way.subVectors(to, from); const far = way.length() - less; return far <= 1e-3 || !ctx.world.ray(from, way.normalize(), far) },
    room(at, far) { for (const [x, y, z] of ROUND) if (ctx.world.ray(at, side.set(x, y, z), far)) return false; return true },
    alone(at, aim, fov) {
      const { x, y, z } = ctx.player.position, half = Math.tan(fov * RAD / 2), wide = Math.atan(half * Math.max(1, ctx.camera.aspect)) + MARGIN * RAD
      way.subVectors(aim, at).normalize(); side.set(x - at.x, y + 1 - at.y, z - at.z).normalize()
      return way.dot(side) <= Math.cos(wide)
    },
  }
}
