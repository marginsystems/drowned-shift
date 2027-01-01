import { STEP, type Ctx, type Part, type Screen } from '../contract.ts'
import type { CoreInput } from './input.ts'
import { createPilot, type Pilot, type PilotOptions, type PilotReport, type Doing } from './pilot.ts'

interface Inside {
  ctx: Ctx
  parts: [string, Part][]
  input: CoreInput
  start: (seed?: number, open?: boolean) => void
  resume: () => void
  quit: () => void
  step: () => void
  frame: (dt: number, draw?: boolean) => void
  screen: () => Screen
  setRunning: (on: boolean) => void
  lost: () => boolean
}
interface Busy {
  what: string
  since: number
  calls: number
}
interface Report extends PilotReport {
  doing: Doing
  done: boolean
}
interface Hatch extends Inside {
  busy: Busy
  run: (seconds: number, fps?: number) => number
  draw: (dt?: number) => void
  hold: (on?: boolean) => void
  pilot: (on?: boolean, options?: PilotOptions & { seed?: number }) => void
  report: () => Report | null
}
export function openHatch(inside: Inside): Hatch {
  const { input, step, frame, screen } = inside
  let pilot: Pilot | null = null
  const busy: Busy = { what: '', since: 0, calls: 0 }
  for (const [name, p] of inside.parts)
    for (const kind of ['step', 'frame'] as const) {
      const was: (dt: number, alpha: number) => void = p[kind].bind(p),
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
  const hatch: Hatch = {
    ...inside,
    busy,
    start(seed, open = false) {
      inside.start(seed, open)
    },
    run(seconds, fps = 20) {
      const every = Math.max(1, Math.round(1 / STEP / fps))
      let n = 0
      for (const all = Math.round(seconds / STEP); n < all && screen() === 'play'; n++) {
        inside.ctx.fx.takeStop()
        step()
        if (n % every === 0) for (const [, p] of inside.parts) p.frame(every * STEP, 1)
      }
      return n * STEP
    },
    draw(dt = STEP) {
      frame(dt)
    },
    hold(on = true) {
      inside.setRunning(!on)
    },
    pilot(on = true, { help = false, tour = false, seed = 1 } = {}) {
      pilot?.stop()
      pilot = on ? createPilot(inside.ctx, seed, { help, tour }) : null
      input.bot = pilot?.bot ?? null
    },
    report() {
      return pilot && { ...pilot.report, doing: pilot.doing, done: pilot.done }
    },
    input,
  }
  globalThis.__shift = hatch
  return hatch
}

declare global {
  var __shift: Hatch
}
