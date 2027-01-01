import type { Surface, ZoneId } from '../../contract.ts'
import { DECK, SEABED, SLIP } from './building.ts'

export interface Floor {
  x0: number
  x1: number
  z0: number
  z1: number
  y: number
  y1: number
  up: 'x' | 'z' | null
  surface: Surface
  zone: ZoneId
}

const flat = (
  zone: ZoneId,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  surface: Surface = 'concrete',
  y = 0,
): Floor => ({ x0, x1, z0, z1, y, y1: y, up: null, surface, zone })
export const STAIRS = {
  boiler: { x0: 20.6, x1: 22.4, z0: 10, z1: 14.6 },
  slipway: { x0: 6.2, x1: 10.8, z0: 3.2, z1: 5 },
}
export const FLOORS: Floor[] = [
  flat('packing', -22, 2, -17, 1),
  flat('cold', -22, -4, 1.4, 17.4, 'ice'),
  flat('boiler', -3.6, 22.4, 5.4, 17.4),
  flat('boiler', -3.6, 2, 1.4, 5.4),
  flat('slipway', 2.4, 22.4, -5, 5),
  flat('slipway', 2.4, 6.5, -17, -5, 'wood'),
  flat('slipway', 13.5, 22.4, -17, -5, 'wood'),
  {
    x0: SLIP.x0,
    x1: SLIP.x1,
    z0: SLIP.bottom,
    z1: SLIP.top,
    y: SEABED,
    y1: 0,
    up: 'z',
    surface: 'concrete',
    zone: 'slipway',
  },
  flat('packing', -18.3, -16.1, 1, 1.4, 'metal'),
  flat('packing', 2, 2.4, -4, -1.2, 'metal'),
  flat('cold', -4, -3.6, 11.8, 14.2, 'metal'),
  flat('boiler', 2.6, 22.4, 8.2, 10, 'metal', DECK),
  flat('boiler', 2.6, 4.6, 5, 8.2, 'metal', DECK),
  flat('slipway', 2.4, 6.2, 3.2, 5, 'metal', DECK),
  { ...STAIRS.boiler, y: DECK, y1: 0, up: 'z', surface: 'metal', zone: 'boiler' },
  { ...STAIRS.slipway, y: DECK, y1: 0, up: 'x', surface: 'metal', zone: 'slipway' },
]

export function heightOn(f: Floor, x: number, z: number): number {
  if (!f.up) return f.y
  const k = f.up === 'x' ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0)
  return f.y + (f.y1 - f.y) * Math.min(1, Math.max(0, k))
}

export function floorAt(x: number, z: number, y: number): { y: number; floor: Floor } | null {
  let best: Floor | null = null,
    top = -Infinity
  for (const f of FLOORS) {
    if (x < f.x0 - 0.02 || x > f.x1 + 0.02 || z < f.z0 - 0.02 || z > f.z1 + 0.02) continue
    const h = heightOn(f, x, z)
    if (h <= y && h > top) {
      top = h
      best = f
    }
  }
  return best && { y: top, floor: best }
}
