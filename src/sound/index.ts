// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import type { Ctx, Sound } from '../contract.ts'
export function createSound(_ctx: Ctx): Sound {
  return { init: async () => {}, reset() {}, step() {}, frame() {}, wake() {}, setVolume() {} }
}
