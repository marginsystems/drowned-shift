// In bullet time the picture looks at the one that matters: what is near them on the screen stays sharp, and so does the middle, because
// the player goes on aiming. The rest goes out of focus and a little darker, never so far that somebody who comes from there is missed.
import * as THREE from 'three'
import type { Ctx, Events } from '../contract.ts'

/** Metres: how tall a body is, and where its middle is. Heights of the picture: least and most for the circle round it, how large the sharp part
 *  in the middle is, and over how much it gets soft. back: seconds until the circle is in the middle when the body is behind the player or gone.
 *  dark: how much light the sides lose. pale: how far the colours go to grey. */
export const FOCUS = {
  tall: 1.9,
  middle: 0.95,
  least: 0.1,
  most: 0.6,
  centre: 0.13,
  soft: 0.45,
  back: 0.2,
  dark: 0.25,
  pale: 0.35,
}

export interface Focus {
  /** x, y in heights from the middle of the picture, z the radius, w how far it is on, 0..1. */
  readonly spot: THREE.Vector4
  /** View depth for a safe last kill that stays in first person. */
  readonly distance: number
  /** Fade the finish back into ordinary bullet time at the picture edges. */
  readonly visibility: number
  ask(moment: Events['moment']): void
  /** depth: how deep the slow motion is, 0..1. */
  frame(dt: number, depth: number): void
}
export function createFocus(ctx: Ctx): Focus {
  const spot = new THREE.Vector4(0, 0, FOCUS.least, 0),
    at = new THREE.Vector3(),
    camera = ctx.camera
  let id = -1,
    first = true,
    last = false,
    distance = 0,
    visibility = 0
  /** Where the body is on the screen, or the middle. */
  function find() {
    for (const z of ctx.zombies.list)
      if (z.id === id) {
        camera.updateMatrixWorld()
        at.copy(z.position)
        at.y += FOCUS.middle
        at.applyMatrix4(camera.matrixWorldInverse)
        if (at.z > -0.3) break
        const scale = 1 / (-at.z * 2 * Math.tan((camera.fov * Math.PI) / 360))
        if (last) {
          const edge = 0.5 - Math.max(Math.abs(at.x) / camera.aspect, Math.abs(at.y)) * scale
          visibility = THREE.MathUtils.smoothstep(edge, 0, 0.12)
          if (visibility > 0) distance = -at.z
        }
        at.set(at.x * scale, at.y * scale, Math.min(FOCUS.most, Math.max(FOCUS.least, FOCUS.tall * 0.6 * scale)))
        return true
      }
    at.set(0, 0, FOCUS.least)
    return false
  }
  return {
    spot,
    get distance() {
      return distance
    },
    get visibility() {
      return visibility
    },
    ask(m) {
      id = m.id ?? -1
      first = true
      last = m.kind === 'last' && m.safe
    },
    frame(dt, depth) {
      distance = visibility = 0
      spot.w = depth
      if (depth <= 0) return
      const there = find(),
        k = first ? 1 : 1 - Math.exp(-dt * (there ? 30 : 3 / FOCUS.back))
      first = false
      spot.x += (at.x - spot.x) * k
      spot.y += (at.y - spot.y) * k
      spot.z += (at.z - spot.z) * k
    },
  }
}
