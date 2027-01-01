// Kills in a row, and when the game has earned a moment of slow motion or a shot from elsewhere. It only tells: fx, ui and sound
// make something of it. No chance and no setting in here, so that a run is the same whatever they do.
import { Vector3 } from 'three'
import type { Ctx, Events } from '../contract.ts'
import { COMBO, MOMENT } from './table.ts'

type Kind = Events['moment']['kind']
/** When several fall together the first of these is the one that counts. */
const ORDER: readonly Kind[] = ['last', 'multi', 'close', 'combo']
/** What the tide is doing, asked at the end of a step. */
export interface Water {
  tide: number
  /** Still to come or up. */ left: number
  /** Seconds until the next one, 0 while it is on, so that nothing is safe then. */ slack: number
}

export function createCombo(ctx: Ctx, pay: (scrip: number, at: Vector3) => void) {
  const at = new Vector3()
  /** The combo now, when it runs out, and whether it has grown since it was last told. */
  let count = 0,
    until = 0,
    grown = false
  /** The best kind of moment that this step has earned, and the last body of it: which one, where, and the way it was hit. */
  let earned = ORDER.length,
    id = 0
  const place = new Vector3(),
    dir = new Vector3()
  /** When the next moment may come, and when the last few went down, the oldest first. */
  let free = -Infinity
  const downs = new Float64Array(MOMENT.multi)

  function mark(e: Events['zombie:die']) {
    id = e.id
    place.copy(e.point)
    dir.copy(e.dir)
  }
  const earn = (kind: Kind) => {
    earned = Math.min(earned, ORDER.indexOf(kind))
  }
  /** At arm's length, whatever part of it was hit. */
  function near() {
    const p = ctx.player.position
    let from: Vector3 = place
    for (const z of ctx.zombies.list)
      if (z.id === id) {
        from = z.position
        break
      }
    return Math.hypot(from.x - p.x, from.z - p.z) <= MOMENT.near && Math.abs(from.y - p.y) < 2
  }
  /** Nobody at all is up, also nobody whom the tide does not know, nobody comes for a while, and the player is not on the floor. */
  function safe({ slack }: Water) {
    if (slack < MOMENT.safe || !ctx.player.alive || ctx.player.health <= 0) return false
    for (const z of ctx.zombies.list) if (z.state !== 'dying' && z.state !== 'gone') return false
    return true
  }

  const combo = {
    /** The best one of the run, 0 without any. */
    best: 0,
    reset() {
      count = 0
      grown = false
      earned = ORDER.length
      free = -Infinity
      downs.fill(-Infinity)
      combo.best = 0
    },
    /** Nobody of this tide is left, whatever put the last one down. */
    last(e: Events['zombie:die']) {
      mark(e)
      earn('last')
    },
    /** The player has put one down. */
    kill(e: Events['zombie:die']) {
      // Kills come before the step of the rules, so time may have run out in this very step.
      if (count > 0 && ctx.now > until) combo.end()
      count++
      grown = true
      until = ctx.now + COMBO.window(count)
      at.copy(e.point)
      mark(e)
      downs.copyWithin(0, 1)
      downs[downs.length - 1] = ctx.now
      const { health } = ctx.player
      if (ctx.now - downs[0]! <= MOMENT.span + 1e-6) earn('multi')
      if (health > 0 && health <= MOMENT.health && near()) earn('close')
      if (count === MOMENT.first || count % MOMENT.every === 0) earn('combo')
    },
    /** Time has run out, the player is hurt, or the run is over. */
    end() {
      const n = count
      count = 0
      grown = false
      if (n < 2) return
      combo.best = Math.max(combo.best, n)
      ctx.bus.emit('combo', { count: n, at: at.clone(), over: true })
      if (COMBO.pay(n) > 0) pay(COMBO.pay(n), at.clone())
    },
    /** After the tide has taken its step. */
    step(water: Water) {
      if (grown && count > 1) ctx.bus.emit('combo', { count, at: at.clone(), seconds: until - ctx.now })
      grown = false
      if (count > 0 && ctx.now > until) combo.end()
      const kind = ORDER[earned]
      if (!kind) return
      earned = ORDER.length
      if (ctx.now < free || (kind !== 'last' && water.left <= MOMENT.keep(water.tide))) return
      free = ctx.now + MOMENT.apart
      ctx.bus.emit('moment', { kind, at: place.clone(), id, dir: dir.clone(), safe: safe(water) })
    },
  }
  return combo
}
