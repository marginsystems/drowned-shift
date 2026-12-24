// Stub: does nothing. The owner of this part replaces it. See src/contract.ts.
import type { Ctx, Rules } from '../contract.ts'
export function createRules(_ctx: Ctx): Rules {
  return {
    init: async () => {}, reset() {}, step() {}, frame() {}, tide: 0, phase: 'slack', left: 0, scrip: 500, kills: 0, headshots: 0, perks: new Set(), boards: new Map(), openDoors: new Set(), buffs: new Map(),
    prompt: null, progress: 0, earn() {}, spend: () => false, breakBoard: () => 0,
  }
}
