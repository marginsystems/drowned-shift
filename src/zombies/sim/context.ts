import type { Ctx, Stations } from '../../contract.ts'

export type SimCtx = Pick<Ctx, 'bus' | 'now' | 'random' | 'world' | 'player' | 'rules'> & {
  stations?: Pick<Stations, 'grip'>
}

export interface Clock {
  tick: number
}
