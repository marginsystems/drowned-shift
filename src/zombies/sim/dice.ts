import { span } from '../ease.ts'
import type { SimCtx } from './context.ts'

export interface Dice {
  chance: (p: number) => boolean
  between: (r: [number, number]) => number
  oneOf: <T>(a: T[]) => T
}

export function createDice(ctx: SimCtx): Dice {
  return {
    chance: p => ctx.random() < p,
    between: r => span(r, ctx.random()),
    oneOf: a => a[Math.floor(ctx.random() * a.length)],
  }
}
