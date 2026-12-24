// What the dead still carry: which one drops, where it lies, and when it is taken or gone. index.ts does what it says on it.
import { Vector3 } from 'three'
import { MAX_BOARDS } from '../contract.ts'
import type { Ctx, PickupId, WindowId, ZoneId } from '../contract.ts'
import { FIND, TIDE } from './table.ts'

const ALL: readonly PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards']
interface Find { id: number; pickup: PickupId; at: Vector3; left: number }
export interface Finds {
  /** A new tide has its own share. */
  tide(n: number): void
  /** Somebody died here, maybe with something on them. `sure` names what they leave for certain. */
  died(id: number, point: Vector3, sure?: PickupId): void
  reset(): void
  step(dt: number): void
}

export function createFinds(ctx: Ctx, open: ReadonlySet<ZoneId>, boards: ReadonlyMap<WindowId, number>, taken: (p: PickupId) => void): Finds {
  const lying: Find[] = []
  let nextId = 1, last: PickupId | null = null, tide = 0, dropped = 0, wait = 0
  /** Somebody had something on them and it could not be left there: the next one has it. */
  let owed = false
  const floor = new Vector3()

  /** The floor under the body, if the player can walk there. */
  function under(id: number, point: Vector3): Vector3 | null {
    floor.copy(point)
    let known = false
    for (const z of ctx.zombies.list) if (z.id === id) { floor.copy(z.position); known = true; break }
    // Already out of the list: the floor of the player is the best guess.
    if (!known) floor.y = Math.abs(point.y - ctx.player.position.y) < 2.2 ? ctx.player.position.y : point.y - 1
    const zone = ctx.world.zoneAt(floor)
    return zone !== null && open.has(zone) ? floor : null
  }
  /** Just inside the nearest window of the open zones: for what has to be left somewhere when a body fell outside. */
  function indoors(point: Vector3): Vector3 | null {
    let best: Vector3 | null = null, near = Infinity
    for (const w of ctx.world.windows) { const d = w.inside.distanceToSquared(point); if (open.has(w.zone) && d < near) { near = d; best = w.inside } }
    return best
  }
  function weightOf(p: PickupId) {
    if (p === last) return 0
    if (p !== 'boards') return FIND.weight[p]
    let missing = 0
    for (const n of boards.values()) missing += MAX_BOARDS - n
    return missing >= FIND.missing ? FIND.weight.boards : 0
  }
  function draw(): PickupId {
    let sum = 0
    for (const p of ALL) sum += weightOf(p)
    let roll = ctx.random() * sum
    for (const p of ALL) { const w = weightOf(p); if (w > 0 && (roll -= w) < 0) return p }
    return last === 'fullcrate' ? 'doublescrip' : 'fullcrate'
  }

  return {
    tide(n) { tide = n; dropped = 0; owed = false },
    died(id, point, sure) {
      // The chance is drawn for every body, so that where one falls does not change the rest of the run.
      if (ctx.random() < FIND.hope / TIDE.count(tide)) owed = true
      if (!sure && (!owed || wait > 0 || dropped >= FIND.most(tide))) return
      const at = under(id, point) ?? (sure ? indoors(point) : null)
      if (!at) return
      const pickup = sure ?? draw(), find: Find = { id: nextId++, pickup, at: at.clone(), left: FIND.life }
      last = pickup; dropped++; wait = FIND.apart; owed = false
      lying.push(find)
      ctx.bus.emit('pickup:drop', { id: find.id, pickup, at: find.at.clone(), seconds: FIND.life })
    },
    reset() { lying.length = 0; nextId = 1; last = null; tide = dropped = wait = 0; owed = false },
    step(dt) {
      if (wait > 0) wait -= dt
      const p = ctx.player.position
      for (let i = lying.length - 1; i >= 0; i--) {
        const f = lying[i]!
        if (ctx.player.alive && Math.abs(p.y - f.at.y) < FIND.height && Math.hypot(p.x - f.at.x, p.z - f.at.z) < FIND.reach) {
          lying.splice(i, 1)
          ctx.bus.emit('pickup:take', { id: f.id, pickup: f.pickup, at: f.at })
          taken(f.pickup)
        } else if ((f.left -= dt) <= 0) {
          lying.splice(i, 1)
          ctx.bus.emit('pickup:gone', { id: f.id })
        }
      }
    },
  }
}
