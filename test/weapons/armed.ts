import type * as THREE from 'three'
import { STEP, type Ctx } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { box, createStage } from '../player/room.ts'
import { V } from './vector.ts'

type Stage = ReturnType<typeof createStage>

interface Armed extends Stage {
  run(this: void, seconds: number): void
  w: Ctx['weapons']
}

export const range = (places: THREE.Vector3[], wall = -30, rail = 0): Stage =>
  createStage(
    [
      box(-20, -1, -40, 20, 0, 20),
      box(-20, 0, wall - 0.2, 20, 4, wall, 'metal'),
      ...(rail ? [box(-20, rail, -0.54, 20, rail + 0.04, -0.5, 'metal')] : []),
    ],
    places,
    V(0, 0, 0),
    1e6,
  )

export async function armed(places: THREE.Vector3[] = [V(0, 0, -4)], wall = -30, rail = 0): Promise<Armed> {
  const s = range(places, wall, rail),
    { ctx } = s
  ctx.player = createPlayer(ctx)
  ctx.weapons = createWeapons(ctx)
  await ctx.player.init()
  await ctx.weapons.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const run = (seconds: number) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      ctx.player.step(STEP)
      ctx.weapons.step(STEP)
    }
  }
  return { ...s, run, w: ctx.weapons }
}
