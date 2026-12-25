// The opening shot of a run, by ear: out in the storm, thunder over the sea, the horn, and with the camera into the hum of the
// hall. The ear itself stays with the player all the time. This only says how far outside it feels, see Air.frame(), and plays
// the two sounds. Any press ends the shot, and then the hall has to be there at once.
import type { Fx } from '../contract.ts'
import type { Air } from './air.ts'
import type { Mixer, Strip } from './mixer.ts'

/** Where in the shot, 0..1. in and hall: the storm closes, dark and lit: the lamps come up. */
export const WHEN = { thunder: .06, horn: .3, in: .62, hall: .9, dark: .85, lit: 1 } as const
/** The horn is this many dB softer than when a tide comes in. */
const SOFTER = -6
/** Seconds in which the beds go over quickly: when the shot begins, and when it ends too early. */
const QUICK = .35
const ease = (k: number, from: number, to: number) => { const u = Math.min(1, Math.max(0, (k - from) / (to - from))); return 1 - u * u * (3 - 2 * u) }

export class Opening {
  /** 1 out in the storm .. 0 in the hall, for the weather and for the lamps. */
  storm = 0; dark = 0
  /** Above 0 while the beds have to be somewhere else at once. */
  quick = 0
  private on = false; private at = 0; private seconds = 1; private thunder: Strip | null = null; private horn: Strip | null = null; private rolled = false; private blown = false
  constructor(private readonly mix: Mixer, private readonly air: Air) {}
  reset() { this.leave(true); this.quick = 0 }
  frame(dt: number, shot: Fx['shot']) {
    this.quick = Math.max(0, this.quick - dt)
    // It is gone in the frame in which its time was up, or somebody has pressed something. fx moves k by the same dt, so this tells the two
    // apart to the frame: whatever had more than this frame left was cut. 1e-4 is half a millisecond, for the rounding.
    if (shot?.kind !== 'opening') { if (this.on) this.leave(this.at + dt / this.seconds < 1 - 1e-4); return }
    if (!this.on) { this.on = true; this.quick = QUICK }
    const { k } = shot, { mix, air } = this; this.at = k; this.seconds = shot.seconds; this.storm = ease(k, WHEN.in, WHEN.hall); this.dark = ease(k, WHEN.dark, WHEN.lit)
    if (!this.rolled && k >= WHEN.thunder) { this.rolled = true; this.thunder = mix.play('thunder', air.out(80), 3, 1, 0, 5200) }
    if (!this.blown && k >= WHEN.horn) { this.blown = true; this.horn = mix.play('horn', air.out(45), SOFTER) }
  }
  private leave(cut: boolean) {
    // At its end the shot leaves the hall as it is, and the horn rings out, but not into the one of the first tide. Broken off, all of it has to go at once.
    if (this.on) { const over = cut ? .2 : 1.4; if (cut) this.quick = QUICK; if (this.thunder?.name === 'thunder') this.mix.stop(this.thunder, over); if (this.horn?.name === 'horn') this.mix.stop(this.horn, over) }
    this.on = this.rolled = this.blown = false; this.thunder = this.horn = null; this.storm = this.dark = 0
  }
}
