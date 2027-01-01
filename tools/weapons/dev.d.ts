import type { Ctx } from '../../src/contract.ts'
import type { createKeys } from '../../test/player/room.ts'

export interface Dev {
  ctx: Ctx
  keys: ReturnType<typeof createKeys>
  record: [ms: number, late: number][]
  run(n: number): void
  advance(dt: number, paint?: boolean): void
}
export type DevWindow = Window & typeof globalThis & { dev: Dev }
