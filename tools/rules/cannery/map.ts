import { Vector3 } from 'three'
import type { DoorSpot, Spot, WindowSpot, World, ZoneId } from '../../../src/contract.ts'

export interface Room {
  id: ZoneId
  label: string
  x0: number
  x1: number
  z0: number
  z1: number
}

export const ROOMS: readonly Room[] = [
  { id: 'packing', label: 'Packing floor', x0: -22, x1: 0, z0: 0, z1: 17 },
  { id: 'cold', label: 'Cold store', x0: -22, x1: 0, z0: -17, z1: 0 },
  { id: 'boiler', label: 'Boiler house', x0: 0, x1: 22, z0: -17, z1: 0 },
  { id: 'slipway', label: 'Slipway', x0: 0, x1: 22, z0: 0, z1: 17 },
]
const CORNERS = [ROOMS[1], ROOMS[2], ROOMS[0], ROOMS[3]]

export const roomAt = (p: Vector3): Room | null =>
  p.x >= -22 && p.x < 22 && p.z >= -17 && p.z < 17 ? CORNERS[(p.x >= 0 ? 1 : 0) + (p.z >= 0 ? 2 : 0)] : null

const floor = (x: number, z: number) => new Vector3(x, 0, z)
const N = 0,
  W = Math.PI / 2,
  S = Math.PI,
  E = -Math.PI / 2

const spot = (id: string, zone: ZoneId, x: number, z: number, yaw: number): Spot => ({
  id,
  zone,
  position: floor(x, z),
  yaw,
})

function win(id: string, zone: ZoneId, x: number, z: number, yaw: number, open = false): WindowSpot {
  const fx = -Math.sin(yaw),
    fz = -Math.cos(yaw)
  return {
    ...spot(id, zone, x, z, yaw),
    outside: floor(x - fx * 2, z - fz * 2),
    inside: floor(x + fx, z + fz),
    width: open ? 5 : 1.6,
    sill: open ? 0 : 0.8,
    ...(open ? { open } : {}),
  }
}

const door = (
  id: string,
  a: ZoneId,
  b: ZoneId,
  x: number,
  z: number,
  yaw: number,
  cost: number,
  label: string,
): DoorSpot => ({ ...spot(id, a, x, z, yaw), cost, joins: [a, b], label, size: { w: 2.6, h: 2.6 } })

type Layout = Pick<World, 'start' | 'windows' | 'doors' | 'wallWeapons' | 'perks' | 'crates' | 'zones'>

export function layout(): Layout {
  return {
    start: spot('start', 'packing', -11, 8, N),
    windows: [
      win('pack-1', 'packing', -18, 17, N),
      win('pack-2', 'packing', -11, 17, N),
      win('pack-3', 'packing', -4, 17, N),
      win('cold-1', 'cold', -22, -8, E),
      win('cold-2', 'cold', -12, -17, S),
      win('boil-1', 'boiler', 9, -17, S),
      win('boil-2', 'boiler', 22, -8, W),
      win('slip-1', 'slipway', 22, 4, W),
      win('slip-2', 'slipway', 22, 12, W),
      win('slip-3', 'slipway', 4, 17, N),
      win('slip', 'slipway', 13, 17, N, true),
    ],
    doors: [
      door('freezer', 'packing', 'cold', -14, 0, S, 750, 'Freezer door'),
      door('shutter', 'packing', 'slipway', 0, 9, W, 1000, 'Dock shutter'),
      door('hatch', 'cold', 'boiler', 0, -9, W, 1250, 'Boiler house shutter'),
      door('net', 'boiler', 'slipway', 12, 0, S, 1500, 'Net gate'),
    ],
    wallWeapons: [
      { ...spot('wall-lever', 'packing', -22, 5, E), weapon: 'lever' },
      { ...spot('wall-pump', 'packing', -22, 12, E), weapon: 'pump' },
      { ...spot('wall-smg', 'cold', -20, 0, N), weapon: 'smg' },
      { ...spot('wall-carbine', 'boiler', 18, -17, S), weapon: 'carbine' },
      { ...spot('wall-lmg', 'slipway', 22, 8, W), weapon: 'lmg' },
    ],
    perks: [
      { ...spot('tin-ironbelly', 'boiler', 4, -17, S), perk: 'ironbelly' },
      { ...spot('tin-quickhands', 'cold', -4, -17, S), perk: 'quickhands' },
      { ...spot('tin-sealegs', 'slipway', 18, 0, S), perk: 'sealegs' },
      { ...spot('tin-secondwind', 'packing', -5, 0, S), perk: 'secondwind' },
    ],
    crates: [
      spot('crane-slip', 'slipway', 9, 10, N),
      spot('crane-boiler', 'boiler', 12, -10, S),
      spot('crane-cold', 'cold', -16, -12, S),
    ],
    zones: ROOMS.map(({ id, label }) => ({ id, label })),
  }
}
