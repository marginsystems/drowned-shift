// Turns the uneven length of drawn frames into whole simulation steps. Hit stop and slow motion only change how much
// simulation time a frame is worth, never the length of a step.
import { STEP } from '../contract.ts'

export const LONGEST = 0.1 // s: after a hitch the game goes on from where it was, it does not catch up
export interface Clock { advance(dt: number, stop: number, scale: number): number; readonly alpha: number; reset(): void }
export function createClock(): Clock {
  let owed = 0, frozen = 0
  return {
    /** dt: real seconds since the last frame. stop: hit stop asked for since then. Returns how many steps to take. */
    advance(dt, stop, scale) {
      let left = Math.min(Math.max(dt, 0), LONGEST)
      frozen = Math.max(frozen, stop)
      const used = Math.min(frozen, left)
      frozen -= used; left -= used
      owed += left * Math.min(Math.max(scale, 0.05), 1)
      const steps = Math.floor(owed / STEP + 1e-9)
      owed = Math.max(0, owed - steps * STEP)
      return steps
    },
    get alpha() { return Math.min(owed / STEP, 1) },
    reset() { owed = frozen = 0 },
  }
}
