import type { DoorId, PerkId, WeaponId, WindowId, ZoneId } from '../../contract.ts'
import { BUILDING, DECK, FACE, SEABED, SHORE, SLIP, WALL, WINDOW, slipFloor, type V3 } from './building.ts'

export interface Place {
  id: string
  zone: ZoneId
  at: V3
  yaw: number
}
export const START: Place = { id: 'start', zone: 'packing', at: [-11, 0, -1.2], yaw: FACE.N }

export interface WindowPlace extends Place {
  id: WindowId
  outside: V3
  inside: V3
  width: number
  sill: number
  open?: boolean
}
const OUT = SHORE.end,
  IN = 1.2
function onWall(id: string, zone: ZoneId, side: 'N' | 'S' | 'E' | 'W', along: number): WindowPlace {
  const f = { width: WINDOW.width, sill: WINDOW.sill, id, zone }
  const { x0, x1, z0, z1 } = BUILDING
  if (side === 'N')
    return {
      ...f,
      at: [along, 0, z0 + WALL],
      yaw: FACE.S,
      outside: [along, SEABED, z0 - OUT],
      inside: [along, 0, z0 + WALL + IN],
    }
  if (side === 'S')
    return {
      ...f,
      at: [along, 0, z1 - WALL],
      yaw: FACE.N,
      outside: [along, SEABED, z1 + OUT],
      inside: [along, 0, z1 - WALL - IN],
    }
  if (side === 'W')
    return {
      ...f,
      at: [x0 + WALL, 0, along],
      yaw: FACE.E,
      outside: [x0 - OUT, SEABED, along],
      inside: [x0 + WALL + IN, 0, along],
    }
  return {
    ...f,
    at: [x1 - WALL, 0, along],
    yaw: FACE.W,
    outside: [x1 + OUT, SEABED, along],
    inside: [x1 - WALL - IN, 0, along],
  }
}
export const WINDOWS: WindowPlace[] = [
  onWall('window-packing-1', 'packing', 'N', -18.5),
  onWall('window-packing-2', 'packing', 'N', -11),
  onWall('window-packing-3', 'packing', 'N', -3.5),
  onWall('window-cold-1', 'cold', 'W', 9.7),
  onWall('window-cold-2', 'cold', 'S', -9.3),
  onWall('window-boiler-1', 'boiler', 'S', 2),
  onWall('window-boiler-2', 'boiler', 'S', 16),
  onWall('window-slipway-1', 'slipway', 'E', -10),
  onWall('window-slipway-2', 'slipway', 'E', 0),
  onWall('window-slipway-3', 'slipway', 'N', 18),
  {
    id: 'slip',
    zone: 'slipway',
    at: [10, slipFloor(SLIP.boom), SLIP.boom],
    yaw: FACE.S,
    outside: [10, SEABED, SLIP.bottom],
    inside: [10, 0, -3.6],
    width: 5,
    sill: 0,
    open: true,
  },
]

interface DoorPlace extends Place {
  id: DoorId
  cost: number
  joins: [ZoneId, ZoneId]
  label: string
  w: number
  h: number
  axis: 'x' | 'z'
}
export const DOORS: DoorPlace[] = [
  {
    id: 'freezer-door',
    zone: 'packing',
    joins: ['packing', 'cold'],
    label: 'Freezer door',
    cost: 750,
    at: [-17.2, 0, 1.2],
    yaw: FACE.N,
    w: 2.2,
    h: 2.4,
    axis: 'x',
  },
  {
    id: 'dock-shutter',
    zone: 'packing',
    joins: ['packing', 'slipway'],
    label: 'Dock shutter',
    cost: 1000,
    at: [2.2, 0, -2.6],
    yaw: FACE.W,
    w: 2.8,
    h: 2.8,
    axis: 'z',
  },
  {
    id: 'boiler-shutter',
    zone: 'cold',
    joins: ['cold', 'boiler'],
    label: 'Boiler house shutter',
    cost: 1250,
    at: [-3.8, 0, 13],
    yaw: FACE.W,
    w: 2.4,
    h: 2.6,
    axis: 'z',
  },
  {
    id: 'net-gate',
    zone: 'boiler',
    joins: ['boiler', 'slipway'],
    label: 'Net gate',
    cost: 1500,
    at: [3.6, DECK, 5.2],
    yaw: FACE.S,
    w: 1.8,
    h: 2.3,
    axis: 'x',
  },
]

interface HighWindow {
  axis: 'x' | 'z'
  wall: number
  at: number
  w: number
  y0: number
  y1: number
}
export const HIGH: HighWindow[] = [
  ...[-18.5, -11, -3.5].map(at => ({ axis: 'x' as const, wall: -17.2, at, w: 3.2, y0: 3.2, y1: 4.9 })),
  { axis: 'x', wall: -17.2, at: 10, w: 5, y0: 5, y1: 6.7 },
  { axis: 'x', wall: -17.2, at: 18, w: 3.6, y0: 4.4, y1: 6.7 },
  ...[-10, 0].map(at => ({ axis: 'z' as const, wall: 22.6, at, w: 3.2, y0: 4.4, y1: 6.5 })),
  ...[2, 9, 16].map(at => ({ axis: 'x' as const, wall: 17.6, at, w: 3.2, y0: 4.6, y1: 6.5 })),
]
export const WALL_WEAPONS: (Place & { weapon: WeaponId })[] = [
  { id: 'wall-lever', zone: 'packing', weapon: 'lever', at: [-22, 0, -6.2], yaw: FACE.E },
  { id: 'wall-pump', zone: 'packing', weapon: 'pump', at: [2, 0, -9.4], yaw: FACE.W },
  { id: 'wall-machete', zone: 'packing', weapon: 'machete', at: [-22, 0, -2.6], yaw: FACE.E },
  { id: 'wall-cleaver', zone: 'packing', weapon: 'cleaver', at: [-11.74, 0, 1], yaw: FACE.N },
  { id: 'wall-smg', zone: 'cold', weapon: 'smg', at: [-9.3, 0, 1.4], yaw: FACE.S },
  { id: 'wall-carbine', zone: 'boiler', weapon: 'carbine', at: [22.4, 0, 6.9], yaw: FACE.W },
  { id: 'wall-lmg', zone: 'slipway', weapon: 'lmg', at: [22.4, 0, -4.8], yaw: FACE.W },
  { id: 'wall-saw', zone: 'slipway', weapon: 'saw', at: [17.35, 0, 5], yaw: FACE.N },
]
export const LOCKER = { w: 0.95, d: 0.55, h: 1.95 },
  CRADLE = { w: 1.9, d: 1.2, h: 0.5 }
export const PERKS: (Place & { perk: PerkId })[] = [
  { id: 'tin-secondwind', zone: 'packing', perk: 'secondwind', at: [-6.5, 0, 0.7], yaw: FACE.N },
  { id: 'tin-quickhands', zone: 'cold', perk: 'quickhands', at: [-15, 0, 17.1], yaw: FACE.N },
  { id: 'tin-ironbelly', zone: 'boiler', perk: 'ironbelly', at: [-1.2, 0, 1.7], yaw: FACE.S },
  { id: 'tin-sealegs', zone: 'slipway', perk: 'sealegs', at: [4.4, 0, -16.7], yaw: FACE.S },
]
export const CRATES: Place[] = [
  { id: 'crane-dock', zone: 'slipway', at: [15.6, 0, 4.35], yaw: FACE.N },
  { id: 'crane-cold', zone: 'cold', at: [-4.65, 0, 3.1], yaw: FACE.W },
  { id: 'crane-boiler', zone: 'boiler', at: [17.6, 0, 6.05], yaw: FACE.S },
]
