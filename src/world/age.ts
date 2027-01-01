// How long the night has been. The sea goes and comes, but what it does to the house stays: each tide leaves it wetter, darker and more broken than the one before.
import type { Ctx } from '../contract.ts'

export interface Age {
  /** 0 before the first tide, 1 from the tenth on. It never goes back in a run. */
  readonly now: number
  step(dt: number): void
  reset(): void
}
/** What the tenth tide is to the first. A trace or a leak that comes with a tide comes at this. */
export const ageOf = (tide: number) => Math.min(1, Math.max(0, (tide - 1) / 9))
/** So long the house takes to get from one to the next, in seconds: it happens while the current fails and everybody looks at the windows. */
const TAKES = 10

export function createAge(ctx: Pick<Ctx, 'bus'>): Age {
  let now = 0,
    to = 0,
    by = 0
  ctx.bus?.on('tide:start', ({ tide }) => {
    const next = ageOf(tide)
    if (next > to) {
      to = next
      by = (to - now) / TAKES
    }
  })
  return {
    get now() {
      return now
    },
    step(dt) {
      if (now < to) now = Math.min(to, now + by * dt)
    },
    reset() {
      now = to = by = 0
    },
  }
}
