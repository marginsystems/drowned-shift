// A way in for checks and for trying things out: window.__shift. Only in dev, or with ?check in the address.
import { STEP, type Ctx, type Part, type Screen } from '../contract.ts'
import type { CoreInput } from './input.ts'

interface Inside {
  ctx: Ctx; parts: [string, Part][]; input: CoreInput
  start(seed?: number): void; resume(): void; quit(): void
  step(): void; frame(dt: number, draw?: boolean): void
  screen(): Screen; setRunning(on: boolean): void
}
export function openHatch(inside: Inside) {
  const { input, step, frame, screen } = inside
  const hatch = {
    ...inside,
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
    draw(dt = STEP) { frame(dt) },
    /** Holds the loop still, so that only run() and draw() move the game. */
    hold(on = true) { inside.setRunning(!on) },
    input,
  }
  ;(window as unknown as { __shift: typeof hatch }).__shift = hatch
}
export type Hatch = Parameters<typeof openHatch>[0]
