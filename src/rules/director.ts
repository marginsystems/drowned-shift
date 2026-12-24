// Decides when and where the next one comes in. It knows windows and numbers, nothing of money or doors.
import { Vector3 } from 'three'
import type { Ctx, SpecialTide, WindowSpot, ZoneId } from '../contract.ts'
import { BURST, DIRECTOR, HURRY, SETTLED, SPECIAL, TIDE, pickGait } from './table.ts'

export interface Director {
  /** Still to come in this tide. */
  pending: number
  /** Everyone who came in and has not died. */
  readonly alive: ReadonlySet<number>
  start(tide: number, special?: SpecialTide | null): void
  reset(): void
  step(dt: number): void
  /** At least one window in an open zone. Without one no tide may start. */
  ready(): boolean
  /** zombie:spawn and zombie:die. died() is true once for each body. */
  came(id: number): void
  died(id: number): boolean
}

export function createDirector(ctx: Ctx, open: ReadonlySet<ZoneId>): Director {
  const alive = new Set<number>(), missing = new Set<number>(), here = new Set<number>()
  let tide = 0, special: SpecialTide | null = null, wait = 0, refused = 0, check = 0, last: WindowSpot | null = null
  /** Still to come in this burst, whether it is over and for how long, seconds since the last one came in, and whether the last few run. */
  let burst = 0, resting = false, lull = 0, since = 0, hurried = false
  /** Where the player was when they last moved on, and for how long that is true. */
  const anchor = new Vector3()
  let still = 0
  let weights = new Float64Array(0)

  /** A window in an open zone, the nearer the likelier, seldom the same twice. Behind the back of a player who has settled. */
  function pick(): WindowSpot | null {
    const { windows } = ctx.world, p = ctx.player.position
    if (weights.length < windows.length) weights = new Float64Array(windows.length)
    const settled = still > SETTLED.after && last !== null, near = settled ? SETTLED.near : DIRECTOR.near
    const lx = last ? last.inside.x - p.x : 0, lz = last ? last.inside.z - p.z : 0, ll = Math.hypot(lx, lz)
    let sum = 0
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i]!
      weights[i] = 0
      if (!open.has(w.zone)) continue
      const dx = w.inside.x - p.x, dz = w.inside.z - p.z, flat = Math.hypot(dx, dz), d = flat + (Math.abs(w.inside.y - p.y) > 2 ? DIRECTOR.floor : 0)
      let weight = Math.exp(-d / near)
      if (d < DIRECTOR.tooNear) weight *= DIRECTOR.tooNearWeight
      if (w === last) weight *= DIRECTOR.again
      // 1 straight across from the last one, next to nothing on its side.
      if (settled && ll > 0 && flat > 0) weight *= 0.03 + ((1 - (dx * lx + dz * lz) / (ll * flat)) / 2) ** 2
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
      else if (missing.has(id)) { missing.delete(id); alive.delete(id) }
      else missing.add(id)
    }
  }

  /** Nobody is still to come. Once, when only a few are left. */
  function hurry() {
    if (hurried || alive.size === 0 || alive.size > (tide < 3 ? HURRY.early : HURRY.last) || (tide < 3 && since < HURRY.wait)) return
    hurried = true
    ctx.zombies.hurry?.()
  }

  const director: Director = {
    pending: 0, alive,
    start(n, kind = null) {
      tide = n; special = kind; wait = 1; refused = lull = since = 0; hurried = resting = false; burst = BURST.size(n)
      director.pending = Math.max(1, Math.round(TIDE.count(n) * (kind ? SPECIAL.count[kind] : 1)))
    },
    reset() { alive.clear(); missing.clear(); director.pending = 0; tide = 0; special = last = null; wait = refused = check = burst = lull = since = still = 0; hurried = resting = false; anchor.set(0, -1e3, 0) },
    ready() { for (const w of ctx.world.windows) if (open.has(w.zone)) return true; return false },
    came(id) { alive.add(id) },
    died(id) { missing.delete(id); return alive.delete(id) },
    step(dt) {
      if ((check += dt) >= 0.5) { check = 0; reconcile() }
      since += dt
      const p = ctx.player.position
      if (p.distanceToSquared(anchor) > SETTLED.room ** 2) { anchor.copy(p); still = 0 } else still += dt
      if (director.pending <= 0) { hurry(); return }
      wait -= dt; lull += dt
      // Nobody waits out a lull with an empty floor.
      if (resting && lull > BURST.breath && alive.size < BURST.few) { resting = false; wait = 0 }
      if (wait > 0 || alive.size >= Math.min(ctx.zombies.max, TIDE.crowd(tide))) return
      const at = pick()
      const id = at && ctx.zombies.spawn(at, { health: Math.round(TIDE.health(tide) * (special ? SPECIAL.health[special] : 1)), gait: pickGait(tide, ctx.random(), special), damage: TIDE.damage(tide) })
      if (id === null) {
        wait = DIRECTOR.retry; resting = false
        // Refused again and again, whoever else is up: the rest of the tide stays in the sea.
        if ((refused += DIRECTOR.retry) >= DIRECTOR.giveUp) director.pending = 0
        return
      }
      refused = since = 0
      director.came(id); director.pending--; last = at
      resting = --burst <= 0; lull = 0
      wait = (resting ? BURST.lull(tide) : BURST.gap(tide)) * (0.7 + 0.6 * ctx.random())
      if (resting) burst = BURST.size(tide)
    },
  }
  return director
}
