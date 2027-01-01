// What the gun in hand is doing: trigger, rate of fire and reload. No three.js and no randomness, so the tests run it alone.
//
// Two rules hold everywhere. Time that is left over is carried into the next shot or stage, so 840 rounds a minute are 840 at any
// step length. And rounds move from the reserve into the gun in exactly one place, so no order of cancelling can lose or double one.
import { SEAT } from './gullscare.ts'
import { needsRack, reloadTime, type Gun } from './table.ts'

/** level: how often it has been overhauled, gun: what it does since then, fresh: nobody has looked at the new ring yet.
 *  left: a reload that was broken off with the magazine out ('in' is next) or not racked yet, and bare: whether the gun was empty when it began.
 *  spent: fired cases still in Gullscare, left bit 1 and right bit 2. One live shell always occupies the right barrel.
 *  lot: how many more shots until this magazine jams the gun, drawn with the first one. jam: the bolt is caught, and felt once the trigger has been pulled on it. */
export interface Slot {
  id: string
  mag: number
  reserve: number
  spent?: number | undefined
  level?: number
  gun?: Gun
  fresh?: boolean
  left?: 'in' | 'rack' | undefined
  bare?: boolean
  lot?: number | undefined
  jam?: 'caught' | 'felt' | undefined
}
export type Stage = 'start' | 'out' | 'in' | 'rack' | 'done'
export interface Hands {
  /** One shot, `late` seconds before the end of this step. */
  shoot(late: number): void
  dry(): void
  stage(stage: Stage, seconds: number): void
  /** Draw once, only when both chambers and two fresh shells are available. */
  pair?: (() => boolean) | undefined
  /** The lever moves. */
  cycle(): void
  /** Which round of a new magazine jams the gun, from 0. More than there are in it: none does. */
  lot(): number
  jam(what: 'stops' | 'racks' | 'clears'): void
}

/** A press just before the gun is ready still counts. LATE: the same while it comes up or is loaded, where nobody can tell the moment as well. */
const EARLY = 0.13,
  LATE = 0.25
/** One wind-up and flick, with a little more time to collect the two shells. */
export const PAIR = 1

export function createAction(hands: Hands) {
  let gun!: Gun,
    slot: Slot | null = null
  let wait = 0,
    press = 0,
    wanted = false,
    clicked = false
  // Reload: where in it we are, the time spent in this stage, and whether the gun was empty when it began.
  let at: 'none' | 'out' | 'in' | 'end' | 'rack' | 'open' | 'each' | 'close' | 'clear' | 'back' = 'none',
    t = 0,
    empty = false,
    idle = 0,
    whole = 1
  // Broken off with work left: it goes on from the start of that stage as soon as the hands are free.
  let halted = false,
    resumed = false
  // Seconds until the lever is worked, and a reload that waits for it.
  let work = 0,
    asked = false
  // Keep the extracted hulls in flight after they have left the chambers.
  let openingCases = 0,
    seated = false,
    closeToFire = false,
    pair = false

  const reload = () => gun.feel.reload
  /** The hand is at the bolt of a gun that has jammed. That is no reload. */
  const racks = () => at === 'clear' || at === 'back'
  function lengths() {
    const r = reload()
    if (at === 'clear' || at === 'back') return gun.feel.jam![at]
    if (r.kind === 'mag')
      return at === 'out' ? r.out : at === 'in' ? r.in - r.out : at === 'end' ? r.end - r.in : r.rack
    return at === 'open' ? r.open : at === 'each' ? (pair ? PAIR : r.each) : r.close
  }
  const past = (r: Extract<ReturnType<typeof reload>, { kind: 'mag' }>) =>
    at === 'out' ? 0 : at === 'in' ? r.out : at === 'rack' ? r.in : r.in + (needsRack(r, empty) ? r.rack : 0)
  const lacks = () => !!slot && at === 'none' && slot.mag < gun.stats.mag && slot.reserve > 0
  function begin() {
    asked = false
    if (!lacks()) return
    const r = reload(),
      s = slot!
    empty = s.mag === 0
    t = 0
    idle = 0
    at = r.kind === 'mag' ? 'out' : 'open'
    openingCases = s.spent ?? 0
    seated = resumed = false
    const count = Math.min(gun.stats.mag - s.mag, s.reserve)
    pair = s.id === 'pump' && empty && count === 2 && !!hands.pair?.()
    whole = r.kind === 'single' && pair ? r.open + PAIR + r.close : reloadTime(gun, empty, count)
    hands.stage('start', whole)
  }
  function load(n: number) {
    const s = slot!,
      k = Math.max(0, Math.min(n, gun.stats.mag - s.mag, s.reserve))
    s.mag += k
    s.reserve -= k
    s.lot = undefined
  }
  /** The bolt runs home. */
  function loosen() {
    const { jam } = slot!
    slot!.jam = undefined
    if (jam) hands.jam('clears')
  }

  const action = {
    get busy() {
      return at !== 'none'
    },
    get stage() {
      return at
    },
    /** After a break the old magazine is gone. Start from the pocket, even while waiting for the hands. */
    get resumed() {
      return resumed && at === 'in'
    },
    /** 0..1 through the stage it is in, for the hands. */
    get part() {
      return at === 'none' ? 0 : Math.min(1, t / Math.max(lengths(), 1e-6))
    },
    get spent() {
      return at === 'open' ? openingCases : (slot?.spent ?? 0)
    },
    get pair() {
      return pair
    },
    // The hand follows through on the same throw after the ammo count changes.
    get loadingMag() {
      return (slot?.mag ?? 0) - (at === 'each' && seated ? (pair ? 2 : 1) : 0)
    },
    get empty() {
      return empty
    },
    get wait() {
      return wait
    },
    /** 0 when idle, else 0..1 over the whole reload, counted from the rounds that are missing. */
    get done(): number {
      if (at === 'none' || !slot || racks()) return 0
      const r = reload()
      if (r.kind === 'mag') return Math.min(1, (past(r) + t) / whole)
      const left = Math.min(gun.stats.mag - slot.mag, slot.reserve) + (at === 'each' && seated ? 1 : 0)
      const rest = (at === 'open' ? r.open : 0) + (at === 'close' ? 0 : pair ? PAIR : left * r.each) + r.close - t
      return Math.min(1, Math.max(0, 1 - rest / whole))
    },

    /** Another gun, or the same one again. A reload is broken off, and the one that was broken off with that gun goes on. */
    take(next: Gun, into: Slot | null) {
      action.cancel()
      gun = next
      slot = into
      wait = 0
      press = 0
      wanted = false
      idle = 0
      work = 0
      at = into?.left ?? 'none'
      halted = at !== 'none'
      empty = !!into?.bare
      resumed = at === 'in'
      if (halted) whole = reloadTime(gun, empty)
    },
    /** The hands have to do something else. A magazine that is out stays out. */
    cancel() {
      t = 0
      asked = false
      closeToFire = pair = false
      resumed = at === 'in'
      halted = resumed || at === 'rack'
      if (!halted) at = 'none'
      if (slot && (at === 'in' || at === 'rack')) {
        slot.left = at
        slot.bare = empty
      } else if (slot?.left) slot.left = undefined
    },
    /** The gun has been filled by somebody else. */
    forget() {
      at = 'none'
      action.cancel()
    },
    /** The gun is loaded: no need to bring the hand back at leisure. */
    hurry() {
      if (at === 'end') action.cancel()
    },
    /** Another shot not before this many seconds: a swap, a knife. */
    hold(seconds: number) {
      wait = Math.max(wait, seconds)
    },

    /** @param free false while the hands do something else: it begins when they are back. */
    start(free = true): boolean {
      // It gets rid of a jam as well, so there is no need to wait for the end of the rack.
      if (racks() && slot!.reserve > 0) action.cancel()
      if (!lacks()) return false
      // What was pressed last counts: a trigger before this is forgotten, one after it is not. And first the case has to go.
      press = 0
      asked = true
      if (work <= 0 && free) begin()
      return true
    },

    /** @param rate how fast the hands work: Quick Hands. @param free false while the hands do something else. */
    step(dt: number, pressed: boolean, held: boolean, free: boolean, rate = 1) {
      if (!slot) return
      wait -= dt
      // While it is not ready a trigger that stays pulled counts until it is.
      const waits = at !== 'none' || !free
      press = pressed ? (waits ? LATE : EARLY) : waits && held && press > 0 ? press : press - dt
      if (work > 0) {
        work -= dt
        if (work <= 0) {
          work = 0
          hands.cycle()
        }
      }
      if (asked && free && work <= 0) begin()
      if (halted && free) {
        const r = reload()
        halted = false
        slot.left = undefined
        hands.stage('start', r.kind === 'mag' ? whole - past(r) : 0)
      }
      if (at !== 'none') {
        // A trigger pulled in a reload: single rounds stop after any of them, a magazine only before removal or after the last required stroke.
        // Finish the shell in hand, close and lock before releasing the buffered shot.
        // A tap on an empty gun while it is still breaking open is too early.
        const twin = slot.id === 'pump'
        if (twin && free && press > 0 && (slot.mag || at === 'each')) {
          closeToFire = true
          press = 0
        }
        const ready =
          !twin &&
          slot.mag > 0 &&
          (reload().kind === 'single' ? at !== 'open' || t < 0.12 : at === 'out' || at === 'end')
        if (press > 0 && ready && free) {
          action.cancel()
          press = EARLY
          wait = Math.max(wait, 0)
        } else if (!halted) forward(dt * rate)
      }
      const auto = gun.stats.auto,
        want = free && at === 'none' && (auto ? held || press > 0 : press > 0)
      if (want && !wanted) wait = Math.max(wait, 0)
      wanted = want
      let go = want && !slot.jam
      while (go && wait <= 0 && slot.mag > 0) {
        slot.mag--
        if (slot.id === 'pump') slot.spent = (slot.spent ?? 0) | (slot.mag ? 1 : 2)
        hands.shoot(-wait)
        wait += 60 / gun.stats.rpm
        press = 0
        idle = 0
        asked = false
        if (gun.feel.cycle) work = gun.feel.cycle
        if (!auto) {
          go = false
          wanted = false
        }
        // One lot for the whole magazine, so it jams once at most. The last round leaves nothing behind that could get caught.
        slot.lot ??= hands.lot()
        if (slot.lot-- === 0 && slot.mag > 0) {
          slot.jam = 'caught'
          go = false
          hands.jam('stops')
        }
      }
      // Jammed: a click for the pull that finds out, held or not, and from then on only a new one counts. The time that goes by is not saved up for the next shots.
      if (slot.jam && at === 'none' && free && wait <= 0) {
        wait = 0
        if (slot.jam === 'felt' && press > 0) {
          press = 0
          at = 'clear'
          t = 0
          hands.jam('racks')
        } else if (slot.jam === 'caught' && want) {
          press = 0
          slot.jam = 'felt'
          hands.dry()
        }
      }
      // Empty: a click, once per pull, and the reload starts by itself.
      if (slot.mag === 0 && at === 'none' && free) {
        // The time that goes by is not saved up: a crate would let all of it out in one step.
        idle += dt
        wait = Math.max(wait, 0)
        if (want && !clicked && wait <= 0) {
          clicked = true
          press = 0
          wanted = false
          hands.dry()
          if (action.start()) return
        } else if (idle > 0.32 && wait <= 0) action.start()
      }
      if (!held && press <= 0) clicked = false
    },
  }

  function forward(dt: number) {
    t += dt
    while (at !== 'none') {
      const s = slot!,
        seconds = lengths()
      if (at === 'each' && s.id === 'pump' && !seated && t >= SEAT * seconds) {
        load(pair ? 2 : 1)
        seated = true
        hands.stage('in', 0)
      }
      if (t < seconds) break
      t -= seconds
      // The old magazine takes along what was in the way of the bolt.
      if (at === 'out') {
        at = 'in'
        loosen()
        hands.stage('out', 0)
      } else if (at === 'in') {
        load(gun.stats.mag)
        hands.stage('in', 0)
        at = needsRack(reload(), empty) ? 'rack' : 'end'
      } else if (at === 'rack') {
        hands.stage('rack', 0)
        at = 'end'
      } else if (at === 'clear') {
        at = 'back'
        loosen()
      } else if (at === 'back') {
        at = 'none'
        t = 0
      } else if (at === 'open') {
        if (s.id === 'pump') s.spent = 0
        hands.stage('out', 0)
        at = closeToFire && s.mag ? 'close' : 'each'
      } else if (at === 'each') {
        if (!seated) {
          load(1)
          hands.stage('in', 0)
        }
        seated = false
        if (closeToFire || s.mag >= gun.stats.mag || s.reserve <= 0) at = 'close'
      } else {
        if (at === 'close') hands.stage('rack', 0)
        at = 'none'
        pair = false
        t = 0
        hands.stage('done', 0)
        if (closeToFire) {
          press = EARLY
          closeToFire = false
        }
      }
    }
  }
  return action
}
export type Action = ReturnType<typeof createAction>
