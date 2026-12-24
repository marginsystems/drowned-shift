// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import type { Ctx, Fx } from '../contract.ts'
export function createFx(ctx: Ctx): Fx {
  let stop = 0
  return { init: async () => {}, reset() {}, step() {}, frame() {}, render() { ctx.renderer.render(ctx.scene, ctx.camera) }, resize() {}, hitStop(s) { stop = Math.max(stop, s) }, takeStop() { const s = stop; stop = 0; return s }, timeScale: 1 }
}
