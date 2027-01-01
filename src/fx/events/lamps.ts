import * as THREE from 'three'
import type { Ctx, WeaponId } from '../../contract.ts'
import type { Film } from '../film.ts'
import type { Particles } from '../particles.ts'

export const SHOT = {
  decay: 1.2,
  flat: 0.3,
  often: 180,
  rest: 0.5,
  slow: 16,
  first: 7,
  quick: 0.18,
  small: 0.54,
  burst: 1.7,
  near: 1.7,
  keep: 0.87,
  out: 0.06,
}

const MUZZLE = { slow: new THREE.Color(0xffb468), quick: new THREE.Color(0xffe2c0) }

const MOON = new THREE.Color(0xa9c6e6)

const warm = new THREE.Color(),
  spot = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

interface Flare {
  peak: number
  fade: number
  from: number
}

interface Shot extends Flare {
  stay: number
  long: number
}

export interface Fire {
  readonly left: number
  readonly at: THREE.Vector3
}

export interface Lamps {
  readonly muzzle: THREE.PointLight
  readonly blast: THREE.PointLight
  shoot(weapon: WeaponId, at: THREE.Vector3, dir: THREE.Vector3, often: boolean, tight: number): void
  explode(at: THREE.Vector3, peak: number, fade: number): void
  spill(onto: THREE.Color): void
  frame(time: number, real: number, fire: Fire): void
  reset(): void
}

function muzzleAt(s: Shot, age: number) {
  const first = age < s.fade * 3 ? s.peak * Math.exp(-age / s.fade) : 0
  return Math.max(
    first,
    !s.stay
      ? 0
      : age < s.long
        ? s.stay * (1 - ((1 - SHOT.keep) * age) / s.long)
        : age < s.long + SHOT.out * 4
          ? s.stay * SHOT.keep * Math.exp((s.long - age) / SHOT.out)
          : 0,
  )
}

export function createLamps(ctx: Ctx, particles: Particles, film: Film): Lamps {
  const muzzle = new THREE.PointLight(MUZZLE.slow, 0, 16, SHOT.decay),
    blast = new THREE.PointLight(0xff5a30, 0, 14, 2),
    shot: Shot = { peak: 0, fade: 1, from: -9, stay: 0, long: 0 },
    boom: Flare = { peak: 0, fade: 1, from: -9 }
  let fired = -9,
    rose = -9,
    burning = false

  function flare(lamp: THREE.PointLight, s: Flare, at: THREE.Vector3, peak: number, fade: number) {
    lamp.position.copy(at)
    s.peak = peak
    s.fade = fade
    s.from = ctx.now
  }

  function shine(weapon: WeaponId, at: THREE.Vector3, dir: THREE.Vector3, often: boolean, tight: number) {
    const since = ctx.now - fired,
      first = since >= SHOT.rest,
      long = often ? 81 / ctx.weapons.stats[weapon].rpm : 0,
      on = burning && since < long,
      may = ctx.now - rose >= SHOT.rest
    if (first || (!on && may)) rose = ctx.now
    burning = often && (first || on || may)
    muzzle.decay = first ? SHOT.decay : burning ? SHOT.near : SHOT.flat
    muzzle.color.copy(first || burning ? MUZZLE.slow : MUZZLE.quick)

    spot
      .copy(at)
      .addScaledVector(dir, first ? 0.12 : -0.12)
      .addScaledVector(up, first ? 0 : 0.1)
    flare(muzzle, shot, spot, first ? (often ? SHOT.first * tight ** 2 : SHOT.slow) : burning ? 0 : SHOT.quick, 0.045)
    shot.stay = burning ? SHOT.burst * tight ** 2 : 0
    shot.long = long
  }

  function show(i: number, lamp: THREE.PointLight) {
    const p = lamp.position
    particles.flares.value[i].set(p.x, p.y, p.z, lamp.intensity)
    particles.flareColors.value[i].copy(lamp.color)
  }

  return {
    muzzle,
    blast,
    shoot(weapon, at, dir, often, tight) {
      if (!ctx.settings.fewerFlashes) shine(weapon, at, dir, often, tight)
      fired = ctx.now
    },
    explode(at, peak, fade) {
      flare(blast, boom, at, peak, fade)
    },
    spill(onto) {
      if (muzzle.intensity > 0 && !film.glow)
        onto.add(warm.copy(muzzle.color).multiplyScalar(Math.min(muzzle.intensity, SHOT.burst) * 0.03))
    },
    frame(time, real, fire) {
      const since = time - shot.from,
        after = time - boom.from
      muzzle.intensity = since < 0 ? 0 : muzzleAt(shot, since)
      blast.intensity = after < 0 ? 0 : boom.peak * Math.max(0, 1 - after / boom.fade) ** 2

      if (film.glow > 0) {
        muzzle.position.copy(film.lamp)
        muzzle.color.copy(MOON)
        muzzle.decay = 2
        muzzle.intensity = film.glow
      }

      if (fire.left > 0) {
        const k = Math.min(1, fire.left) * (13 + 2 * Math.sin(real * 11) * Math.sin(real * 6.7))
        if (blast.intensity < k) {
          blast.intensity = k
          blast.position.copy(fire.at).y += 0.45
        }
      }
      show(0, muzzle)
      show(1, blast)
    },
    reset() {
      for (const s of [shot, boom]) {
        s.peak = 0
        s.from = -9
      }
      fired = rose = -9
      burning = false
    },
  }
}
