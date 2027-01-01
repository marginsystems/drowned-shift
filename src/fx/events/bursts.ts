import * as THREE from 'three'
import type { Ctx } from '../../contract.ts'
import { whole } from '../pace.ts'
import { GRAIN, type Grain, type Particles } from '../particles.ts'
import type { Chance } from './chance.ts'

export const CLOSE = { hit: 3, sparks: 1.2, arm: 0.52, dust: 3, wall: 1.2 }

const eye = new THREE.Vector3()

export interface Bursts {
  many: (n: number) => number
  burst: (
    n: number,
    g: Readonly<Grain>,
    at: THREE.Vector3,
    way: THREE.Vector3,
    fast: number,
    wide: number,
    lift?: number,
    around?: number,
  ) => void
  scaled: (g: Readonly<Grain>, k: number) => Grain
  farness: (at: THREE.Vector3, from: number) => number
}

export function createBursts(ctx: Ctx, particles: Particles, { between, spread, turn }: Chance): Bursts {
  const sized: Grain = { ...GRAIN }
  const many = (n: number) => whole(n, ctx.quality === 'low')
  return {
    many,
    burst(n, g, at, way, fast, wide, lift = 0, around = 0) {
      const y = ctx.player.position.y,
        floor = at.y > y - 0.05 ? y + 0.01 : -1e3
      for (let i = many(n); i--;) {
        const v = fast * between(0.35, 1)
        particles.add(
          at.x + spread(around),
          at.y + spread(around),
          at.z + spread(around),
          way.x * v + spread(wide),
          way.y * v + spread(wide) + lift,
          way.z * v + spread(wide),
          g,
          turn(),
          floor,
        )
      }
    },
    scaled(g, k) {
      Object.assign(sized, g)
      sized.size *= k
      sized.grow *= k
      return sized
    },
    farness: (at, from) => Math.min(1, at.distanceTo(ctx.player.eye(eye)) / from),
  }
}
