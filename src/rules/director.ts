import { Vector3 } from 'three'
import type { Ctx, Habit, SpecialTide, WindowSpot, ZoneId } from '../contract.ts'
import { BURST, CREST, DIRECTOR, FOREMAN, HURRY, SETTLED, SPECIAL, STRAGGLER, TIDE, pickGait } from './table.ts'

interface Director {
  pending: number
  readonly alive: ReadonlySet<number>
  readonly foreman: { id: number; maxHealth: number } | null
  start(tide: number, special?: SpecialTide | null): void
  reset(): void
  step(dt: number): void
  ready(): boolean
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
  let burst = 0,
    first = true,
    resting = false,
    lull = 0,
    since = 0,
    hurried = false
  let crest = 0,
    high = false,
    straggler = false
  const anchor = new Vector3()
  let still = 0
  let weights = new Float64Array(0)

  const size = () => BURST.size(tide) * (special === 'rush' ? SPECIAL.pack.size : 1)

  function pause(end: boolean) {
    if (special === 'fog') return ((BURST.size(tide) - 1) * BURST.gap(tide) + BURST.lull(tide)) / BURST.size(tide)
    if (special === 'rush') return end ? SPECIAL.pack.lull : BURST.gap(tide) * SPECIAL.pack.gap
    return end ? BURST.lull(tide) : BURST.gap(tide) * (high ? CREST.gap : 1)
  }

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
      const w = windows[i]
      weights[i] = 0
      if (!open.has(w.zone) || (across && (w.inside.x - p.x) * lx + (w.inside.z - p.z) * lz >= 0)) continue
      const dx = w.inside.x - p.x,
        dz = w.inside.z - p.z,
        flat = Math.hypot(dx, dz),
        d = flat + (Math.abs(w.inside.y - p.y) > 2 ? DIRECTOR.floor : 0)
      let weight = Math.exp(-d / near)
      if (d < DIRECTOR.tooNear) weight *= DIRECTOR.tooNearWeight
      if (w === last && !pack) weight *= DIRECTOR.again
      if (around && ll > 0 && flat > 0)
        weight *= 0.03 + ((1 - ((pack ? -1 : 1) * (dx * lx + dz * lz)) / (ll * flat)) / 2) ** 2
      sum += weights[i] = weight
    }
    if (sum <= 0) return null
    let roll = ctx.random() * sum
    for (let i = 0; i < windows.length; i++) if (weights[i] > 0 && (roll -= weights[i]) <= 0) return windows[i]
    return null
  }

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
        hurried = true
        wait = Math.min(wait, DIRECTOR.retry)
      }
      wait -= dt
      lull += dt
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
    if ((refused += DIRECTOR.retry) >= DIRECTOR.giveUp) director.pending = 0
  }
}
