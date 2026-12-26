// The start of a run: over the water to the cannery, along its lit windows, and through the hall into the eyes of the player. The world knows
// the ways. All of it is before the run: main.ts lets the time go up to 0 meanwhile and takes no step.
import * as THREE from 'three'
import type { Ctx, Fx } from '../contract.ts'
import { upright, type Loan } from './loan.ts'

/** Seconds for each way, in the order of the world. `into`: the end of the last one, where it becomes the player's own view. `ease`: up to there it
 *  goes at an even speed. `focus`: how far the sides are dark and out of focus in the hall, until it opens up in the last `clear` seconds. Without
 *  that the floor and the tables sweep past the eye so close that 42 % of a window of 10 degrees flashes more than three times a second, and 25 %
 *  is the limit. Whoever changes any of this, or the light in the hall, measures again, also with `--size 768x480`:
 *  `node tools/flashes.mjs --only opening`. `weight`: the other two get going and stop in this part of their time each. `last`: a long picture does not take these last seconds with it, see frame(). */
export const OPENING = { ways: [2, 1.5, 1.5], weight: 0.2, into: 0.4, ease: 0.6, focus: 0.6, clear: 0.8, last: 0.1 }

export interface Opening {
  readonly shot: Fx['shot']
  /** How far the sides are out of focus and dark, 0..1. */
  readonly focus: number
  /** How many seconds it takes, or 0 when there is none. */
  begin(): number
  frame(dt: number, pressed: boolean): void
  /** True once after the picture has jumped to another place. */
  cut(): boolean
  stop(): void
  put(): void
}
export function createOpening(ctx: Ctx, loan: Loan): Opening {
  const shot = { kind: 'opening', seconds: 0, k: 0 }, p = new THREE.Vector3(), camera = ctx.camera
  let on = false, t = 0, way = 0, since = 0, jump = false
  const long = (i: number) => OPENING.ways[i] ?? 0, count = () => Math.min(ctx.world.shots?.length ?? 0, OPENING.ways.length)
  /** Even speed, and an end that slows down. */
  const slow = (u: number) => { const e = OPENING.ease, v = 2 / (1 + e); return u < e ? v * u : 1 - v * (1 - u) ** 2 / (2 * (1 - e)) }
  /** Gets going, goes at an even speed, and stops. */
  const glide = (u: number) => { const w = OPENING.weight, v = 1 / (1 - w); return u < w ? v * u * u / (2 * w) : u > 1 - w ? 1 - v * (1 - u) ** 2 / (2 * w) : v * (u - w / 2) }
  return {
    get shot() { return on ? shot : null },
    get focus() { return on && way === count() - 1 ? OPENING.focus * (1 - THREE.MathUtils.smoothstep(t, shot.seconds - OPENING.clear, shot.seconds)) : 0 },
    begin() {
      on = false; if (!ctx.settings.cinematic || !count()) return 0
      t = way = since = shot.k = shot.seconds = 0; for (let i = count(); i--;) shot.seconds += long(i)
      on = jump = true
      return shot.seconds
    },
    frame(dt, pressed) {
      if (!on) return
      // dt is the time that has really gone by. A picture that took long brings it to its end at most, so that the view of the player comes before
      // the run, and the last step is one of a tenth of a second like all others in the game: by that sound tells the end from a press.
      const end = shot.seconds - OPENING.last; t = t < end && t + dt >= shot.seconds ? end : t + dt; shot.k = Math.min(1, t / shot.seconds)
      if (t >= shot.seconds - 1e-6) { on = false; return }
      if (pressed || !ctx.settings.cinematic) { on = false; jump = true; return }
      while (way < count() - 1 && t >= since + long(way)) { since += long(way); way++; jump = true }
    },
    cut() { const was = jump; jump = false; return was },
    stop() { on = false },
    put() {
      if (!on || !loan.take()) return
      const s = ctx.world.shots![way]!, last = way === count() - 1, u = Math.min(1, (t - since) / long(way))
      loan.aim(p.lerpVectors(s.from, s.to, last ? slow(u) : glide(u)), s.look, upright(s.fov, camera.aspect))
      // The end is the view of the player, whatever they have set and whichever way they look.
      const k = last ? THREE.MathUtils.smoothstep(t, shot.seconds - OPENING.into, shot.seconds) : 0
      if (k) { camera.position.lerp(loan.eyes.position, k); camera.quaternion.slerp(loan.eyes.turn, k); camera.fov += (loan.eyes.fov - camera.fov) * k }
      loan.done()
    },
  }
}
