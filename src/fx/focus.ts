import * as THREE from 'three'
import type { Ctx, Events } from '../contract.ts'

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
  readonly spot: THREE.Vector4
  readonly distance: number
  readonly visibility: number
  ask(moment: Events['moment']): void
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
