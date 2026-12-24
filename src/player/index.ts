// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import * as THREE from 'three'
import type { Ctx, Player } from '../contract.ts'
export function createPlayer(_ctx: Ctx): Player {
  const position = new THREE.Vector3()
  return {
    init: async () => {}, reset() {}, step() {}, frame() {}, position, velocity: new THREE.Vector3(), yaw: 0, pitch: 0, eye: o => o.copy(position).setY(position.y + 1.65), look: o => o.set(0, 0, -1),
    health: 100, maxHealth: 100, alive: true, radius: 0.32, hurt() {}, heal() {}, setPerks() {}, kick() {}, shake() {},
  }
}
