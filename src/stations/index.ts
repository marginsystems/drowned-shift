// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import type { Ctx, Stations } from '../contract.ts'
export function createStations(ctx: Ctx): Stations {
  return { init: async () => {}, reset() {}, step() {}, frame() {}, get crateAt() { return ctx.world.crates[0] ?? ctx.world.start } }
}
