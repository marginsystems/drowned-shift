import type { Fx } from '../contract.ts'
import type { Air } from './air.ts'
import type { Mixer, Strip } from './mixer.ts'

const WHEN = {
  horn: 0.3,
  shore: 0.38,
  wall: 0.46,
  in: 0.64,
  cut: 0.7,
  hall: 0.72,
  dark: 0.68,
  lit: 0.8,
} as const

const LEE = 0.55

const ROLLS = 0.45
const NEVER = 9

const BEHIND = 700

const SOFTER = -6

const QUICK = 0.35

const ease = (k: number, from: number, to: number) => {
  const u = Math.min(1, Math.max(0, (k - from) / (to - from)))
  return 1 - u * u * (3 - 2 * u)
}

export class Opening {
  storm = 0
  dark = 0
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

  strike(late: number): boolean {
    if (this.on && !this.struck) {
      this.struck = true
      this.rolls = this.at + (late + ROLLS) / this.seconds
    }
    return this.on
  }

  reset(): void {
    this.leave(true)
    this.quick = 0
  }

  frame(dt: number, shot: Fx['shot']): void {
    this.quick = Math.max(0, this.quick - dt)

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

    if (k >= this.rolls) {
      this.rolls = NEVER
      this.thunder = mix.play('clap', air.out(60), 3, 1, 0, 9000)
    }
    if (!this.blown && k >= WHEN.horn) {
      this.blown = true
      this.horn = mix.play('horn', air.out(45), SOFTER)
    }

    if (k >= WHEN.shore && k < WHEN.lit) this.quick = Math.max(this.quick, 0.05)
    if (!this.inside && k >= WHEN.cut) {
      this.inside = true
      if (this.horn?.name === 'horn') this.horn.low.frequency.setTargetAtTime(BEHIND, mix.now, 0.05)
    }
  }

  private leave(cut: boolean) {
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
