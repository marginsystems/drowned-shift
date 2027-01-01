import type { Ctx, Part } from '../../../src/contract.ts'
import type { Hands } from './hands.ts'
import type { CanneryPlayer } from './player.ts'
import type { CanneryWeapons } from './weapons.ts'
import type { CanneryWorld } from './world.ts'
import type { CanneryZombies } from './zombies.ts'

export interface CanneryCtx extends Ctx {
  input: Hands
  world: CanneryWorld
  player: CanneryPlayer
  weapons: CanneryWeapons
  zombies: CanneryZombies
}

export const idle: Part = { init: async () => {}, reset() {}, step() {}, frame() {} }
