// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import * as THREE from 'three'
import type { Ctx, Weapons } from '../contract.ts'
export function createWeapons(_ctx: Ctx): Weapons {
  return {
    init: async () => {}, reset() {}, step() {}, frame() {}, stats: {}, slots: [null, null], active: 0, aiming: 0, spread: 0.02, reloading: 0,
    give() {}, has: () => false, refill() {}, setPerks() {}, setBusy() {}, model: () => new THREE.Group(),
  }
}
