// The drowned at the planks, by ear: fingers that close round the wood, and a creak with every heave, worse from one to the next. Nothing is
// guessed. The stations say where each hand lies, and the hand moves with the plank, so its speed is the heave (see PULL in stations/boards.ts).
import type { Ctx } from '../contract.ts'
import type { Place } from './mixer.ts'

/** speed: metres a second at which the wood gives. again: seconds from one heave to the next, at least. bad: how far off the wall a plank has been, in metres, when it squeals and when it splits. */
export const HEAVE = { speed: 0.4, again: 0.25, bad: [0.04, 0.125] } as const
/** The second hand is so much softer, in dB. Further off than FAR, in metres, nobody hears any of it. */
const SECOND = -4,
  FAR = 16,
  MOST = 32
/** One that stands at a window. has: which hands hold, one bit each. was, from: where each of them was a step ago, and where it took hold. off: how far the plank has been from there. */
interface Hold {
  id: number
  seen: number
  has: number
  was: Float64Array
  from: Float64Array
  off: number
  since: number
  over: boolean
}
interface Turn {
  x: number
  y: number
  z: number
  w: number
}
/** How long a way is without what goes along the plank: a hand slides on the wood as well, to make room for the other one. */
function across(x: number, y: number, z: number, q: Turn) {
  const l = x * (1 - 2 * (q.y * q.y + q.z * q.z)) + y * 2 * (q.x * q.y + q.w * q.z) + z * 2 * (q.x * q.z - q.w * q.y)
  return Math.sqrt(Math.max(0, x * x + y * y + z * z - l * l))
}

export class Planks {
  private readonly holds: Hold[] = Array.from({ length: MOST }, () => ({
    id: -1,
    seen: -9,
    has: 0,
    was: new Float64Array(6),
    from: new Float64Array(6),
    off: 0,
    since: 9,
    over: false,
  }))
  private turn = 0
  private readonly ctx: Ctx
  private readonly there: (name: string, at: Place, more?: number) => unknown
  private readonly far: (at: Place) => number
  constructor(ctx: Ctx, there: (name: string, at: Place, more?: number) => unknown, far: (at: Place) => number) {
    this.ctx = ctx
    this.there = there
    this.far = far
  }
  reset() {
    for (const h of this.holds) h.seen = -9
  }
  /** Its place in the list, a fresh one when it was not at a window a step ago. */
  private of(id: number): Hold | null {
    let free: Hold | null = null
    for (const h of this.holds) {
      if (h.seen < this.turn - 1) free ??= h
      else if (h.id === id) return h
    }
    if (free) {
      free.id = id
      free.has = 0
    }
    return free
  }
  /** Once a step. */
  step(dt: number) {
    const { ctx } = this,
      { stations } = ctx
    this.turn++
    if (!stations?.grip) return
    for (const z of ctx.zombies.list) {
      if (z.state !== 'window') continue
      const g = stations.grip(z.id)
      if (!g) continue
      const h = this.of(z.id)
      if (!h) continue
      h.seen = this.turn
      h.since += dt
      let fast = 0,
        by = 0
      const { was, from } = h
      for (let s = 0; s < 2; s++) {
        const at = g.at[s],
          q = g.turn[s],
          k = s * 3,
          bit = 1 << s
        if (g.on[s] < 1) {
          h.has &= ~bit
          continue
        }
        if (!(h.has & bit)) {
          // It has arrived. When no other hand was there, this is another plank, and that one begins from the start.
          const first = !h.has
          if (first) {
            h.off = 0
            h.since = 9
            h.over = false
          }
          h.has |= bit
          from[k] = at.x
          from[k + 1] = at.y
          from[k + 2] = at.z
          if (this.far(at) < FAR) this.there('plank.hand', at, first ? 0 : SECOND)
        } else {
          const v = across(at.x - was[k], at.y - was[k + 1], at.z - was[k + 2], q) / dt,
            off = across(at.x - from[k], at.y - from[k + 1], at.z - from[k + 2], q),
            out = off > across(was[k] - from[k], was[k + 1] - from[k + 1], was[k + 2] - from[k + 2], q)
          if (out && v > fast) {
            fast = v
            by = s
          }
          h.off = Math.max(h.off, off)
        }
        was[k] = at.x
        was[k + 1] = at.y
        was[k + 2] = at.z
      }
      if (fast < HEAVE.speed) {
        h.over = false
        continue
      }
      if (h.over || h.since < HEAVE.again) continue
      h.over = true
      h.since = 0
      const at = g.at[by]
      if (this.far(at) < FAR) this.there(`plank.creak.${h.off > HEAVE.bad[1] ? 2 : h.off > HEAVE.bad[0] ? 1 : 0}`, at)
    }
  }
}
