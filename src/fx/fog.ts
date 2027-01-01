// The fog of a fog tide. The world has a thin haze of its own and eases it all the time. This one lies on top of it only while the
// scene is drawn, so that the two never pull at the same number.
import * as THREE from 'three'
import type { Rules } from '../contract.ts'

/** At its thickest a shape at 8 m is half gone and one at 16 m is gone. GLOW: how much of the light that the place gives to smoke. */
const THICK = 0.115,
  GLOW = 0.34
/** How much of it lies there in the slack water before the tide. */
const EARLY = 0.35
/** Seconds from nothing to all of it, and back. */
const IN = 7,
  OUT = 10

export function createFog() {
  const own = { color: new THREE.Color(), density: 0 } // the world's, while ours is on
  let level = 0
  return {
    get level() {
      return level
    },
    reset() {
      level = 0
    },
    step(dt: number, { special, phase }: Pick<Rules, 'special' | 'phase'>) {
      const want = special !== 'fog' ? 0 : phase === 'slack' ? EARLY : 1
      level = want > level ? Math.min(want, level + dt / IN) : Math.max(want, level - dt / OUT)
    },
    /** light: what the place gives to smoke and dust. It has to be drawn between put() and back(). */
    put(fog: THREE.FogExp2, light: THREE.Color) {
      own.color.copy(fog.color)
      own.density = fog.density
      if (level <= 0) return
      const k = level * level * (3 - 2 * level)
      fog.density += (Math.max(THICK, fog.density) - fog.density) * k
      fog.color.setRGB(
        fog.color.r + (light.r * GLOW - fog.color.r) * k,
        fog.color.g + (light.g * GLOW - fog.color.g) * k,
        fog.color.b + (light.b * GLOW - fog.color.b) * k,
      )
    },
    back(fog: THREE.FogExp2) {
      fog.color.copy(own.color)
      fog.density = own.density
    },
  }
}
