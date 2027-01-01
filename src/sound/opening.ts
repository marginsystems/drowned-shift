// The opening shot of a run, by ear: out in the storm, thunder over the sea, the horn, and with the camera into the hum of the
// hall. The thunder waits for the stroke that world draws. The ear itself stays with the player all the time. This only says how far outside it feels, see Air.frame(), and plays
// the two sounds. Any press ends the shot, and then the hall has to be there at once.
import type { Fx } from '../contract.ts'
import type { Air } from './air.ts'
import type { Mixer, Strip } from './mixer.ts'

/** Where in the shot, 0..1. The camera goes over the sea, from .4 on along the windows, and at .7 it cuts to the floor of the hall (world.shots, docs/MAP.md).
 *  shore and wall: the building comes between. in and hall: the storm closes, a little ahead of the cut. dark and lit: the lamps come up. */
export const WHEN = {
  horn: 0.3,
  shore: 0.38,
  wall: 0.46,
  in: 0.64,
  cut: 0.7,
  hall: 0.72,
  dark: 0.68,
  lit: 0.8,
} as const
/** What is left of the storm along the windows. Over a half, or the room of the ear would change there already: see index.ts. */
const LEE = 0.55
/** Seconds from the stroke over the cannery to its thunder. The camera is close to it. */
export const ROLLS = 0.45
const NEVER = 9
/** Behind a wall the horn has nothing above this (Hz), as in there() of index.ts. */
const BEHIND = 700
/** The horn is this many dB softer than when a tide comes in. */
const SOFTER = -6
/** Seconds in which the beds go over quickly: when the shot begins, and when it ends too early. */
const QUICK = 0.35
const ease = (k: number, from: number, to: number) => {
  const u = Math.min(1, Math.max(0, (k - from) / (to - from)))
  return 1 - u * u * (3 - 2 * u)
}

export class Opening {
  /** 1 out in the storm .. 0 in the hall, for the weather and for the lamps. */
  storm = 0
  dark = 0
  /** Above 0 while the beds have to be somewhere else at once. */
  quick = 0
  private on = false
  private at = 0
  private seconds = 1
  private thunder: Strip | null = null
  private horn: Strip | null = null
  private struck = false
  private rolls = NEVER
  private blown = false
  private inside = false
  private readonly mix: Mixer
  private readonly air: Air
  constructor(mix: Mixer, air: Air) {
    this.mix = mix
    this.air = air
  }
  /** A stroke of lightning during the shot, see `lightning` in the contract. Whether it was one: without the shot it is not for here. */
  strike(late: number) {
    if (this.on && !this.struck) {
      this.struck = true
      this.rolls = this.at + (late + ROLLS) / this.seconds
    }
    return this.on
  }
  reset() {
    this.leave(true)
    this.quick = 0
  }
  frame(dt: number, shot: Fx['shot']) {
    this.quick = Math.max(0, this.quick - dt)
    // It is gone in the frame in which its time was up, or somebody has pressed something. fx moves k by the same dt, so this tells the two
    // apart to the frame: whatever had more than this frame left was cut. 1e-4 is half a millisecond, for the rounding.
    if (shot?.kind !== 'opening') {
      if (this.on) this.leave(this.at + dt / this.seconds < 1 - 1e-4)
      return
    }
    if (!this.on) {
      this.on = true
      this.quick = QUICK
    }
    const { k } = shot,
      { mix, air } = this
    this.at = k
    this.seconds = shot.seconds
    this.storm = (LEE + (1 - LEE) * ease(k, WHEN.shore, WHEN.wall)) * ease(k, WHEN.in, WHEN.hall)
    this.dark = Math.max(1e-6, ease(k, WHEN.dark, WHEN.lit))
    // dark never quite 0: as long as the shot lasts, Air.frame() holds back what the rooms do by themselves.
    if (k >= this.rolls) {
      this.rolls = NEVER
      this.thunder = mix.play('clap', air.out(60), 3, 1, 0, 9000)
    }
    if (!this.blown && k >= WHEN.horn) {
      this.blown = true
      this.horn = mix.play('horn', air.out(45), SOFTER)
    }
    // The beds take their time otherwise, and would be late for both.
    if (k >= WHEN.shore && k < WHEN.lit) this.quick = Math.max(this.quick, 0.05)
    if (!this.inside && k >= WHEN.cut) {
      this.inside = true
      if (this.horn?.name === 'horn') this.horn.low.frequency.setTargetAtTime(BEHIND, mix.now, 0.05)
    }
  }
  private leave(cut: boolean) {
    // At its end the shot leaves the hall as it is, and the horn rings out, but not into the one of the first tide. Broken off, all of it has to go at once.
    if (this.on) {
      const over = cut ? 0.2 : 1.4
      if (cut) this.quick = QUICK
      if (this.thunder?.name === 'clap') this.mix.stop(this.thunder, over)
      if (this.horn?.name === 'horn') this.mix.stop(this.horn, over)
    }
    this.on = this.struck = this.blown = this.inside = false
    this.rolls = NEVER
    this.thunder = this.horn = null
    this.storm = this.dark = 0
  }
}
