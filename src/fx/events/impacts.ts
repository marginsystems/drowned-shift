import * as THREE from 'three'
import type { Ctx, Surface, WeaponId } from '../../contract.ts'
import { MARK } from '../atlas.ts'
import type { Bit, Debris } from '../debris.ts'
import type { Marks } from '../marks.ts'
import type { Grain } from '../particles.ts'
import { CLOSE, type Bursts } from './bursts.ts'
import type { Chance } from './chance.ts'
import { G } from './grains.ts'

const HOLE: Record<string, number> = {
  sidearm: 0.9,
  smg: 0.85,
  pump: 0.6,
  lever: 1.25,
  lmg: 1.1,
  harpoon: 1.5,
  knife: 0.9,
}

interface Stuff {
  r: number
  g: number
  b: number
  bit: Bit
  size: number
}

const WOOD: Stuff = { r: 0.8, g: 0.66, b: 0.46, bit: 'plank', size: 0.42 },
  BRICK: Stuff = { r: 1, g: 0.94, b: 0.86, bit: 'stone', size: 0.012 },
  CONCRETE: Stuff = { r: 0.95, g: 0.98, b: 1, bit: 'stone', size: 0.012 }

const isHard = (surface: Surface) => surface === 'metal' || surface === 'brick' || surface === 'concrete'

const from = new THREE.Vector3(),
  back = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

interface Impacts {
  hit(at: THREE.Vector3, normal: THREE.Vector3, surface: Surface, weapon: WeaponId): void
  reset(): void
}

export function createImpacts(
  ctx: Ctx,
  marks: Marks,
  debris: Debris,
  { random, between, spread, turn }: Chance,
  { many, burst, scaled, farness }: Bursts,
): Impacts {
  const cloud: Grain = { ...G.cloud }
  let hung = 0,
    dusted = -9

  function crumble(n: THREE.Vector3, k: number, stuff: Stuff) {
    const near = farness(from, CLOSE.dust),
      dust = (g: Readonly<Grain>, much: number, fast: number, wide: number, lift = 0) => {
        const s = scaled(g, near)
        s.r *= stuff.r
        s.g *= stuff.g
        s.b *= stuff.b
        burst(much * k, s, from, n, fast * near, wide * near, lift * near)
      }
    dust(G.jet, 5, 3.6, 0.55)
    dust(G.crumb, 2, 0.35, 0.12)

    hung = hung * Math.exp((dusted - ctx.now) * 1.6) + k
    dusted = ctx.now
    cloud.a = G.cloud.a / Math.max(1, hung)
    dust(cloud, 3, 1.2, 0.5)
    for (let i = many(2 * k); i--;) {
      const v = between(0.8, 2.4)
      debris.add(
        stuff.bit,
        from.x,
        from.y,
        from.z,
        n.x * v + spread(0.7),
        n.y * v + between(0.1, 1.5),
        n.z * v + spread(0.7),
        spread(22),
        stuff.size * between(0.6, 1.4),
        between(12, 20),
        random,
      )
    }
  }

  function chips(n: THREE.Vector3, k: number, big: number) {
    const near = farness(from, CLOSE.dust)
    burst(9 * k * near, scaled(G.chip, near), from, n, 3.4 * big * near, 1.4 * near, 0.9 * near)
  }

  function grind(at: THREE.Vector3, n: THREE.Vector3, surface: Surface) {
    const calm = ctx.settings.fewerFlashes
    back.copy(n).multiplyScalar(0.7)
    back.y -= 0.55
    if (surface === 'water') {
      burst(7, G.drop, from, up, 3, 0.8, 1)
      return
    }
    if (surface === 'flesh') return
    if (isHard(surface))
      burst(
        (surface === 'metal' ? 13 : 5) * (calm ? 0.3 : 1),
        scaled(G.spark, calm ? 0.6 : 1),
        from,
        back,
        5.2,
        1.3,
        0.5,
      )
    if (surface === 'wood') {
      burst(7, G.splinter, from, back, 3.2, 1, 0.6)
      burst(2, G.dust, from, back, 1.2, 0.4)
    } else if (surface !== 'metal') burst(3, scaled(G.dust, 0.6), from, back, 1.3, 0.4)
    marks.add(at, n, 0.055, between(-0.35, 0.35), surface === 'metal' ? MARK.dent : MARK.torn, 1, 1, 1, 0, 0)
  }

  function slash(at: THREE.Vector3, n: THREE.Vector3, surface: Surface) {
    if (isHard(surface)) burst(5, G.spark, from, n, 2.6, 1.6, 0.4)
    else if (surface === 'wood') burst(2, G.splinter, from, n, 1.4, 0.7, 0.4)
    if (surface !== 'water' && surface !== 'flesh') marks.add(at, n, 0.05, between(-0.6, 0.6), MARK.torn, 1, 1, 1, 0, 0)
  }

  function bullet(at: THREE.Vector3, n: THREE.Vector3, surface: Surface, weapon: WeaponId) {
    const big = HOLE[weapon] ?? 1,
      k = weapon === 'pump' ? 0.4 : 1
    const mark = (tile: number, size: number, r = 1, g = 1, b = 1) =>
      marks.add(at, n, size * big * between(0.85, 1.15), turn(), tile, r, g, b, 0, 0)
    switch (surface) {
      case 'metal':
        burst(9 * farness(from, CLOSE.sparks), G.spark, from, n, 5.5 * big, 2.2, 0.6)
        if (!ctx.settings.fewerFlashes) burst(1, scaled(G.glow, farness(from, CLOSE.hit)), from, n, 0, 0)
        burst(1, G.gunsmoke, from, n, 0.5, 0.1)
        burst(4 * k, G.flake, from, n, 2.2, 0.9, 0.5)
        mark(MARK.dent, 0.075)
        break
      case 'wood':
        burst(9 * k, G.splinter, from, n, 3.4 * big, 1.4, 0.9)
        crumble(n, k * 0.7, WOOD)
        mark(MARK.torn, 0.12)
        break
      case 'water':
        burst(9, G.drop, from, up, 3.4 * big, 0.7, 1)
        burst(2, G.splash, from, up, 1.8, 0.2)
        burst(1, G.ring, from, up, 0, 0)
        break
      case 'ice':
        burst(6, G.shard, from, n, 2.6 * big, 1.2, 0.7)
        burst(3, G.frost, from, n, 1, 0.3)
        mark(MARK.frost, 0.13)
        break
      case 'glass':
        burst(8, G.shard, from, n, 2.4 * big, 1.1, 0.5)
        mark(MARK.crack, 0.12)
        break
      case 'flesh':
        if (ctx.settings.gore) {
          burst(2, G.haze, from, n, 0.8, 0.2)
          burst(4, G.clot, from, n, 1.8, 0.8, 0.5)
        }
        burst(ctx.settings.gore ? 3 : 7, G.brine, from, n, 1.8, 0.8, 0.5)
        break
      case 'brick':
        chips(n, k, big)
        crumble(n, k, BRICK)
        burst(2 * farness(from, CLOSE.sparks), G.spark, from, n, 4, 2)
        mark(MARK.brick, 0.15, 1.05, 0.98, 0.9)
        break
      case 'concrete':
      default:
        chips(n, k, big)
        crumble(n, k, CONCRETE)
        burst(2 * farness(from, CLOSE.sparks), G.spark, from, n, 4.5, 2)
        mark(random() < 0.5 ? MARK.hole : MARK.holeB, 0.13)
    }
  }

  return {
    hit(at, normal, surface, weapon) {
      if (weapon === 'flare') return
      from.copy(at).addScaledVector(normal, 0.02)
      if (weapon === 'saw') grind(at, normal, surface)
      else if (weapon === 'knife' || weapon === 'machete' || weapon === 'cleaver') slash(at, normal, surface)
      else bullet(at, normal, surface, weapon)
    },
    reset() {
      hung = 0
      dusted = -9
    },
  }
}
