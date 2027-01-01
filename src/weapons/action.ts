import { SEAT } from './gullscare.ts'
import { needsRack, reloadTime, type Gun, type Reload } from './table.ts'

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
type Stage = 'start' | 'out' | 'in' | 'rack' | 'done'
interface Hands {
  shoot(late: number): void
  dry(): void
  stage(stage: Stage, seconds: number): void

  pair?: (() => boolean) | undefined

  cycle(): void

  lot(): number
  jam(what: 'stops' | 'racks' | 'clears'): void
}

type Doing = 'none' | 'out' | 'in' | 'end' | 'rack' | 'open' | 'each' | 'close' | 'clear' | 'back'

interface Action {
  readonly busy: boolean
  readonly stage: Doing
  readonly part: number
  readonly done: number
  readonly resumed: boolean
  readonly empty: boolean
  readonly pair: boolean
  readonly spent: number
  readonly loadingMag: number
  readonly wait: number

  take(next: Gun, into: Slot | null): void
  start(free?: boolean): boolean
  step(dt: number, pressed: boolean, held: boolean, free: boolean, rate?: number): void
  hold(seconds: number): void
  hurry(): void
  cancel(): void
  forget(): void
}

const EARLY = 0.13,
  LATE = 0.25

export const PAIR = 1

export function createAction(hands: Hands): Action {
  let gun!: Gun,
    slot: Slot | null = null
  let wait = 0,
    press = 0,
    wanted = false,
    clicked = false

  let at: Doing = 'none',
    t = 0,
    empty = false,
    idle = 0,
    whole = 1

  let halted = false,
    resumed = false

  let work = 0,
    asked = false

  let openingCases = 0,
    seated = false,
    closeToFire = false,
    pair = false

  const reload = () => gun.feel.reload

  const racks = () => at === 'clear' || at === 'back'
  function lengths() {
    const r = reload()
    if (at === 'clear' || at === 'back') return gun.feel.jam![at]
    if (r.kind === 'mag')
      return at === 'out' ? r.out : at === 'in' ? r.in - r.out : at === 'end' ? r.end - r.in : r.rack
    return at === 'open' ? r.open : at === 'each' ? (pair ? PAIR : r.each) : r.close
  }
  const past = (r: Extract<Reload, { kind: 'mag' }>) =>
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

  function loosen() {
    const { jam } = slot!
    slot!.jam = undefined
    if (jam) hands.jam('clears')
  }

  const action: Action = {
    get busy() {
      return at !== 'none'
    },
    get stage() {
      return at
    },

    get resumed() {
      return resumed && at === 'in'
    },

    get part() {
      return at === 'none' ? 0 : Math.min(1, t / Math.max(lengths(), 1e-6))
    },
    get spent() {
      return at === 'open' ? openingCases : (slot?.spent ?? 0)
    },
    get pair() {
      return pair
    },

    get loadingMag() {
      return (slot?.mag ?? 0) - (at === 'each' && seated ? (pair ? 2 : 1) : 0)
    },
    get empty() {
      return empty
    },
    get wait() {
      return wait
    },

    get done() {
      if (at === 'none' || !slot || racks()) return 0
      const r = reload()
      if (r.kind === 'mag') return Math.min(1, (past(r) + t) / whole)
      const left = Math.min(gun.stats.mag - slot.mag, slot.reserve) + (at === 'each' && seated ? 1 : 0)
      const rest = (at === 'open' ? r.open : 0) + (at === 'close' ? 0 : pair ? PAIR : left * r.each) + r.close - t
      return Math.min(1, Math.max(0, 1 - rest / whole))
    },

    take(next, into) {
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

    forget() {
      at = 'none'
      action.cancel()
    },

    hurry() {
      if (at === 'end') action.cancel()
    },

    hold(seconds) {
      wait = Math.max(wait, seconds)
    },

    start(free = true) {
      if (racks() && slot!.reserve > 0) action.cancel()
      if (!lacks()) return false

      press = 0
      asked = true
      if (work <= 0 && free) begin()
      return true
    },

    step(dt, pressed, held, free, rate = 1) {
      if (!slot) return
      wait -= dt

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

        slot.lot ??= hands.lot()
        if (slot.lot-- === 0 && slot.mag > 0) {
          slot.jam = 'caught'
          go = false
          hands.jam('stops')
        }
      }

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

      if (slot.mag === 0 && at === 'none' && free) {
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
