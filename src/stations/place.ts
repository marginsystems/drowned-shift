import * as THREE from 'three'
import type { Ctx, Spot, World } from '../contract.ts'
import type { Look } from './materials.ts'

export interface Station {
  reset(): void
  step(dt: number): void

  frame(t: number, dt: number): void
}

export interface Loan {
  dim: number
  power: number
  readonly at: THREE.Vector3
  readonly color: THREE.Color
}
export const loan = (): Loan => ({ dim: 0, power: 0, at: new THREE.Vector3(), color: new THREE.Color() })

const from = new THREE.Vector3(),
  dir = new THREE.Vector3()

export const facing = (yaw: number, out = new THREE.Vector3()): THREE.Vector3 =>
  out.set(-Math.sin(yaw), 0, -Math.cos(yaw))

const along = (yaw: number, out = new THREE.Vector3()) => out.set(-Math.cos(yaw), 0, Math.sin(yaw))

export function anchor(spot: Spot, name: string): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.copy(spot.position)
  g.rotation.y = spot.yaw + Math.PI
  g.updateMatrixWorld()
  return g
}

export function wallAt(world: World, spot: Spot, x: number, y: number, reach = 1): number {
  const f = facing(spot.yaw, dir)
  along(spot.yaw, from).multiplyScalar(x).add(spot.position).addScaledVector(f, reach)
  from.y = spot.position.y + y
  const hit = world.ray(from, f.negate(), reach * 2)
  return hit ? reach - hit.distance : 0
}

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

export const away = (ctx: Ctx): boolean => !!ctx.fx?.shot

export function eyes(ctx: Ctx, at: THREE.Vector3, turn?: THREE.Quaternion): THREE.Vector3 {
  if (!away(ctx)) {
    ctx.camera.getWorldPosition(at)
    if (turn) ctx.camera.getWorldQuaternion(turn)
    return at
  }
  if (turn) turn.setFromRotationMatrix(turned.lookAt(O, ctx.player.look(way), Y))
  return ctx.player.eye(at)
}

export function show(look: Look, root: THREE.Object3D): void {
  look.root.add(root)
}
