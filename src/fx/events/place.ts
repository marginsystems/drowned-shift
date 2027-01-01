import * as THREE from 'three'
import type { Ctx } from '../../contract.ts'
import { SEA } from '../film.ts'
import type { Fog } from '../fog.ts'
import type { Particles } from '../particles.ts'
import type { Bursts } from './bursts.ts'
import type { Chance } from './chance.ts'
import type { Drips } from './drips.ts'
import { G } from './grains.ts'
import type { Lamps } from './lamps.ts'

const MIST = { sea: 0.6, cold: 0.18, inside: 0.05 }

const AIR = {
    inside: new THREE.Color(0.2, 0.22, 0.22),
    cold: new THREE.Color(0.16, 0.24, 0.34),
    warm: new THREE.Color(0.34, 0.2, 0.1),
    sea: new THREE.Color(0.13, 0.18, 0.23),
  },
  NEAR = {
    inside: new THREE.Color(0.099, 0.087, 0.066),
    cold: new THREE.Color(0.051, 0.068, 0.084),
    warm: new THREE.Color(0.054, 0.032, 0.017),
    sea: new THREE.Color(0.06, 0.075, 0.087),
  }

type Kind = keyof typeof AIR

const eye = new THREE.Vector3(),
  spot = new THREE.Vector3(),
  way = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

interface Place {
  readonly air: THREE.Color
  readonly sea: boolean
  tide(n: number): void
  light(dt: number): void
  growl(at: THREE.Vector3): void
  step(dt: number): void
  reset(): void
}

interface Parts {
  particles: Particles
  onCases: { value: THREE.Color }
  chance: Chance
  bursts: Bursts
  lamps: Lamps
  drips: Drips
  fog: Fog
}

export function createPlace(ctx: Ctx, { particles, onCases, chance, bursts, lamps, drips, fog }: Parts): Place {
  const { random, between, spread, turn } = chance,
    { burst } = bursts
  const air = AIR.inside.clone(),
    near = NEAR.inside.clone()
  let zone = '',
    kind: Kind = 'inside',
    sea = false,
    cold = false,
    tide = 0,
    looked = 0,
    breathe = 0,
    mist = 0

  function look() {
    const id = ctx.world.zoneAt(ctx.player.position)
    if (id !== null && id !== zone) zone = id
    sea = SEA.test(zone)
    cold = /cold|freez/i.test(zone)
    kind = sea ? 'sea' : cold ? 'cold' : /boil|furnace/i.test(zone) ? 'warm' : 'inside'
  }

  function drift() {
    ctx.player.eye(eye)
    way.set(spread(1), 0, spread(1)).normalize()
    const far = between(1.5, 7),
      hit = ctx.world.ray(eye, way, far + 1.2),
      d = hit ? hit.distance - 1.2 : far
    if (d <= 0.8) return
    spot.copy(eye).addScaledVector(way, d)
    spot.y = ctx.player.position.y + 0.3
    particles.add(spot.x, spot.y, spot.z, spread(0.12), 0.01, spread(0.12), G.fog, turn(), ctx.player.position.y)
  }

  function exhale() {
    const run = Math.hypot(ctx.player.velocity.x, ctx.player.velocity.z)
    breathe = run > 4.6 ? 1.1 : run > 1 ? 2.2 : 3.2
    ctx.player.eye(eye)
    ctx.player.look(way)
    eye.addScaledVector(way, 0.3)
    eye.y -= 0.1
    burst(4, G.breath, eye, way, 0.9, 0.14)
  }

  return {
    air,
    get sea() {
      return sea
    },
    tide(n) {
      tide = n
    },
    light(dt) {
      air.lerp(AIR[kind], 1 - Math.exp(-dt * 0.8))
      near.lerp(NEAR[kind], 1 - Math.exp(-dt * 5))
      particles.light.value.copy(near).lerp(air, fog.level * 0.5)
      onCases.value.copy(particles.light.value)
      lamps.spill(onCases.value)
    },
    growl(at) {
      if (!cold || !ctx.zombies.alive) return
      spot.copy(at)
      if (spot.y < 0.8) spot.y += 1.55
      burst(2, G.breath, spot, up, 0.25, 0.25)
    },
    step(dt) {
      if ((looked += dt) > 0.25) {
        looked = 0
        look()

        mist += (sea ? MIST.sea : cold ? MIST.cold : MIST.inside * Math.min(tide, 6)) + fog.level * 0.5
        if (mist > 1) {
          mist = 0
          drift()
        }
        if (sea && random() < 0.1) drips.wet(0.25)
      }
      if (cold && ctx.player.alive && (breathe -= dt) < 0) exhale()
    },
    reset() {
      breathe = looked = mist = tide = 0
    },
  }
}
