import { Vector3 } from 'three'
import { expect } from 'vitest'
import type { HitPart } from '../../src/contract.ts'
import type { Drowned } from '../../src/zombies/sim/drowned.ts'
import { stage, type Stage, type StageOptions } from './stage.ts'

export function hunter(o: StageOptions = {}): { s: Stage; z: Drowned } {
  const s = stage({ boards: 0, ...o })
  s.spawn('w1')
  const z = s.sim.list[0]
  for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
  s.run(0.8)
  expect(z.alive).toBe(true)
  return { s, z }
}

export function shoot(s: Stage, z: Drowned, bone: number, from: Vector3, damage: number, push: number): HitPart {
  const at = new Vector3().fromArray(z.wp, bone * 3),
    o = at
      .clone()
      .addScaledVector(from, 2)
      .add(new Vector3(0, 0.02, 0)),
    dir = at.clone().sub(o).normalize(),
    hit = s.sim.ray(o, dir, 5).find(h => h.id === z.id)
  expect(hit).toBeTruthy()
  s.sim.damage(hit!, damage, { weapon: 'sidearm', dir, push, by: 'gun' })
  return hit!.part
}
