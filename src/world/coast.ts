import * as THREE from 'three'
import { BUILDING, SLIP } from './layout.ts'

const feet: [number, number, number][] = [
  [-17, -27, 0.17],
  [-14.6, -28, 0.17],
  [-12.2, -28.6, 0.17],
  [-6.4, -29, 0.17],
  [-3.9, -29.4, 0.17],
  [18.4, -27, 0.17],
  [20.6, -28.4, 0.17],
  [26, -29, 0.17],
  [26.5, -21.7, 0.65],
  [29.5, -22.4, 0.65],
  [32.4, -23.1, 0.65],
  [35.3, -23.8, 0.65],
  [38.3, -24.5, 0.65],
  [27.6, -17.6, 1.5],
  [22.4, -22.6, 1.2],
  [2, -23.2, 1.5],
  [-6, -23.6, 1.25],
  [-12.6, -24, 1.5],
  [-20.4, -23.6, 1.5],
  [-26, -20.8, 1.6],
]
export function offshore(x: number, z: number): number {
  if (z < -35 || z > -12) return 6
  const shore = Math.hypot(Math.max(0, BUILDING.x0 - x, x - BUILDING.x1), Math.min(0, z - BUILDING.z0)) - 4.9
  const wall = Math.min(Math.abs(x - SLIP.x0 + 0.3), Math.abs(x - SLIP.x1 - 0.3)) - 0.3
  let d = Math.min(
    6,
    Math.hypot(Math.max(wall, 0), Math.min(z + 25, 0)),
    Math.max(shore, Math.min(x - SLIP.x0, SLIP.x1 - x)),
  )
  for (const [px, pz, radius] of feet)
    if (Math.abs(x - px) < d + radius) d = Math.min(d, Math.hypot(x - px, z - pz) - radius)
  return Math.max(0, d)
}

export function coast(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(96, 64, 240, 160).rotateX(-Math.PI / 2).translate(12, 0, -38)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    p.setXYZ(
      i,
      Math.abs(x - 12) > 47.9 ? Math.sign(x) * 800 : x,
      offshore(x, z),
      Math.abs(z + 38) > 31.9 ? (z < -38 ? -800 : 800) : z,
    )
  }
  return g
}

export const SWELL = `
uniform float wTime;
const vec2 buoy = vec2(12.0, -37.0);
vec3 train(vec2 p, vec2 k, float amplitude) {
	float phase = dot(k, p) - wTime * sqrt(9.81 * length(k));
	return amplitude * vec3(sin(phase), -cos(phase) * k);
}
vec3 swell(vec2 p) {
	return train(p, vec2(0.19, 0.53), 0.16) + train(p, vec2(-0.51, 0.76), 0.076) + train(p, vec2(1.36, 0.56), 0.033);
}
`
