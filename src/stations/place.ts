// Where a station stands. Every station is built with its front to +z, its foot at y 0 and the wall behind it at z 0.
import * as THREE from 'three'
import type { Ctx, Spot, World } from '../contract.ts'
import type { Look } from './materials.ts'

/** One kind of station. step runs with the simulation, frame draws the time t between two steps. */
export interface Station {
  reset(): void
  step(dt: number): void
  /** t is simulation time, dt how much of it passed since the last frame: 0 in a pause. */
  frame(t: number, dt: number): void
}

/** The stations have one real light between them, on the crane. While the crane rests it lends it to whoever asks: dim is 1 for as long as that is, the rest is what the light shall be. It goes out before it is somewhere else. */
export interface Loan {
  dim: number
  power: number
  readonly at: THREE.Vector3
  readonly color: THREE.Color
}
export const loan = (): Loan => ({ dim: 0, power: 0, at: new THREE.Vector3(), color: new THREE.Color() })

const from = new THREE.Vector3(),
  dir = new THREE.Vector3()
/** Unit vector out of the wall, into the room. */
export const facing = (yaw: number, out = new THREE.Vector3()) => out.set(-Math.sin(yaw), 0, -Math.cos(yaw))
/** To the right of somebody who looks at the station, so that it is +x of the model. */
export const along = (yaw: number, out = new THREE.Vector3()) => out.set(-Math.cos(yaw), 0, Math.sin(yaw))

export function anchor(spot: Spot, name: string): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.copy(spot.position)
  g.rotation.y = spot.yaw + Math.PI
  g.updateMatrixWorld()
  return g
}
/** z of the wall in front of which the spot stands, measured where nothing hangs: the spot may be in the middle of the wall. */
export function wallAt(world: World, spot: Spot, x: number, y: number, reach = 1): number {
  const f = facing(spot.yaw, dir)
  along(spot.yaw, from).multiplyScalar(x).add(spot.position).addScaledVector(f, reach)
  from.y = spot.position.y + y
  const hit = world.ray(from, f.negate(), reach * 2)
  return hit ? reach - hit.distance : 0
}
/** How far it is to something solid from a point in the station's own space, or max. */
export function clearance(
  world: World,
  spot: Spot,
  at: readonly [number, number, number],
  way: readonly [number, number, number],
  max: number,
): number {
  const c = Math.cos(spot.yaw + Math.PI),
    s = Math.sin(spot.yaw + Math.PI)
  from.set(at[0] * c + at[2] * s, at[1], -at[0] * s + at[2] * c).add(spot.position)
  dir.set(way[0] * c + way[2] * s, way[1], -way[0] * s + way[2] * c)
  return world.ray(from, dir, max)?.distance ?? max
}
const O = new THREE.Vector3(),
  Y = new THREE.Vector3(0, 1, 0),
  way = new THREE.Vector3(),
  turned = new THREE.Matrix4()
/** Is the camera away from the player's eyes? Then nobody sees what the player has in their hands. */
export const away = (ctx: Ctx): boolean => !!ctx.fx?.shot
/** Where the player's eyes are, and how they look. The camera knows it best, with every nod of the head, but not while it is away. */
export function eyes(ctx: Ctx, at: THREE.Vector3, turn?: THREE.Quaternion): THREE.Vector3 {
  if (!away(ctx)) {
    ctx.camera.getWorldPosition(at)
    if (turn) ctx.camera.getWorldQuaternion(turn)
    return at
  }
  if (turn) turn.setFromRotationMatrix(turned.lookAt(O, ctx.player.look(way), Y))
  return ctx.player.eye(at)
}
/** Puts a station into the scene. Bounce light comes with the root of all of them, once everything is there. */
export function show(look: Look, root: THREE.Object3D) {
  look.root.add(root)
}
