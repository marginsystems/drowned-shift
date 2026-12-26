// When the game slows down for something the player did, how far and for how long. It counts real seconds, or slow motion would
// slow itself down, and only while the game is played. Nothing here reaches the simulation: it only gets its steps later.
import type { Ctx, Events } from '../contract.ts'

export type Kind = Events['moment']['kind']
/** to: how slow. hold: real seconds at that. */
export const MOMENTS: Record<Kind, { to: number; hold: number }> = {
  combo: { to: 0.3, hold: 1 },
  multi: { to: 0.28, hold: 1.1 },
  close: { to: 0.25, hold: 0.7 },
  last: { to: 0.25, hold: 0.6 },
}
/** Real seconds. gap: from the start of one to the start of the next, so that it stays special. */
export const TIMES = { in: 0.1, out: 0.35, gap: 12 }
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

export interface Moments {
  /** Asks for a moment. False when there was one a short while ago. */
  start(kind: Kind): boolean
  /** Counts as one, without slow motion: for a shot that goes at full speed. False when there was one a short while ago. */
  claim(): boolean
  /** Another length for the one that is on: it begins to get faster `hold` seconds after its start, and is over `out` later. */
  stretch(hold: number, out: number): void
  /** Once per drawn frame while the game is played. dt in real seconds. */
  frame(dt: number): void
  /** Ends it at once. The next one still has to wait. */
  stop(): void
  reset(): void
  /** 1 is full speed. */
  readonly scale: number
  /** 0 nothing, 1 all the way in it. */
  readonly depth: number
}
export function createMoments(): Moments {
  const now = { to: 1, end: 0, out: TIMES.out }
  let on = false, at = 0, since = TIMES.gap, depth = 0
  const stop = () => { on = false; depth = 0 }
  return {
    start(kind) {
      if (since < TIMES.gap) return false
      now.to = MOMENTS[kind].to; now.end = TIMES.in + MOMENTS[kind].hold; now.out = TIMES.out; on = true; at = since = 0
      return true
    },
    claim() { if (since < TIMES.gap) return false; since = 0; return true },
    stretch(hold, out) { now.end = hold; now.out = out },
    frame(dt) {
      since += dt
      if (!on) return
      at += dt
      depth = at < now.end ? smooth(at / TIMES.in) : 1 - smooth((at - now.end) / now.out)
      if (at >= now.end + now.out) stop()
    },
    stop,
    reset() { stop(); since = TIMES.gap },
    get scale() { return on ? 1 + (now.to - 1) * depth : 1 },
    get depth() { return depth },
  }
}

/** tides: a shot from outside, and then none before so many tides later. hard: with this part of the health or less left, a tide was a hard one.
 *  spare: seconds that are left when a shot is over, to look around and to raise the gun. */
export const RARE = { tides: 2, hard: 0.35, spare: 1.5 }
/** When the camera may leave the eyes. */
export interface Rare {
  listen(): void
  /** The tide that is on, or that was the last, was a hard one: a special one, or one that nearly killed the player. */
  readonly hard: boolean
  /** Nobody is up. */
  readonly alone: boolean
  /** Nobody is up, and nobody comes for so many seconds and some more. */
  quiet(seconds: number): boolean
  /** Whether the last shot is long enough ago. */
  readonly free: boolean
  take(): void
  reset(): void
}
export function createRare(ctx: Ctx): Rare {
  let tide = 0, until = -Infinity, last = -Infinity, hard = false
  const rare: Rare = {
    listen() {
      ctx.bus.on('tide:start', e => { tide = e.tide; until = -Infinity; hard = !!e.special })
      ctx.bus.on('tide:clear', e => { until = ctx.now + e.slack })
      ctx.bus.on('player:hurt', e => { if (e.health <= RARE.hard * ctx.player.maxHealth) hard = true })
    },
    get hard() { return hard },
    get alone() {
      if (!ctx.player.alive || ctx.player.health <= 0) return false
      for (const z of ctx.zombies.list) if (z.state !== 'dying' && z.state !== 'gone') return false
      return true
    },
    quiet: seconds => until - ctx.now >= seconds + RARE.spare && rare.alone,
    get free() { return tide - last >= RARE.tides },
    take() { last = tide },
    reset() { tide = 0; until = last = -Infinity; hard = false },
  }
  return rare
}

/** Back from nearly dead, seen with the player's own eyes: one long breath in which the sides open and colour comes back, while the light swells
 *  a little over what it was and sinks again. The camera stays where it is and the player keeps full control. from: with this part of the health
 *  or less left one was nearly dead. open: real seconds until all is back. light: how much brighter it gets, and up to when. leave: how fast it
 *  makes way when somebody comes. */
export const BREATH = { from: 0.25, seconds: 2.8, open: 2.2, light: 0.22, peak: 1.4, leave: 0.3 }
export interface Breath {
  /** 1 is as it always is. */
  readonly light: number
  /** health: the part that is left. low: how drained the picture would be without this. Gives how drained it is. */
  frame(dt: number, health: number, low: number): number
  reset(): void
}
export function createBreath(ctx: Ctx, rare: Rare, moments: Moments): Breath {
  let t = -1, least = 1, was = 0, stay = 1, light = 1
  return {
    get light() { return light },
    frame(dt, health, low) {
      light = 1
      const hurt = health < least - 0.001
      if (hurt) least = health
      else if (t < 0 && health > least + 0.02) {
        // Never in a fight, where dark sides that stay longer would hide somebody. It has its one chance as health begins to come back.
        if (least <= BREATH.from && ctx.settings.cinematic && rare.alone && rare.free && moments.claim()) { rare.take(); t = 0; was = low; stay = 1 }
        least = health
      }
      if (t < 0) return low
      if (hurt) stay = Math.min(stay, 0.999)
      t += dt; if (stay < 1 || !rare.alone || !ctx.settings.cinematic) stay -= dt / BREATH.leave
      if (health >= least) least = health
      if (t >= BREATH.seconds || stay <= 0) { t = -1; return low }
      light = 1 + BREATH.light * stay * (t < BREATH.peak ? smooth(t / BREATH.peak) : 1 - smooth((t - BREATH.peak) / (BREATH.seconds - BREATH.peak)))
      return Math.max(low, was * stay * (1 - smooth(t / BREATH.open)))
    },
    reset() { t = -1; least = light = 1 },
  }
}
