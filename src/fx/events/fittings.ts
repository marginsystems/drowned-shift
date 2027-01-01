import * as THREE from 'three'
import type { Events } from '../../contract.ts'
import type { Debris } from '../debris.ts'
import type { Bursts } from './bursts.ts'
import type { Chance } from './chance.ts'
import { G } from './grains.ts'

const way = new THREE.Vector3(),
  spot = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

interface Fittings {
  breakBoard(e: Events['board:break']): void
  fixBoard(e: Events['board:fix']): void
  openDoor(e: Events['door:open']): void
  moveCrate(e: Events['crate']): void
}

export function createFittings(debris: Debris, { random, between, spread }: Chance, { many, burst }: Bursts): Fittings {
  return {
    breakBoard({ at, dir }) {
      way.copy(dir).setY(0).normalize()
      burst(9, G.splinter, at, way, 3.4, 1.4, 0.9)
      burst(4, G.dust, at, way, 1.4, 0.5)
      for (let i = many(4); i--;)
        debris.add(
          'plank',
          at.x + spread(0.35),
          at.y + spread(0.05),
          at.z + spread(0.35),
          way.x * between(1, 3.2) + spread(0.8),
          between(0.4, 2.4),
          way.z * between(1, 3.2) + spread(0.8),
          spread(12),
          between(0.8, 2.1),
          between(14, 22),
          random,
        )
    },
    fixBoard({ at }) {
      burst(2, G.dust, at, up, 0.5, 0.4)
      burst(2, G.splinter, at, up, 0.8, 0.7)
    },
    openDoor({ at }) {
      for (let i = 0; i < 3; i++) {
        spot.copy(at)
        spot.x += spread(0.8)
        spot.y += between(0.1, 2.2)
        spot.z += spread(0.8)
        burst(3, G.dust, spot, up, 0.5, 0.6)
      }
    },
    moveCrate({ stage, at }) {
      if (stage === 'lift' || stage === 'sunk') burst(10, G.spray, at, up, 2, 0.8, 0.6)
      else if (stage === 'roll') {
        burst(6, G.splinter, at, up, 2, 1.2, 1)
        burst(5, G.brine, at, up, 1.6, 1)
      }
    },
  }
}
