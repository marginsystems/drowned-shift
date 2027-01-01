// Turns the uneven length of drawn frames into whole simulation steps. Hit stop and slow motion only change how much
// simulation time a frame is worth, never the length of a step.
import { STEP } from '../contract.ts'

export const LONGEST = 0.1 // s: after a hitch the game goes on from where it was, it does not catch up
export interface Clock {
  advance(dt: number, stop: number, scale: number, hurry?: boolean): number
  run(dt: number, stop: number, scale: number, hurry: boolean, tick: () => boolean): void
  readonly alpha: number
  reset(): void
}
const pace = (scale: number) => Math.min(Math.max(scale, 0.05), 1)
export function createClock(): Clock {
  let owed = 0,
    frozen = 0,
    deferred = 0
  return {
    /** dt: real seconds since the last frame. stop: hit stop asked for since then. Returns how many steps to take.
     *  hurry: somebody pressed something. In slow motion the next step can be 60 ms away, and a shot must not wait for it.
     *  That step is taken ahead of time and not given away: owed goes below zero, and no other one is before that is made up for. */
    advance(dt, stop, scale, hurry = false) {
      let left = Math.min(Math.max(dt, 0), LONGEST) + deferred
      frozen = Math.max(frozen, stop)
      const used = Math.min(frozen, left)
      frozen -= used
      left -= used
      // Bound the work of this draw without dropping time from the interrupted one.
      const budget = Math.min(left, LONGEST)
      deferred = left - budget
      owed += budget * pace(scale)
      const ahead = hurry && scale < 1 && left > 0 && owed >= 0 && owed < STEP
      const steps = ahead ? 1 : Math.max(0, Math.floor(owed / STEP + 1e-9))
      owed -= steps * STEP
      if (Math.abs(owed) < 1e-9) owed = 0
      return steps
    },
    /** A tick returns false to be drawn immediately. Count the rest of the frame against
     * the incoming hit stop in real seconds, including the fraction between ticks.
     * Keep any negative balance from a press that took a step ahead of time. */
    run(dt, stop, scale, hurry, tick) {
      const steps = this.advance(dt, stop, scale, hurry)
      for (let i = 1; i <= steps; i++) {
        if (tick()) continue
        deferred += ((steps - i) * STEP + Math.max(0, owed)) / pace(scale)
        owed = Math.min(0, owed)
        break
      }
    },
    get alpha() {
      return Math.min(Math.max(owed / STEP, 0), 1)
    },
    reset() {
      owed = frozen = deferred = 0
    },
  }
}
