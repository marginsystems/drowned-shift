import * as THREE from 'three'
import type { Events } from '../../contract.ts'
import { BONE } from '../fall/body.ts'
import { P } from '../points.ts'
import type { SimCtx } from './context.ts'
import type { Drowned } from './drowned.ts'

const LANDS = [[P.pelvis, P.chest, P.armL, P.armR, P.thighL, P.thighR], [P.handL], [P.handR], [P.calfL], [P.calfR]],
  LAND: Events['zombie:land'] = { id: 0, part: 'body', at: new THREE.Vector3(), surface: 'concrete', speed: 0 }

export function createLanding(ctx: SimCtx): (z: Drowned) => void {
  return function landed(z: Drowned) {
    const f = z.fall
    for (let p = 0; p < LANDS.length; p++) {
      if (f.told & (1 << p)) continue
      let i = -1
      for (const k of LANDS[p]) if (f.fell & (1 << k) && !z.gone[BONE[k]] && (i < 0 || f.speed[k] > f.speed[i])) i = k
      if (i < 0) continue
      f.told |= 1 << p
      if (z.alive) continue
      LAND.id = z.id
      LAND.part = p ? (p < 3 ? 'hand' : 'knee') : 'body'
      LAND.at.set(f.x[i * 3], f.floor[i], f.x[i * 3 + 2])
      LAND.surface = f.under[i]
      LAND.speed = f.speed[i]
      ctx.bus.emit('zombie:land', LAND)
    }
  }
}
