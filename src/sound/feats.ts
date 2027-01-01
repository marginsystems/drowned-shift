// What the player has earned, by ear: a knock for each kill of a row that climbs, a clear end of it, and the end of a tide.
// Events only note it down. It is played with the next frame, when all that the step had to tell is in: with a freeze frame
// on its way it waits for the hole to be over, or its beginning would fall into it.
import type { Mixer } from './mixer.ts'
import { RUNGS } from './make/feats.ts'
import { TIMES } from './slowmo.ts'

/** Seconds after the kill: when the shot and the mark of it have fallen. With a freeze frame, when the hit after that has. */
const AFTER = 0.09,
  LATER = TIMES.hole + 0.13
/** Two knocks are never closer than this. */
const GAP = 0.07
/** Which knock a row of so many is. It climbs up to the eighth, then goes back and forth between the last two, or it would get shrill. */
export const rungOf = (count: number) => {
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
  /** The next knock may come at this time. */
  private free = 0
  private award = false
  private readonly mix: Mixer
  constructor(mix: Mixer) {
    this.mix = mix
  }
  reset() {
    this.rung = this.end = -1
    this.award = this.held = this.last = this.moment = false
    this.calm = -99
    this.free = 0
  }
  foremanDown() {
    this.award = true
  }
  row(count: number, over: boolean) {
    if (!over) {
      this.rung = rungOf(count)
      return
    }
    // Two in a row happen all the time: an end three seconds later would only be a riddle.
    this.rung = -1
    if (count > 2) this.end = count < 5 ? 0 : count < 10 ? 1 : 2
  }
  /** Rules says that this kill was worth it. last: it was the last one of the tide. */
  worth(last: boolean) {
    this.moment = true
    this.last ||= last
  }
  /** Dead Calm has an end of its own. */
  calmed() {
    this.calm = this.mix.now
  }
  tide() {
    this.held = true
  }
  /** shown: fx makes something of the moment, see SlowMotion. */
  frame(shown: boolean) {
    const { mix } = this,
      t = mix.now,
      after = this.moment && shown ? LATER : AFTER
    // Give the end of a tide its own space. The Foreman's bell takes the place of a combo knock.
    if (this.award && !this.last && !this.held) {
      mix.play('foreman.down', null, 0, 1, after)
      this.free = t + after + GAP
    } else if (!this.award && this.rung >= 0 && t + after >= this.free) {
      mix.play(`combo.${this.rung}`, null, 0, 1, after)
      this.free = t + after + GAP
    }
    // The pay for the row comes at the same time, so the lid falls a little later.
    if (this.end >= 0) mix.play(`combo.end.${this.end}`, null, 0, 1, 0.15)
    // The hull rings for every tide that is held, and runs over into the water.
    if (this.held) mix.play('tide.held', null, t - this.calm < 3 ? -6 : this.last ? 2 : 0, 1, after)
    this.rung = this.end = -1
    this.award = this.held = this.last = this.moment = false
  }
}
