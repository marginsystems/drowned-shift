// The cannery. layout.ts says where everything is; this file puts it together behind the contract.
import * as THREE from 'three'
import type { Ctx, DoorSpot, Spot, WindowSpot, World } from '../contract.ts'
import { createCollider } from './collide.ts'
import { greybox } from './greybox.ts'
import { CRATES, DOORS, PERKS, START, WALL_WEAPONS, WATER, WINDOWS, ZONES, zoneOf, type Place, type V3 } from './layout.ts'
import { createNav, type Nav } from './nav.ts'

const v = (p: V3) => new THREE.Vector3(...p)
const spot = (p: Place): Spot => ({ id: p.id, zone: p.zone, position: v(p.at), yaw: p.yaw })

export function createWorld(ctx: Ctx): World {
  const collider = createCollider()
  let nav: Nav | null = null
  const ways = () => (nav ??= createNav(collider))
  const group = new THREE.Group(); group.name = 'world'
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c1f26, roughness: 0.25, metalness: 0.1 }))
  let level = 0, shown = 0

  function build() {
    group.add(greybox(), sea)
    const lamp = (x: number, y: number, z: number, color: number, power: number, reach: number) => { const l = new THREE.PointLight(color, power, reach, 1.6); l.position.set(x, y, z); group.add(l) }
    group.add(new THREE.HemisphereLight(0x5f7c8c, 0x1d1a18, 1.1))
    const moon = new THREE.DirectionalLight(0x9fc0d8, 0.9); moon.position.set(-14, 24, -30); group.add(moon)
    lamp(-16, 4.2, -6, 0xffd9a0, 30, 16); lamp(-6, 4.2, -6, 0xffd9a0, 30, 16)
    lamp(-13, 3, 9.7, 0x7fc4ff, 26, 18)
    lamp(7.9, 1.2, 15, 0xff7a2a, 30, 14); lamp(13.4, 1.2, 15, 0xff7a2a, 30, 14); lamp(0, 5, 10, 0xffa45c, 24, 14)
    lamp(17, 5.5, -7, 0xcfe6e0, 34, 20); lamp(7, 5.5, 1, 0xffd9a0, 30, 16)
    ctx.scene.add(group)
    ctx.scene.fog = new THREE.FogExp2(0x0a1216, 0.018)
  }
  function apply(now: number) { const y = WATER.calm + (WATER.high - WATER.calm) * now; collider.setWater(y); sea.position.y = y }

  const windows: WindowSpot[] = WINDOWS.map(w => ({ ...spot(w), outside: v(w.outside), inside: v(w.inside), width: w.width, sill: w.sill, ...(w.open ? { open: true } : {}) }))
  const doors: DoorSpot[] = DOORS.map(d => ({ ...spot(d), cost: d.cost, joins: d.joins, label: d.label, size: { w: d.w, h: d.h } }))
  apply(0)
  return {
    async init() { build(); ways() },
    reset() { for (const d of DOORS) collider.setDoor(d.id, false); ways().changed(); level = shown = 0; apply(0) },
    step(dt) {
      if (shown === level) return
      const by = dt / 14 // a whole tide comes in or runs out in 14 s
      shown = shown < level ? Math.min(level, shown + by) : Math.max(level, shown - by); apply(shown)
    },
    frame() {},
    start: spot(START), windows, doors,
    wallWeapons: WALL_WEAPONS.map(w => ({ ...spot(w), weapon: w.weapon })),
    perks: PERKS.map(p => ({ ...spot(p), perk: p.perk })),
    crates: CRATES.map(spot),
    zones: ZONES.map(({ id, label }) => ({ id, label })),
    zoneAt: p => zoneOf(p.x, p.z),
    ray: collider.ray,
    move: collider.move,
    path: (a, b) => ways().path(a, b),
    setDoor(id, open) { if (collider.isOpen(id) !== open) { collider.setDoor(id, open); nav?.changed() } },
    light() {},
    setTide(to) { level = Math.min(1, Math.max(0, to)) },
  }
}
