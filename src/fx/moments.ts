import type { Events } from '../contract.ts'

export type Kind = Events['moment']['kind']

export const MOMENTS: Record<Kind, { to: number; hold: number }> = {
  combo: { to: 0.3, hold: 1 },
  multi: { to: 0.28, hold: 1.1 },
  close: { to: 0.25, hold: 0.7 },
  last: { to: 0.25, hold: 0.6 },
}

export const TIMES = { in: 0.1, out: 0.35, gap: 12 }

const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}

export interface Moments {
  start(kind: Kind): boolean
  stretch(hold: number, out: number): void
  frame(dt: number): void
  stop(): void
  reset(): void
  readonly scale: number
  readonly depth: number
}

export function createMoments(): Moments {
  const now = { to: 1, end: 0, out: TIMES.out }
  let on = false,
    at = 0,
    since = TIMES.gap,
    depth = 0
  const stop = () => {
    on = false
    depth = 0
  }
  return {
    start(kind) {
      if (since < TIMES.gap) return false
      now.to = MOMENTS[kind].to
      now.end = TIMES.in + MOMENTS[kind].hold
      now.out = TIMES.out
      on = true
      at = since = 0
      return true
    },
    stretch(hold, out) {
      now.end = hold
      now.out = out
    },
    frame(dt) {
      since += dt
      if (!on) return
      at += dt
      depth = at < now.end ? smooth(at / TIMES.in) : 1 - smooth((at - now.end) / now.out)
      if (at >= now.end + now.out) stop()
    },
    stop,
    reset() {
      stop()
      since = TIMES.gap
    },
    get scale() {
      return on ? 1 + (now.to - 1) * depth : 1
    },
    get depth() {
      return depth
    },
  }
}
