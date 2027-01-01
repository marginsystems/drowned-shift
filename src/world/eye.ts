import * as THREE from 'three'
import { zoneOf } from './layout.ts'

export const HAZE: Record<string, THREE.Color> = {
  packing: new THREE.Color(0.012, 0.0125, 0.0115),
  cold: new THREE.Color(0.01, 0.018, 0.025),
  boiler: new THREE.Color(0.02, 0.0095, 0.0045),
  slipway: new THREE.Color(0.009, 0.014, 0.017),
}
export const THICK: Record<string, number> = {
  packing: 0.016,
  cold: 0.034,
  boiler: 0.02,
  slipway: 0.018,
  outside: 0.014,
}

interface Eye {
  readonly at: THREE.Vector3
  readonly zone: string
  readonly density: number
  jumped(): boolean
  place(dt: number, tide: number, cut: boolean, drawing: boolean): void
}
export function createEye(camera: THREE.Camera, fog: THREE.FogExp2): Eye {
  const at = new THREE.Vector3(Infinity, 0, 0),
    now = new THREE.Vector3(),
    own = { color: fog.color.clone(), density: fog.density }
  const zone = (p: THREE.Vector3) => zoneOf(p.x, p.z) ?? 'outside'
  const eye = {
    at,
    zone: 'packing',
    get density() {
      return own.density
    },
    jumped() {
      const d = now.setFromMatrixPosition(camera.matrixWorld).distanceTo(at)
      return d > 2 || (d > 0.7 && zone(now) !== eye.zone)
    },
    place(dt: number, tide: number, cut: boolean, drawing: boolean) {
      eye.zone = zone(at.setFromMatrixPosition(camera.matrixWorld))
      const k = cut ? 1 : 1 - Math.exp(-dt * 2.5),
        { r, g, b } = own.color,
        was = own.density,
        c = fog.color
      own.color.lerp(HAZE[eye.zone] ?? HAZE.slipway, k)
      own.density += (THICK[eye.zone] * (1 + tide * 0.9) - was) * k
      if (drawing) {
        c.setRGB(
          Math.max(0, c.r + own.color.r - r),
          Math.max(0, c.g + own.color.g - g),
          Math.max(0, c.b + own.color.b - b),
        )
        fog.density += own.density - was
      } else {
        c.copy(own.color)
        fog.density = own.density
      }
    },
  }
  return eye
}
