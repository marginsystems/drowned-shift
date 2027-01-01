import { expect } from 'vitest'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import type { Slot } from '../../src/weapons/action.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import type { Fitted } from '../../src/weapons/arms.ts'
import type { Model } from '../../src/weapons/assemble.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import type { Key, Reach } from '../../src/weapons/reach.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'
import { gltf, skinned } from './files.ts'
import { V } from './vector.ts'

const arms = skinned('weapons/arms.glb')

export const IDS = Object.keys(HELDS).filter(id => id in GUNS) as WeaponId[]

export interface Look {
  reach: Reach
  last: Record<'left' | 'right', { keys: readonly Key[] | null; t: number }>
  known: Map<string, { model: Model; told: Record<string, Fitted> }>
}

export interface Handled extends ReturnType<typeof createStage> {
  w: ReturnType<typeof createWeapons>
  step(this: void, ticks?: number): void
  slot: Slot
  look: Look
  model: Model
  readonly stage: string
}

export async function play(gun: WeaponId, mag: number, level = 0): Promise<Handled> {
  const s = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(0, 0, 0), 1e6),
    { ctx, keys } = s
  ;(ctx as { assets: unknown }).assets = { gltf: (path: string) => (path === 'weapons/arms.glb' ? arms : gltf(path)) }
  const me = (ctx.player = createPlayer(ctx)),
    w = (ctx.weapons = createWeapons(ctx))
  await me.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  let stage = 'none'
  ctx.bus.on('weapon:reload', e => {
    stage = e.stage
  })
  const step = (ticks = 1) => {
    ctx.now += STEP
    me.step(STEP)
    w.step(STEP)
    if (ticks) {
      me.frame(ticks * STEP, 1)
      w.frame(ticks * STEP, 1)
    }
    for (const k of ['reload', 'swap', 'melee', 'fire', 'aim'] as const) keys.input.pressed(k)
  }
  if (gun !== 'sidearm') w.give(gun)
  for (let i = 0; i < 120; i++) step()
  const slot = w.slots.find(x => x?.id === gun)!
  slot.mag = mag
  slot.level = level
  const look = ctx.scene.getObjectByName('arms in the game')!.userData as Look,
    model = look.known.get(gun)!.model
  return {
    ...s,
    w,
    step,
    slot,
    look,
    model,
    get stage() {
      return stage
    },
  }
}

export const LOWERED: WeaponId[] = IDS.filter(id => Object.keys(HELDS[id].left).length === 1)

export const WAYS: [WeaponId, boolean, number][] = IDS.flatMap(id =>
  (
    [
      [id, true, 0],
      [id, false, 0],
      [id, true, 1],
      [id, false, 1],
    ] as [WeaponId, boolean, number][]
  ).filter(w => (w[1] || GUNS[id].stats.mag > 1) && (!w[2] || !LOWERED.includes(id))),
)

export async function reload(
  id: WeaponId,
  empty: boolean,
  level: number,
  each: (p: Handled, time: number) => void | Promise<void>,
  times = 1,
): Promise<void> {
  const p = await play(id, 2, level)
  for (; times > 0; times--) {
    p.slot.mag = empty ? 0 : id === 'pump' ? 1 : 2
    p.slot.reserve = 60
    p.step()
    await each(p, 0)
    if (p.stage === 'none' || p.stage === 'done') p.keys.tap('reload')
    let after = 0
    for (let i = 1; i < 900 && after < 20; i++) {
      p.step()
      await each(p, i * STEP)
      if (p.stage === 'done' && i > 5) after++
    }
    expect(p.stage).toBe('done')
  }
}

export const pause = (): Promise<void> => new Promise<void>(done => setTimeout(done))
