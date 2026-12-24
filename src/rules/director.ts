// Decides when and where the next one comes in. It knows windows and numbers, nothing of money or doors.
import type { Ctx, WindowSpot, ZoneId } from '../contract.ts'
import { DIRECTOR, TIDE, pickGait } from './table.ts'

export interface Director {
  /** Still to come in this tide. */
  pending: number
  /** Everyone who came in and has not died. */
  readonly alive: ReadonlySet<number>
  start(tide: number): void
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
  let tide = 0, wait = 0, refused = 0, check = 0, last: WindowSpot | null = null
  let weights = new Float64Array(0)

  /** A window in an open zone, the nearer the likelier, seldom the same twice. */
  function pick(): WindowSpot | null {
    const { windows } = ctx.world, p = ctx.player.position
    if (weights.length < windows.length) weights = new Float64Array(windows.length)
    let sum = 0
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i]!
      weights[i] = 0
      if (!open.has(w.zone)) continue
      const d = Math.hypot(w.inside.x - p.x, w.inside.z - p.z) + (Math.abs(w.inside.y - p.y) > 2 ? DIRECTOR.floor : 0)
      let weight = Math.exp(-d / DIRECTOR.near)
      if (d < DIRECTOR.tooNear) weight *= DIRECTOR.tooNearWeight
      if (w === last) weight *= DIRECTOR.again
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

  const director: Director = {
    pending: 0, alive,
    start(n) { tide = n; director.pending = TIDE.count(n); wait = 1; refused = 0 },
    reset() { alive.clear(); missing.clear(); director.pending = 0; tide = 0; wait = refused = check = 0; last = null },
    ready() { for (const w of ctx.world.windows) if (open.has(w.zone)) return true; return false },
    came(id) { alive.add(id) },
    died(id) { missing.delete(id); return alive.delete(id) },
    step(dt) {
      if ((check += dt) >= 0.5) { check = 0; reconcile() }
      if (director.pending <= 0) return
      if ((wait -= dt) > 0 || alive.size >= Math.min(ctx.zombies.max, TIDE.crowd(tide))) return
      const at = pick()
      const id = at && ctx.zombies.spawn(at, { health: TIDE.health(tide), gait: pickGait(tide, ctx.random()), damage: TIDE.damage(tide) })
      if (id === null) {
        wait = DIRECTOR.retry
        // Refused again and again, whoever else is up: the rest of the tide stays in the sea.
        if ((refused += DIRECTOR.retry) >= DIRECTOR.giveUp) director.pending = 0
        return
      }
      refused = 0
      director.came(id); director.pending--; last = at
      wait = TIDE.gap(tide) * (0.6 + 0.8 * ctx.random())
    },
  }
  return director
}
