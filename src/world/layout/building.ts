import type { ZoneId } from '../../contract.ts'

export type V3 = readonly [number, number, number]

export const FACE = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 } as const
export const WALL = 0.4
export const DECK = 3.2
export const APRON = 0,
  SEABED = -3.2
export const SHORE = { flat: 1.6, end: 7.9 }
export const WATER = { calm: -1.2, high: -0.15 }
export const BUILDING = { x0: -22.4, x1: 22.8, z0: -17.4, z1: 17.8 }
export const WINDOW = { width: 1.6, sill: 1.0, top: 2.4 }
export const SLIP = { x0: 6.5, x1: 13.5, top: -5, bottom: -24, boom: -11, mouth: 4.2 }

interface Zone {
  id: ZoneId
  label: string
  ceiling: number
  rects: [number, number, number, number][]
}
export const ZONES: Zone[] = [
  { id: 'packing', label: 'Packing floor', ceiling: 5.6, rects: [[-22.2, 2.2, -17.2, 1.2]] },
  { id: 'cold', label: 'Cold store', ceiling: 3.4, rects: [[-22.2, -3.8, 1.2, 17.6]] },
  {
    id: 'boiler',
    label: 'Boiler house',
    ceiling: 7.5,
    rects: [
      [-3.8, 22.6, 5.2, 17.6],
      [-3.8, 2.2, 1.2, 5.2],
    ],
  },
  { id: 'slipway', label: 'Slipway', ceiling: 7.5, rects: [[2.2, 22.6, -17.2, 5.2]] },
]

export function zoneOf(x: number, z: number): ZoneId | null {
  for (const zone of ZONES)
    for (const [x0, x1, z0, z1] of zone.rects) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return zone.id
  if (x >= SLIP.x0 && x <= SLIP.x1 && z >= SLIP.bottom && z <= SLIP.top) return 'slipway'
  return null
}

export const slipFloor = (z: number): number =>
  Math.max(SEABED, Math.min(0, (z - SLIP.top) * (-SEABED / (SLIP.top - SLIP.bottom))))

export function outsideGround(x: number, z: number): number {
  const { x0, x1, z0, z1 } = BUILDING
  if (x > SLIP.x0 && x < SLIP.x1 && z < z0 + 1) return slipFloor(z)
  const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
  return Math.max(SEABED, APRON - (Math.max(0, d - SHORE.flat) * (APRON - SEABED)) / (SHORE.end - SHORE.flat))
}
