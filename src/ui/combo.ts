import type { Ctx } from '../contract.ts'

export interface Combo {
  count: number
  left: number
  over: boolean
  paid: number
  kick: number
  age: number
}

interface ComboTag {
  readonly shown: Readonly<Combo>
  clear(): void
  update(dt: number, seen: number): void
}

export const COMBO = { from: 3, life: 1.6, late: 0.5 } as const
const GONE = 1e9

export function createComboTag(ctx: Ctx): ComboTag {
  const shown: Combo = { count: 0, left: 0, over: false, paid: 0, kick: GONE, age: GONE }
  let ends = 0,
    seconds = 1

  function finish() {
    shown.over = true
    shown.age = 0
  }

  ctx.bus.on('combo', e => {
    if (e.over) {
      if (shown.count && !shown.over) {
        shown.count = Math.max(shown.count, e.count)
        finish()
      }
      return
    }
    if (e.count < COMBO.from) return
    if (!shown.count || shown.over) {
      shown.over = false
      shown.paid = 0
    }
    shown.count = e.count
    shown.kick = 0
    seconds = e.seconds ?? 2
    ends = ctx.now + seconds
  })
  ctx.bus.on('scrip', e => {
    if (e.reason === 'combo') shown.paid += e.amount
  })

  return {
    shown,
    clear() {
      shown.count = 0
      shown.over = false
      shown.age = shown.kick = GONE
    },
    update(dt, seen) {
      shown.kick += dt
      shown.age += seen
      if (shown.count && !shown.over) {
        shown.left = Math.min(1, Math.max(0, (ends - ctx.now) / seconds))
        if (ctx.now > ends + COMBO.late) finish()
      }
      if (shown.over && shown.age >= COMBO.life) {
        shown.count = 0
        shown.over = false
      }
    },
  }
}
