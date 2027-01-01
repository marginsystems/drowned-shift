// A way in for checks and for trying things out: window.__shift. Only in dev, or with ?check in the address.
import { STEP, type Ctx, type Part, type Screen } from '../contract.ts'
import type { CoreInput } from './input.ts'
import { createPilot, type Pilot } from './pilot.ts'

interface Inside {
  ctx: Ctx
  parts: [string, Part][]
  input: CoreInput
  start(seed?: number, open?: boolean): void
  resume(): void
  quit(): void
  step(): void
  frame(dt: number, draw?: boolean): void
  screen(): Screen
  setRunning(on: boolean): void
  /** The graphics card is gone, or not all is back on it. */
  lost(): boolean
}
export function openHatch(inside: Inside) {
  const { input, step, frame, screen } = inside
  let pilot: Pilot | null = null
  // Which part is at work and since when, so that a call that never comes back has a name. See guard() in tools/browser.ts.
  const busy = { what: '', since: 0, calls: 0 }
  for (const [name, p] of inside.parts)
    for (const kind of ['step', 'frame'] as const) {
      const was = p[kind].bind(p) as (dt: number, alpha: number) => void,
        what = `${name}.${kind}`
      p[kind] = (dt: number, alpha?: number) => {
        busy.since = performance.now()
        busy.what = what
        try {
          was(dt, alpha!)
        } finally {
          busy.what = ''
          busy.calls++
        }
      }
    }
  const hatch = {
    ...inside,
    busy,
    /** open: with the opening shot, which takes 5 s of pictures before the first step. */
    start(seed?: number, open = false) {
      inside.start(seed, open)
    },
    /** Plays `seconds` of the game at once, without drawing. frame() still runs, `fps` times per game second. */
    run(seconds: number, fps = 20): number {
      const every = Math.max(1, Math.round(1 / STEP / fps))
      let n = 0
      for (const all = Math.round(seconds / STEP); n < all && screen() === 'play'; n++) {
        inside.ctx.fx.takeStop()
        step()
        if (n % every === 0) for (const [, p] of inside.parts) p.frame(every * STEP, 1)
      }
      return n * STEP
    },
    /** Draws one picture of how things stand. */
    draw(dt = STEP) {
      frame(dt)
    },
    /** Holds the loop still, so that only run() and draw() move the game. */
    hold(on = true) {
      inside.setRunning(!on)
    },
    /** Lets the game play itself, or gives the keys back. After start(). See pilot.ts for help and tour. */
    pilot(on = true, { help = false, tour = false, seed = 1 } = {}) {
      pilot?.stop()
      pilot = on ? createPilot(inside.ctx, seed, { help, tour }) : null
      input.bot = pilot?.bot ?? null
    },
    /** What the pilot has seen, and what it is doing. */
    report() {
      return pilot && { ...pilot.report, doing: pilot.doing, done: pilot.done }
    },
    input,
  }
  globalThis.__shift = hatch
  return hatch
}
export type Hatch = Parameters<typeof openHatch>[0]
export type Shift = ReturnType<typeof openHatch>

declare global {
  /** Only there in dev, or with ?check in the address. */
  var __shift: Shift
}
