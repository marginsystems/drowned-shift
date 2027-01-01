import * as THREE from 'three'
import type { Ctx, Spot } from '../../src/contract.ts'
import { createDice } from '../../src/core/random.ts'
import { createWorld } from '../../src/world/index.ts'
import { CRADLE, LOCKER } from '../../src/world/layout.ts'

export const RADIUS = 0.32,
  TALL = 1.8

export const world = createWorld({ scene: new THREE.Scene() } as unknown as Ctx)

export const dice = (seed: number): (() => number) => createDice(seed).random

export const facing = (yaw: number): THREE.Vector3 => new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))

export const length = (way: readonly THREE.Vector3[]): number =>
  way.slice(1).reduce((s, p, i) => s + p.distanceTo(way[i]), 0)

export const told = (at: THREE.Vector3 | readonly number[], digits = 2): string =>
  ('x' in at ? at.toArray() : at).map(v => v.toFixed(digits)).join()

export function openAll(): void {
  for (const d of world.doors) world.setDoor(d.id, true)
}

export function stands(): { id: string; at: THREE.Vector3 }[] {
  const front = (s: Spot, by: number) => ({
    id: s.id,
    at: s.position.clone().addScaledVector(facing(s.yaw), by),
  })
  return [
    { id: 'start', at: world.start.position.clone() },
    ...world.windows
      .filter(w => w.id !== 'slip')
      .flatMap(w => [front(w, 0.6), { id: w.id + ' inside', at: w.inside.clone() }]),
    { id: 'slip inside', at: world.windows.at(-1)!.inside.clone() },
    ...world.wallWeapons.map(w => front(w, 0.6)),
    ...world.perks.map(p => front(p, LOCKER.d / 2 + 0.5)),
    ...world.crates.map(c => front(c, CRADLE.d / 2 + 0.5)),
    ...world.doors.flatMap(d => [front(d, 0.9), front(d, -0.9)]),
  ]
}
