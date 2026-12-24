// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import type { Ctx, Ui } from '../contract.ts'
export function createUi(_ctx: Ctx): Ui {
  const none = () => {}
  return { init: async () => {}, reset() {}, step() {}, frame() {}, setProgress() {}, show() {}, on: { play: none, resume: none, restart: none, quit: none } }
}
