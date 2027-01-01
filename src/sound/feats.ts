import type { Mixer } from './mixer.ts'
import { RUNGS } from './make/feats.ts'
import { TIMES } from './slowmo.ts'

const AFTER = 0.09,
  LATER = TIMES.hole + 0.13

const GAP = 0.07

export const rungOf = (count: number): number => {
  const k = Math.max(0, count - 2),
    n = RUNGS.length
  return k < n ? k : n - 2 + (k % 2)
}

export class Feats {
  private rung = -1
  private end = -1
  private held = false
  private last = false
  private moment = false
  private calm = -99
  private free = 0
  private award = false
  private readonly mix: Mixer

  constructor(mix: Mixer) {
    this.mix = mix
  }

  reset(): void {
    this.rung = this.end = -1
    this.award = this.held = this.last = this.moment = false
    this.calm = -99
    this.free = 0
  }

  foremanDown(): void {
    this.award = true
  }

  row(count: number, over: boolean): void {
    if (!over) {
      this.rung = rungOf(count)
      return
    }

    this.rung = -1
    if (count > 2) this.end = count < 5 ? 0 : count < 10 ? 1 : 2
  }

  worth(last: boolean): void {
    this.moment = true
    this.last ||= last
  }

  calmed(): void {
    this.calm = this.mix.now
  }

  tide(): void {
    this.held = true
  }

  frame(shown: boolean): void {
    const { mix } = this,
      t = mix.now,
      after = this.moment && shown ? LATER : AFTER

    if (this.award && !this.last && !this.held) {
      mix.play('foreman.down', null, 0, 1, after)
      this.free = t + after + GAP
    } else if (!this.award && this.rung >= 0 && t + after >= this.free) {
      mix.play(`combo.${this.rung}`, null, 0, 1, after)
      this.free = t + after + GAP
    }

    if (this.end >= 0) mix.play(`combo.end.${this.end}`, null, 0, 1, 0.15)

    if (this.held) mix.play('tide.held', null, t - this.calm < 3 ? -6 : this.last ? 2 : 0, 1, after)
    this.rung = this.end = -1
    this.award = this.held = this.last = this.moment = false
  }
}
