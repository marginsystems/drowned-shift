import type { Air } from './air.ts'
import type { Crowd } from './crowd.ts'
import type { Mixer, Strip } from './mixer.ts'

export const DEEP = 0.58

export const SHUT = 0.735

export const TIMES = { in: 0.035, out: 0.08, open: 0.3, hole: 0.13, wait: 0.25 } as const

const BACK = [
  ['place', 9],
  ['world', 5],
  ['gun', 4],
  ['mark', 4],
  ['dead', 2],
] as const

const TURN = 0.04

const NEAR = 0.9

const rest = (d: number, t: number) =>
  t * (1 / Math.max(1e-3, 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, d)) / 3)) - 1)

export class SlowMotion {
  deep = false
  shut = 0
  private edge = 1
  private rising = 0
  private before = 1
  private waits = 0
  private fresh = false
  private held = 0
  private was = -1
  private again = 0
  private water: Strip | null = null
  private readonly mix: Mixer
  private readonly crowd: Crowd
  private readonly air: Air

  constructor(mix: Mixer, crowd: Crowd, air: Air) {
    this.mix = mix
    this.crowd = crowd
    this.air = air
  }

  moment(): void {
    this.waits = TIMES.wait
    this.fresh = true
  }

  get shown(): boolean {
    return this.waits > 0
  }

  reset(): void {
    this.waits = this.held = this.shut = 0
    this.fresh = false
    this.edge = this.before = 1
    this.was = -1
    this.open(false)
    this.mix.hole.gain.setTargetAtTime(1, this.mix.now, 0.004)
  }

  frame(dt: number, now: number, scale: number, fights: boolean, tide: boolean): void {
    const stands = now === this.was
    this.was = now
    if (this.deep) {
      if (scale <= this.edge + 0.002) {
        this.edge = Math.min(this.edge, scale)
        this.rising = 0
      } else this.rising += dt

      if (
        scale >= 1 ||
        (scale > this.edge + TURN &&
          (scale >= NEAR || rest((scale - this.edge) / (1 - this.edge), this.rising) <= TIMES.open))
      ) {
        this.open(fights)
        this.edge = scale
      }
    } else {
      this.edge = Math.max(this.edge, scale)
      if (scale < this.edge - TURN) {
        this.close()
        this.edge = scale
      }
    }
    if (this.waits > 0) this.hit(dt, stands, scale < this.before)
    this.before = scale

    this.shut = this.deep ? SHUT : Math.max(0, this.shut - (dt * SHUT) / TIMES.open)
    if (this.deep && fights) {
      if (!this.water && !this.held) this.water = this.mix.play('slow.water')
      if ((this.again -= dt) <= 0) {
        this.again = 0.1
        for (const [id, by] of BACK) this.mix.duck(id, by, 0.15, 0.1)
        if (tide) this.mix.duck('music', 9, 0.15, 0.2)
      }
    } else this.dry()
  }

  private hit(dt: number, stands: boolean, falls: boolean) {
    if (this.fresh) {
      this.fresh = false
      if (!falls) this.waits = 0
      return
    }
    const { gain } = this.mix.hole,
      t = this.mix.now
    if (this.deep && stands && this.held < TIMES.hole) {
      if (!this.held) {
        gain.cancelScheduledValues(t)
        gain.setTargetAtTime(0, t, 0.002)
      }
      this.held += dt
      return
    }
    if (this.deep || this.held) {
      gain.cancelScheduledValues(t)
      gain.setTargetAtTime(1, t, 0.003)
      this.mix.play('slow.shot')
      this.waits = this.held = 0
    } else this.waits -= dt
  }

  private close() {
    this.deep = true
    this.again = this.rising = 0
    this.turn(DEEP, TIMES.in)
  }

  private open(heard: boolean) {
    if (!this.deep) return
    this.deep = false
    this.turn(1, TIMES.out)
    this.dry()
    if (heard) this.mix.play('slow.back')
  }

  private dry() {
    if (this.water?.name === 'slow.water') this.mix.stop(this.water, 0.4)
    this.water = null
  }

  private turn(k: number, tau: number) {
    const was = this.mix.slow
    this.mix.tape(k, tau)
    this.crowd.tape(k, was, tau)
    this.air.tape(k, tau)
  }
}
