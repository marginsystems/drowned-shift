import * as THREE from 'three'
import type { Ctx, DoorMachine, DoorSpot } from '../contract.ts'
import type { Bits } from './bits.ts'
import { createFrame } from './gate/frame.ts'
import { createLeaf, type Leaf } from './gate/leaf.ts'
import { createMotion, type Motion } from './gate/motion.ts'
import { Parts } from './gate/parts.ts'
import { createSigns, type Signs } from './gate/signs.ts'
import { createWorks } from './gate/works.ts'
import { GATE, STILL } from './machine.ts'
import type { Look } from './materials.ts'

export { letters, slat } from './gate/slat.ts'
export { HUB, piece } from './gate/wheels.ts'

export interface Gate extends Signs, Pick<Motion, 'set'> {
  group: THREE.Object3D
  leaf: Leaf
  machine: DoorMachine
}

export const fits = (ctx: Ctx, d: DoorSpot): boolean =>
  d.id === 'dock-shutter' &&
  Math.abs(d.size.w - GATE.opening.w) < 0.01 &&
  Math.abs(d.size.h - GATE.opening.h) < 0.01 &&
  !!ctx.world

export function createGate(ctx: Ctx, look: Look, bits: Bits, spot: DoorSpot, root: THREE.Group, wall: number): Gate {
  const group = new THREE.Group()
  group.name = 'gate'
  group.position.z = wall
  root.add(group)
  const parts = new Parts(look)
  group.add(createFrame(look, parts))
  const works = createWorks(look, parts, group),
    { now, set } = createMotion(look, parts, works, spot.size.h),
    { heard, falls } = createSigns(ctx, bits, spot.id, group, now),
    leaf = createLeaf(group, now)
  ctx.world.leaf?.(spot.id, leaf)
  return {
    group,
    set,
    heard,
    falls,
    leaf,
    machine: {
      seconds: STILL,
      view: {
        from: group.localToWorld(new THREE.Vector3(-1.25, 0.62, 2.7)),
        look: group.localToWorld(new THREE.Vector3(0.3, 1.5, 0.1)),
        fov: 62,
      },
    },
  }
}
