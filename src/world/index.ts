// The cannery. layout.ts says where everything is; this file puts it together behind the contract.
import * as THREE from 'three'
import type { Ctx, DoorSpot, Spot, WindowSpot, World } from '../contract.ts'
import { createCollider } from './collide.ts'
import {
  CRATES,
  DOORS,
  PERKS,
  SHOTS,
  START,
  WALL_WEAPONS,
  WATER,
  WINDOWS,
  ZONES,
  zoneOf,
  type Place,
  type V3,
} from './layout.ts'
import { createLook, type Look } from './look.ts'
import { createNav, type Nav } from './nav.ts'
import { lightAll, type Shared } from './shade.ts'

const v = (p: V3) => new THREE.Vector3(...p)
const spot = (p: Place): Spot => ({ id: p.id, zone: p.zone, position: v(p.at), yaw: p.yaw })

export interface CoreWorld extends World {
  dispose(): void
}

export function createWorld(ctx: Ctx): CoreWorld {
  const collider = createCollider()
  let nav: Nav | null = null
  const ways = () => (nav ??= createNav(collider))
  let look: Look | null = null
  const shared: Shared = {},
    waiting: THREE.Object3D[] = [] // what asked for light before there was any
  let level = 0,
    shown = 0

  function apply(now: number) {
    const y = WATER.calm + (WATER.high - WATER.calm) * now
    collider.setWater(y)
  }

  const windows: WindowSpot[] = WINDOWS.map(w => ({
    ...spot(w),
    outside: v(w.outside),
    inside: v(w.inside),
    width: w.width,
    sill: w.sill,
    ...(w.open ? { open: true } : {}),
  }))
  const doors: DoorSpot[] = DOORS.map(d => ({
    ...spot(d),
    cost: d.cost,
    joins: d.joins,
    label: d.label,
    size: { w: d.w, h: d.h },
  }))
  apply(0)
  return {
    async init() {
      // The ways take half a second and need no file, so they are worked out while the files of all parts are on their way.
      ;[look] = await Promise.all([createLook(ctx, shared), new Promise<void>(r => setTimeout(r)).then(ways)])
      for (const o of waiting.splice(0)) lightAll(o, shared, true) // once more, for what has been hung on it since
    },
    reset() {
      for (const d of DOORS) collider.setDoor(d.id, false)
      ways().changed()
      level = shown = 0
      apply(0)
      look?.reset()
    },
    step(dt) {
      if (shown !== level) {
        const by = dt / 14 // a whole tide comes in or runs out in 14 s
        shown = shown < level ? Math.min(level, shown + by) : Math.max(level, shown - by)
        apply(shown)
      }
      look?.step(dt, shown)
    },
    frame(dt, alpha) {
      look?.frame(dt, alpha)
    },
    start: spot(START),
    windows,
    doors,
    wallWeapons: WALL_WEAPONS.map(w => ({ ...spot(w), weapon: w.weapon })),
    perks: PERKS.map(p => ({ ...spot(p), perk: p.perk })),
    crates: CRATES.map(spot),
    shots: SHOTS.map(s => ({ id: s.id, from: v(s.from), to: v(s.to), look: v(s.look), fov: s.fov, tall: s.tall })),
    zones: ZONES.map(({ id, label }) => ({ id, label })),
    zoneAt: p => zoneOf(p.x, p.z),
    ray: collider.ray,
    move: collider.move,
    path: (a, b) => ways().path(a, b),
    setDoor(id, open) {
      if (collider.isOpen(id) !== open) {
        collider.setDoor(id, open)
        nav?.changed()
        look?.setDoor(id, open)
      }
    },
    light(root) {
      lightAll(root, shared)
      if (!look) waiting.push(root)
    },
    get glows() {
      return look?.glows
    },
    setTide(to) {
      level = Math.min(1, Math.max(0, to))
    },
    dispose() {
      look?.dispose()
    },
  }
}
