// The salvage crane: what comes out of the sea and when. index.ts takes the money and hands over the weapon.
import type { Ctx, Spot, WeaponId } from '../contract.ts'
import { CRANE } from './table.ts'

type Stage = 'idle' | 'lift' | 'roll' | 'offer' | 'sunk' | 'move'
export interface Crane {
  readonly stage: Stage
  /** Where it stands, or null when the world has no place for it. */
  readonly spot: Spot | null
  /** What it holds out. */
  readonly weapon: WeaponId | null
  /** Whether there is anything left to draw. */
  stocked(): boolean
  /** It has been paid: up comes the crate. */
  start(): void
  /** The weapon that is held out, once. */
  take(): WeaponId | null
  reset(): void
  step(dt: number): void
}

export function createCrane(ctx: Ctx): Crane {
  let stage: Stage = 'idle',
    left = 0,
    at = 0,
    pulls = 0,
    weapon: WeaponId | null = null
  const spot = () => ctx.world.crates[at] ?? null
  const odds = (id: WeaponId) => {
    const o = ctx.weapons.stats[id]!.crateOdds
    return o > 0 && !ctx.weapons.has(id) ? o : 0
  }

  function draw(): WeaponId | null {
    let sum = 0
    for (const id in ctx.weapons.stats) sum += odds(id)
    let roll = ctx.random() * sum,
      last: WeaponId | null = null
    for (const id in ctx.weapons.stats) {
      const o = odds(id)
      if (o > 0) {
        last = id
        if ((roll -= o) < 0) return id
      }
    }
    return last
  }
  function go(next: Exclude<Stage, 'idle'>, told: WeaponId | null = null) {
    stage = next
    left = CRANE[next]
    ctx.bus.emit('crate', {
      stage: next,
      at: spot()!.position.clone(),
      seconds: left,
      ...(told ? { weapon: told } : {}),
    })
  }

  return {
    get stage() {
      return stage
    },
    get spot() {
      return spot()
    },
    get weapon() {
      return stage === 'offer' ? weapon : null
    },
    stocked() {
      for (const id in ctx.weapons.stats) if (odds(id) > 0) return true
      return false
    },
    start() {
      const risk =
        ctx.world.crates.length > 1 ? Math.min(CRANE.most, Math.max(0, pulls + 1 - CRANE.safe) * CRANE.step) : 0
      pulls++
      weapon = ctx.random() < risk ? null : draw()
      go('lift')
    },
    take() {
      if (stage !== 'offer' || !weapon) return null
      const taken = weapon
      weapon = null
      stage = 'idle'
      ctx.bus.emit('crate', { stage: 'taken', weapon: taken, at: spot()!.position.clone() })
      return taken
    },
    reset() {
      stage = 'idle'
      left = at = pulls = 0
      weapon = null
    },
    step(dt) {
      if (stage === 'idle' || (left -= dt) > 0) return
      if (stage === 'lift') go('roll', weapon)
      else if (stage === 'roll') go(weapon ? 'offer' : 'sunk', weapon)
      else if (stage === 'offer') go('sunk', weapon)
      else if (stage === 'sunk' && !weapon) {
        // Something drowned: it goes to any other place, each as likely.
        at = (at + 1 + Math.floor(ctx.random() * (ctx.world.crates.length - 1))) % ctx.world.crates.length
        pulls = 0
        go('move')
      } else {
        stage = 'idle'
        weapon = null
      }
    },
  }
}
