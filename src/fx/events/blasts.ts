import * as THREE from 'three'
import type { Ctx, Hit } from '../../contract.ts'
import { MARK } from '../atlas.ts'
import type { Look } from '../frame.ts'
import type { Marks } from '../marks.ts'
import type { Particles } from '../particles.ts'
import type { Bursts } from './bursts.ts'
import { TAU, type Chance } from './chance.ts'
import type { Drips } from './drips.ts'
import { dim, G } from './grains.ts'
import type { Fire, Lamps } from './lamps.ts'

const CALM_FIRE = dim(G.fire, 0.3)

const lamp = new THREE.Vector3(),
  way = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

interface Blasts {
  readonly fire: Fire
  boom(at: THREE.Vector3, radius: number): void
  step(dt: number): void
  reset(): void
}

interface Parts {
  particles: Particles
  marks: Marks
  chance: Chance
  bursts: Bursts
  lamps: Lamps
  drips: Drips
  look: Look
}

export function createBlasts(ctx: Ctx, { particles, marks, chance, bursts, lamps, drips, look }: Parts): Blasts {
  const { random, between, turn } = chance,
    { many, burst } = bursts
  const fire = { left: 0, at: new THREE.Vector3() }

  function scorch(hit: Hit, k: number, reach: number) {
    marks.add(hit.point, hit.normal, 1.5 * k * (1 - 0.6 * (hit.distance / reach)), turn(), MARK.burn, 1, 1, 1, 0, 0)
  }

  function ring(at: THREE.Vector3, k: number) {
    for (let n = many(18), m = n; n--;) {
      const t = (n / m) * TAU,
        v = between(5, 7.5) * k
      particles.add(at.x, at.y + 0.08, at.z, Math.cos(t) * v, 0.35, Math.sin(t) * v, G.dust, turn(), at.y + 0.01)
    }
  }

  return {
    fire,
    boom(at, radius) {
      const k = radius / 3,
        calm = ctx.settings.fewerFlashes,
        reach = radius * 0.6
      if (!calm) particles.add(at.x, at.y, at.z, 0, 0, 0, G.boom, turn())
      burst(14 * k, calm ? CALM_FIRE : G.fire, at, up, 2.4, 2.8 * k, 0, 0.3)
      burst(26 * k, G.spark, at, up, 5, 7, 1.5)
      burst(16 * k, G.ember, at, up, 3.5, 3.4, 1.5)
      burst(10 * k, G.smoke, at, up, 1.8, 1.8, 0, 0.5)
      if (!calm) lamps.explode(lamp.copy(at).setY(at.y + 0.25), 320 * k, 1.1)

      for (let i = 0; i < 5; i++) {
        way.set(i ? Math.cos(i * 1.57 + 0.4) : 0, i ? -0.25 : -1, i ? Math.sin(i * 1.57 + 0.4) : 0).normalize()
        const hit = ctx.world.ray(at, way, reach)
        if (!hit || hit.surface === 'water') {
          if (hit) burst(14, G.drop, hit.point, up, 5, 1.6, 1.5)
          continue
        }
        scorch(hit, k, reach)
        if (i) continue
        fire.left = 2.4
        fire.at.copy(hit.point).y += 0.06
        ring(hit.point, k)
      }
      const far = at.distanceTo(ctx.player.position)
      if (far < radius * 1.6) {
        look.jolt = Math.max(look.jolt, 0.6 * (1 - far / (radius * 1.6)))
        drips.wet(0.4)
      }
    },
    step(dt) {
      if (fire.left <= 0) return
      fire.left -= dt
      if (random() < 0.75) burst(1, G.burn, fire.at, up, 1.3, 0.25, 0.2, 0.2)
      if (random() < 0.16) burst(1, G.smoke, fire.at, up, 1.3, 0.7, 0, 0.3)
      if (random() < 0.5) burst(1, G.ember, fire.at, up, 2, 1.4, 1)
    },
    reset() {
      fire.left = 0
    },
  }
}
