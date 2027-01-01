import type { Ctx } from '../contract.ts'

interface Age {
  readonly now: number
  step(dt: number): void
  reset(): void
}
export const ageOf = (tide: number): number => Math.min(1, Math.max(0, (tide - 1) / 9))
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
