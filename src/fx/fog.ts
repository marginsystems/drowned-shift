import * as THREE from 'three'
import type { Rules } from '../contract.ts'

const THICK = 0.115,
  GLOW = 0.34

const EARLY = 0.35

const IN = 7,
  OUT = 10

export interface Fog {
  readonly level: number
  reset(): void
  step(dt: number, tide: Pick<Rules, 'special' | 'phase'>): void
  put(fog: THREE.FogExp2, light: THREE.Color): void
  back(fog: THREE.FogExp2): void
}

export function createFog(): Fog {
  const own = { color: new THREE.Color(), density: 0 }
  let level = 0
  return {
    get level() {
      return level
    },
    reset() {
      level = 0
    },
    step(dt, { special, phase }) {
      const want = special !== 'fog' ? 0 : phase === 'slack' ? EARLY : 1
      level = want > level ? Math.min(want, level + dt / IN) : Math.max(want, level - dt / OUT)
    },
    put(fog, light) {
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
    back(fog) {
      fog.color.copy(own.color)
      fog.density = own.density
    },
  }
}
