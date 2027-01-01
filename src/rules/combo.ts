import { Vector3 } from 'three'
import type { Ctx, Events } from '../contract.ts'
import { COMBO, MOMENT } from './table.ts'

type Kind = Events['moment']['kind']
const ORDER: readonly Kind[] = ['last', 'multi', 'close', 'combo']

export interface Water {
  tide: number
  left: number
  slack: number
}

interface Combo {
  readonly best: number
  reset(): void
  last(e: Events['zombie:die']): void
  kill(e: Events['zombie:die']): void
  end(): void
  step(water: Water): void
}

export function createCombo(ctx: Ctx, pay: (scrip: number, at: Vector3) => void): Combo {
  const at = new Vector3()
  let count = 0,
    until = 0,
    grown = false
  let earned = ORDER.length,
    id = 0
  const place = new Vector3(),
    dir = new Vector3()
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

  function safe({ slack }: Water) {
    if (slack < MOMENT.safe || !ctx.player.alive || ctx.player.health <= 0) return false
    for (const z of ctx.zombies.list) if (z.state !== 'dying' && z.state !== 'gone') return false
    return true
  }

  const combo = {
    best: 0,
    reset() {
      count = 0
      grown = false
      earned = ORDER.length
      free = -Infinity
      downs.fill(-Infinity)
      combo.best = 0
    },
    last(e: Events['zombie:die']) {
      mark(e)
      earn('last')
    },
    kill(e: Events['zombie:die']) {
      if (count > 0 && ctx.now > until) combo.end()
      count++
      grown = true
      until = ctx.now + COMBO.window(count)
      at.copy(e.point)
      mark(e)
      downs.copyWithin(0, 1)
      downs[downs.length - 1] = ctx.now
      const { health } = ctx.player
      if (ctx.now - downs[0] <= MOMENT.span + 1e-6) earn('multi')
      if (health > 0 && health <= MOMENT.health && near()) earn('close')
      if (count === MOMENT.first || count % MOMENT.every === 0) earn('combo')
    },
    end() {
      const n = count
      count = 0
      grown = false
      if (n < 2) return
      combo.best = Math.max(combo.best, n)
      ctx.bus.emit('combo', { count: n, at: at.clone(), over: true })
      if (COMBO.pay(n) > 0) pay(COMBO.pay(n), at.clone())
    },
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
