// Decides when and where the next one comes in. It knows windows and numbers, nothing of money or doors.
import { Vector3 } from 'three'
import type { Ctx, Habit, SpecialTide, WindowSpot, ZoneId } from '../contract.ts'
import { BURST, CREST, DIRECTOR, FOREMAN, HURRY, SETTLED, SPECIAL, STRAGGLER, TIDE, pickGait } from './table.ts'

export interface Director {
  /** Still to come in this tide. */
  pending: number
  /** Everyone who came in and has not died. */
  readonly alive: ReadonlySet<number>
  readonly foreman: { id: number; maxHealth: number } | null
  start(tide: number, special?: SpecialTide | null): void
  reset(): void
  step(dt: number): void
  /** At least one window in an open zone. Without one no tide may start. */
  ready(): boolean
  /** zombie:spawn and zombie:die. died() is true once for each body. */
  came(id: number): void
  died(id: number): boolean
}

export function createDirector(ctx: Ctx, open: ReadonlySet<ZoneId>, learned: ReadonlySet<Habit>): Director {
  const alive = new Set<number>(),
    missing = new Set<number>(),
    here = new Set<number>()
  let marked = 0,
    boss: Director['foreman'] = null
  let tide = 0,
    special: SpecialTide | null = null,
    wait = 0,
    refused = 0,
    check = 0,
    last: WindowSpot | null = null
  /** Still to come in this burst, whether it is over and for how long, seconds since the last one came in, and whether the last few run. */
  let burst = 0,
    first = true,
    resting = false,
    lull = 0,
    since = 0,
    hurried = false
  /** How many are left when the crest comes in, 0 without one, and whether it has. Whether the last one walks behind the others. */
  let crest = 0,
    high = false,
    straggler = false
  /** Where the player was when they last moved on, and for how long that is true. */
  const anchor = new Vector3()
  let still = 0
  let weights = new Float64Array(0)

  const size = () => BURST.size(tide) * (special === 'rush' ? SPECIAL.pack.size : 1)
  /** Seconds until the next one, after the last of a burst or in it. In fog there are no bursts: as many a minute, one after the other. */
  function pause(end: boolean) {
    if (special === 'fog') return ((BURST.size(tide) - 1) * BURST.gap(tide) + BURST.lull(tide)) / BURST.size(tide)
    if (special === 'rush') return end ? SPECIAL.pack.lull : BURST.gap(tide) * SPECIAL.pack.gap
    return end ? BURST.lull(tide) : BURST.gap(tide) * (high ? CREST.gap : 1)
  }

  /** A window in an open zone, the nearer the likelier, seldom the same twice. Behind the back of a player who has settled, from all around in fog,
   *  and a pack of a rush all on one side. Once they have learned it, always on the other side of the last one, if a window there is open.
   *  After a refusal the side does not count: any window that lets one in is right. */
  function pick(): WindowSpot | null {
    const { windows } = ctx.world,
      p = ctx.player.position
    if (weights.length < windows.length) weights = new Float64Array(windows.length)
    const pack = special === 'rush' && !first,
      around =
        last !== null && refused === 0 && (pack || still > SETTLED.after || special !== null || learned.has('sides')),
      near = around ? SETTLED.near : DIRECTOR.near
    const lx = last ? last.inside.x - p.x : 0,
      lz = last ? last.inside.z - p.z : 0,
      ll = Math.hypot(lx, lz)
    let sum = 0,
      across = false
    if (around && special === null && learned.has('sides'))
      for (const w of windows)
        if (open.has(w.zone) && (w.inside.x - p.x) * lx + (w.inside.z - p.z) * lz < 0) {
          across = true
          break
        }
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i]!
      weights[i] = 0
      if (!open.has(w.zone) || (across && (w.inside.x - p.x) * lx + (w.inside.z - p.z) * lz >= 0)) continue
      const dx = w.inside.x - p.x,
        dz = w.inside.z - p.z,
        flat = Math.hypot(dx, dz),
        d = flat + (Math.abs(w.inside.y - p.y) > 2 ? DIRECTOR.floor : 0)
      let weight = Math.exp(-d / near)
      if (d < DIRECTOR.tooNear) weight *= DIRECTOR.tooNearWeight
      if (w === last && !pack) weight *= DIRECTOR.again
      // 1 straight across from the last one, next to nothing on its side. For a pack the other way round.
      if (around && ll > 0 && flat > 0)
        weight *= 0.03 + ((1 - ((pack ? -1 : 1) * (dx * lx + dz * lz)) / (ll * flat)) / 2) ** 2
      sum += weights[i] = weight
    }
    if (sum <= 0) return null
    let roll = ctx.random() * sum
    for (let i = 0; i < windows.length; i++) if (weights[i]! > 0 && (roll -= weights[i]!) <= 0) return windows[i]!
    return null
  }

  /** Bodies that are gone without a zombie:die must not hold the tide open. Missing in two looks in a row is gone. */
  function reconcile() {
    here.clear()
    for (const z of ctx.zombies.list) if (z.state !== 'gone' && z.state !== 'dying') here.add(z.id)
    for (const id of alive) {
      if (here.has(id)) missing.delete(id)
      else if (missing.has(id)) {
        missing.delete(id)
        alive.delete(id)
      } else missing.add(id)
    }
  }

  /** Nobody is still to come but the straggler. Once, when only a few are left. */
  function hurry() {
    if (
      hurried ||
      alive.size === 0 ||
      alive.size > (tide < 3 ? HURRY.early : HURRY.last) ||
      (tide < 3 && since < HURRY.wait)
    )
      return
    hurried = true
    ctx.zombies.hurry?.()
  }

  const director: Director = {
    pending: 0,
    alive,
    get foreman() {
      return boss && alive.has(boss.id) ? boss : null
    },
    start(n, kind = null) {
      tide = n
      special = kind
      wait = 1
      refused = lull = since = 0
      hurried = resting = false
      first = true
      burst = size()
      director.pending = Math.max(1, Math.round(TIDE.count(n) * (kind ? SPECIAL.count[kind] : 1)))
      marked = FOREMAN.place(director.pending)
      boss = null
      crest = !kind && n >= CREST.from && n <= CREST.to ? Math.round(director.pending * CREST.share) : 0
      high = false
      straggler = !kind && n >= STRAGGLER.from
    },
    reset() {
      alive.clear()
      missing.clear()
      director.pending = marked = 0
      boss = null
      tide = 0
      special = last = null
      wait = refused = check = burst = lull = since = still = crest = 0
      hurried = resting = high = straggler = false
      first = true
      anchor.set(0, -1e3, 0)
    },
    ready() {
      for (const w of ctx.world.windows) if (open.has(w.zone)) return true
      return false
    },
    came(id) {
      alive.add(id)
    },
    died(id) {
      missing.delete(id)
      return alive.delete(id)
    },
    step(dt) {
      if ((check += dt) >= 0.5) {
        check = 0
        reconcile()
      }
      since += dt
      const p = ctx.player.position
      if (p.distanceToSquared(anchor) > SETTLED.room ** 2) {
        anchor.copy(p)
        still = 0
      } else still += dt
      if (director.pending <= (straggler ? 1 : 0)) {
        hurry()
        if (director.pending <= 0 || (!hurried && alive.size > 0)) return
        // The others have been told to run, or there are none. Nobody tells the straggler to.
        hurried = true
        wait = Math.min(wait, DIRECTOR.retry)
      }
      wait -= dt
      lull += dt
      // Nobody waits out a lull with an empty floor. The special tides keep their own time: that is what makes them special.
      if (resting && special === null && lull > BURST.breath && alive.size < BURST.few) {
        resting = false
        wait = 0
      }
      if (wait > 0 || alive.size >= Math.min(ctx.zombies.max, TIDE.crowd(tide) + (high ? CREST.more : 0))) return
      const at = pick()
      if (!at) {
        refuse()
        return
      }
      const foreman = director.pending === marked
      const base = Math.round(TIDE.health(tide) * (special ? SPECIAL.health[special] : 1))
      const health = foreman ? FOREMAN.health(base) : base
      const gait =
        straggler && director.pending === 1 ? 'walk' : pickGait(tide, ctx.random(), special, learned.has('low'))
      const id = ctx.zombies.spawn(at, { health, gait: foreman ? 'run' : gait, damage: TIDE.damage(tide) })
      if (id === null) {
        refuse()
        return
      }
      refused = since = 0
      director.came(id)
      director.pending--
      last = at
      if (foreman) {
        boss = { id, maxHealth: health }
        ctx.bus.emit('foreman:rise', { id, at: at.outside.clone() })
      }
      resting = first = --burst <= 0
      lull = 0
      wait = pause(resting) * (0.7 + 0.6 * ctx.random())
      if (resting) burst = size()
      if (!high && director.pending <= crest) {
        high = first = true
        resting = false
        burst = director.pending
        wait = CREST.lull
      }
    },
  }
  return director

  function refuse() {
    wait = DIRECTOR.retry
    resting = false
    // A rejected spawn keeps its place in the tide, including the Foreman's.
    if ((refused += DIRECTOR.retry) >= DIRECTOR.giveUp) director.pending = 0
  }
}
