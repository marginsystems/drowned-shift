// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import * as THREE from 'three'
import type { Ctx, World } from '../contract.ts'
const start = { id: 'start', zone: 'packing', position: new THREE.Vector3(), yaw: 0 }
export function createWorld(_ctx: Ctx): World {
  return {
    init: async () => {}, reset() {}, step() {}, frame() {}, start, windows: [], doors: [], wallWeapons: [], perks: [], crates: [], zones: [{ id: 'packing', label: 'Packing floor' }],
    zoneAt: () => 'packing', ray: () => null, move(p, d) { p.add(d); if (p.y < 0) p.y = 0; return { ground: p.y <= 0 ? 'concrete' : null, hitWall: false, hitHead: false } },
    path: (_a, b) => [b.clone()], setDoor() {}, light() {}, setTide() {},
  }
}
