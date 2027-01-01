import * as THREE from 'three'
import type { Ctx, Events, WeaponId } from '../../contract.ts'
import type { Grain, Particles } from '../particles.ts'
import { CLOSE, type Bursts } from './bursts.ts'
import type { Chance } from './chance.ts'
import { dim, G } from './grains.ts'
import { SHOT, type Lamps } from './lamps.ts'

const PELLET = 130,
  TRACER = 190

const FLAME: Record<string, number> = { smg: 0.85, pump: 1.3 }

const small = (g: Readonly<Grain>): Grain => ({ ...g, size: g.size * SHOT.small, grow: g.grow * SHOT.small })
const SMALL = { flash: small(G.flash), flashB: small(G.flashB), glow: small(G.glow) }

const CALM = {
  flash: { ...dim(G.flash, 0.12), size: 0.05, grow: 0.059 },
  flashB: { ...dim(G.flashB, 0.18), size: 0.058, grow: 0.067 },
  glow: { ...dim(G.glow, 0.4), size: G.glow.size * 0.42, grow: G.glow.grow * 0.42 },
}

const muzzle = new THREE.Vector3(),
  way = new THREE.Vector3()

interface Muzzle {
  fire(e: Events['weapon:fire']): void
  pellet(to: THREE.Vector3): void
}

export function createMuzzle(
  ctx: Ctx,
  particles: Particles,
  { random, turn }: Chance,
  { burst, scaled, farness }: Bursts,
  lamps: Lamps,
): Muzzle {
  const barrel = new THREE.Vector3(),
    tracer: Grain = { ...G.tracer },
    pellet: Grain = { ...G.pellet },
    cordite: Grain = { ...G.cordite }

  function flash(weapon: WeaponId, dir: THREE.Vector3, heavy: boolean, free: number) {
    const often = (ctx.weapons.stats[weapon]?.rpm ?? 0) > SHOT.often,
      calm = ctx.settings.fewerFlashes,
      tight = often && !calm ? Math.min(1, Math.max(0.5, free / CLOSE.wall)) : 1,
      g = calm ? CALM : often ? SMALL : G,
      size = farness(muzzle, CLOSE.arm) ** 2 * (calm ? 1 : (FLAME[weapon] ?? 1) * tight)
    particles.add(
      muzzle.x,
      muzzle.y,
      muzzle.z,
      0,
      0,
      0,
      scaled(random() < 0.5 ? g.flash : g.flashB, size * (!calm && often && heavy ? 1.7 : 1)),
      turn(),
    )
    const shell = weapon === 'pump'
    if (shell) barrel.copy(muzzle)
    burst(1, scaled(g.glow, size), muzzle, dir, 0, 0)
    burst(shell ? 11 : heavy ? 5 : 2, G.spark, muzzle, dir, 9, shell ? 2.6 : 1.6)
    burst(
      shell ? 9 : heavy ? 4 : 2,
      G.gunsmoke,
      muzzle,
      dir,
      (shell ? 3.4 : 2.4) * (heavy ? 1.35 : 1),
      shell ? 0.5 : 0.25,
    )
    if (often) {
      cordite.a = G.cordite.a * (1 - 0.6 * ctx.weapons.aiming)
      burst(2, cordite, muzzle, dir, 1.8, 0.3, 0.1)
    }
    lamps.shoot(weapon, muzzle, dir, often, tight)
  }

  function trace(origin: THREE.Vector3, dir: THREE.Vector3, far: number) {
    way.copy(origin).addScaledVector(dir, far).sub(muzzle)
    const long = way.length()
    way.multiplyScalar(TRACER / long)
    tracer.life = Math.min(G.tracer.life, long / TRACER)
    particles.add(muzzle.x, muzzle.y, muzzle.z, way.x, way.y, way.z, tracer, 0)
  }

  return {
    fire({ weapon, origin, dir, muzzle: at }) {
      const quiet = weapon === 'harpoon',
        heavy = weapon === 'pump' || weapon === 'lmg' || weapon === 'lever'
      const far = quiet ? 80 : (ctx.world.ray(origin, dir, 80)?.distance ?? 80)

      muzzle.copy(at)
      const free = far - way.subVectors(muzzle, origin).dot(dir)
      if (quiet) burst(4, G.gunsmoke, muzzle, dir, 2.5, 0.3)
      else flash(weapon, dir, heavy, free)

      if (!quiet && weapon !== 'pump' && far > 5) trace(origin, dir, far)
    },
    pellet(to) {
      way.subVectors(to, barrel)
      if (way.lengthSq() < 1) return
      const long = way.length()
      way.multiplyScalar(PELLET / long)
      pellet.life = Math.min(G.pellet.life, long / PELLET)
      particles.add(barrel.x, barrel.y, barrel.z, way.x, way.y, way.z, pellet, 0)
    },
  }
}
