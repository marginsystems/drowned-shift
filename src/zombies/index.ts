// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import type { Ctx, Zombies } from '../contract.ts'
export function createZombies(_ctx: Ctx): Zombies {
  return { init: async () => {}, reset() {}, step() {}, frame() {}, max: 24, alive: 0, list: [], spawn: () => null, ray: () => [], near: () => [], damage() {}, blast() {}, killAll() {} }
}
