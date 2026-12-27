// Turns the uneven length of drawn frames into whole simulation steps. Hit stop and slow motion only change how much
// simulation time a frame is worth, never the length of a step.
import { STEP } from '../contract.ts'

export const LONGEST = 0.1 // s: after a hitch the game goes on from where it was, it does not catch up
export interface Clock { advance(dt: number, stop: number, scale: number, hurry?: boolean): number; readonly alpha: number; reset(): void }
export function createClock(): Clock {
  let owed = 0, frozen = 0
  return {
    /** dt: real seconds since the last frame. stop: hit stop asked for since then. Returns how many steps to take.
     *  hurry: somebody pressed something. In slow motion the next step can be 60 ms away, and a shot must not wait for it.
     *  That step is taken ahead of time and not given away: owed goes below zero, and no other one is before that is made up for. */
    advance(dt, stop, scale, hurry = false) {
      let left = Math.min(Math.max(dt, 0), LONGEST)
      frozen = Math.max(frozen, stop)
      const used = Math.min(frozen, left)
      frozen -= used; left -= used
      owed += left * Math.min(Math.max(scale, 0.05), 1)
      const ahead = hurry && scale < 1 && left > 0 && owed >= 0 && owed < STEP
      const steps = ahead ? 1 : Math.max(0, Math.floor(owed / STEP + 1e-9))
      owed -= steps * STEP
      if (Math.abs(owed) < 1e-9) owed = 0
      return steps
    },
    get alpha() { return Math.min(Math.max(owed / STEP, 0), 1) },
    reset() { owed = frozen = 0 },
  }
}
