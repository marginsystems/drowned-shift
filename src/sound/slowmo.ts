// Slow motion by ear. The world is pulled down in pitch and closes up, a heart and water stay, and when the time scale
// rises again it opens, just before full speed is back. A freeze frame is a hole in the sound, with the hit after it.
// It follows what the picture does, fx.timeScale and a ctx.now that stands still, and knows no setting: with the slow
// motion off the time scale stays at 1, and nothing of this is heard.
import type { Air } from './air.ts'
import type { Crowd } from './crowd.ts'
import type { Mixer, Strip } from './mixer.ts'

/** How far the world is pulled down, more than half an octave. The time scale itself, a third, would only leave rumble. */
export const DEEP = 0.58
/** How far the filter of the ear is shut, on the scale of index.ts: about 1100 Hz. The voices of the drowned are still below that. */
export const SHUT = 0.735
/** Seconds: to go in and to open (as in setTargetAtTime), the longest hole, and how long after a moment fx may take to show it. */
export const TIMES = { in: 0.035, out: 0.08, open: 0.3, hole: 0.13, wait: 0.25 } as const
/** What steps back meanwhile, in dB. The drowned hardly do: the player is still in the fight and has to hear who comes. */
const BACK = [
  ['place', 9],
  ['world', 5],
  ['gun', 4],
  ['mark', 4],
  ['dead', 2],
] as const
/** The time scale has turned round when it has moved this far the other way. */
const TURN = 0.04
/** So near to full speed the ear is open, whatever the way back looks like. */
const NEAR = 0.9
/** Seconds until full speed, when a part d of the way back has taken t. fx goes x * x * (3 - 2 * x); this asks which x that was. */
const rest = (d: number, t: number) =>
  t * (1 / Math.max(1e-3, 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, d)) / 3)) - 1)

export class SlowMotion {
  /** The world is slow. */
  deep = false
  /** 0 open .. SHUT, for the filter of the ear. */
  shut = 0
  /** Lowest time scale while it is slow, highest while it is not. */
  private edge = 1
  /** Seconds since the time scale was last at that lowest. */
  private rising = 0
  /** The time scale of the frame before. */
  private before = 1
  /** Seconds in which a moment may still be shown. fresh: it came with the steps of this very frame. */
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

  /** Rules says that something was worth it. Whether it is shown, the time scale tells: see hit(). */
  moment() {
    this.waits = TIMES.wait
    this.fresh = true
  }
  /** One has just come, and it is shown: a hole may follow, or is there already. */
  get shown() {
    return this.waits > 0
  }
  reset() {
    this.waits = this.held = this.shut = 0
    this.fresh = false
    this.edge = this.before = 1
    this.was = -1
    this.open(false)
    this.mix.hole.gain.setTargetAtTime(1, this.mix.now, 0.004)
  }

  /** dt in real seconds. now is the time of the simulation, scale the one of fx. fights: the player is up and in play.
   *  tide: it is on, and so is the music that climbs with it, which steps back like the rest. In slack water that music is silent already, and what
   *  is left on its bus are the sounds that tell of a tide. The slow motion there is the one for its end, so they keep their level. */
  frame(dt: number, now: number, scale: number, fights: boolean, tide: boolean) {
    const stands = now === this.was
    this.was = now
    if (this.deep) {
      if (scale <= this.edge + 0.002) {
        this.edge = Math.min(this.edge, scale)
        this.rising = 0
      } else this.rising += dt
      // A shot from outside comes back slowly. The ear opens with the end of the way, not at its beginning.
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
    // The ear shuts for one who is down as well, only the heart and the water are for the living.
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
  /** The picture stands for a moment that is shown: so does the sound. With the first step after that comes the hit. */
  private hit(dt: number, stands: boolean, falls: boolean) {
    // fx begins in the frame of the event, before this part has its turn. If the time does not get slower with that very frame, it has refused
    // the moment, and nothing may be made of it: in a slow motion that is on already the clock stands still for two frames out of three.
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
