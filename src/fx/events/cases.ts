import * as THREE from 'three'
import type { Ctx, WeaponId } from '../../contract.ts'
import type { Debris } from '../debris.ts'
import type { Chance } from './chance.ts'

const CASE: Record<string, 'brass' | 'shell' | null> = {
  sidearm: 'brass',
  carbine: 'brass',
  smg: 'brass',
  lever: 'brass',
  lmg: 'brass',
  pump: 'shell',
  harpoon: null,
  flare: null,
}

const LONG: Record<string, number> = { carbine: 1.5, lever: 1.6, lmg: 1.6 }

const ahead = new THREE.Vector3(),
  right = new THREE.Vector3(),
  above = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

type Eject = (weapon: WeaponId, port: THREE.Vector3 | undefined) => void

export function createCases(ctx: Ctx, debris: Debris, { random, between, spread }: Chance): Eject {
  return (weapon, port) => {
    const kind = CASE[weapon]
    if (!port || !kind) return
    ctx.player.look(ahead)
    right.crossVectors(ahead, up).normalize()
    above.crossVectors(right, ahead)
    const v = ctx.player.velocity,
      out = between(1.4, 2.4),
      high = between(1.1, 2)
    debris.add(
      kind,
      port.x,
      port.y,
      port.z,
      right.x * out + above.x * high + v.x + spread(0.3),
      right.y * out + above.y * high + spread(0.2),
      right.z * out + above.z * high + v.z + spread(0.3),
      between(12, 34) * (random() < 0.5 ? -1 : 1),
      LONG[weapon] ?? 1,
      24,
      random,
    )
  }
}
