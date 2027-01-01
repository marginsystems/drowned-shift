import type { ZoneId } from '../../contract.ts'
import type { V3 } from './building.ts'

export const MOON: V3 = [0.42, -0.5, 0.757]
export const MOON_LIGHT = 8,
  MOON_COLOR: V3 = [0.55, 0.75, 1],
  SKY_LIGHT = 1.4,
  SKY_TURN = 1.25

export interface Lamp {
  id: string
  zone: ZoneId
  at: V3
  color: V3
  power: number
  kind: 'pendant' | 'tube' | 'wall' | 'flood' | 'red' | 'fire'
  dir: V3
  cone: number
}
const WORK: V3 = [1, 0.52, 0.17],
  AMBER: V3 = [1, 0.42, 0.08],
  TEAL: V3 = [0.2, 0.82, 0.88],
  STORM: V3 = [0.5, 0.8, 1],
  EMBER: V3 = [1, 0.34, 0.075],
  FIRE: V3 = [1, 0.21, 0.025]
export const FIRES = 13.45
export const LAMPS: Lamp[] = [
  {
    id: 'packing-west',
    zone: 'packing',
    kind: 'pendant',
    at: [-15.9, 3.0, -4],
    color: WORK,
    power: 1100,
    dir: [0, -1, 0],
    cone: 2.2,
  },
  {
    id: 'packing-salt',
    zone: 'packing',
    kind: 'pendant',
    at: [-15.9, 3.0, -8.3],
    color: WORK,
    power: 700,
    dir: [0, -1, 0],
    cone: 2.2,
  },
  {
    id: 'packing-east',
    zone: 'packing',
    kind: 'pendant',
    at: [-6.1, 3.0, -4],
    color: WORK,
    power: 760,
    dir: [0, -1, 0],
    cone: 2.2,
  },
  {
    id: 'packing-freezer',
    zone: 'packing',
    kind: 'wall',
    at: [-17.2, 2.85, 0.78],
    color: WORK,
    power: 150,
    dir: [0, -0.6, -0.8],
    cone: 2.7,
  },
  {
    id: 'cold-tube',
    zone: 'cold',
    kind: 'tube',
    at: [-13.1, 2.72, 9.7],
    color: TEAL,
    power: 900,
    dir: [0, -1, 0],
    cone: 2.1,
  },
  {
    id: 'cold-freezer',
    zone: 'cold',
    kind: 'wall',
    at: [-15.3, 2.7, 1.62],
    color: AMBER,
    power: 260,
    dir: [0, -0.6, 0.8],
    cone: 2.7,
  },
  {
    id: 'cold-shutter',
    zone: 'cold',
    kind: 'wall',
    at: [-4.22, 2.7, 11.2],
    color: TEAL,
    power: 260,
    dir: [-0.8, -0.6, 0],
    cone: 2.7,
  },
  {
    id: 'cold-north',
    zone: 'cold',
    kind: 'wall',
    at: [-7.4, 2.7, 1.62],
    color: TEAL,
    power: 260,
    dir: [0, -0.6, 0.8],
    cone: 2.7,
  },
  {
    id: 'boiler-fire-west',
    zone: 'boiler',
    kind: 'fire',
    at: [7.9, 0.95, FIRES],
    color: FIRE,
    power: 1700,
    dir: [0, 0.05, 1],
    cone: 2.8,
  },
  {
    id: 'boiler-fire-east',
    zone: 'boiler',
    kind: 'fire',
    at: [13.4, 0.95, FIRES],
    color: FIRE,
    power: 1700,
    dir: [0, 0.05, 1],
    cone: 2.8,
  },
  {
    id: 'boiler-gantry',
    zone: 'boiler',
    kind: 'pendant',
    at: [10.6, 5.75, 9.1],
    color: EMBER,
    power: 800,
    dir: [0, -1, 0],
    cone: 2.4,
  },
  {
    id: 'boiler-nook',
    zone: 'boiler',
    kind: 'wall',
    at: [-3.35, 2.9, 3.6],
    color: EMBER,
    power: 330,
    dir: [0.8, -0.6, 0],
    cone: 2.7,
  },
  {
    id: 'boiler-shutter',
    zone: 'boiler',
    kind: 'wall',
    at: [-3.38, 2.75, 11.2],
    color: EMBER,
    power: 260,
    dir: [0.8, -0.6, 0],
    cone: 2.7,
  },
  {
    id: 'boiler-stairs',
    zone: 'boiler',
    kind: 'wall',
    at: [22.15, 2.8, 16.2],
    color: EMBER,
    power: 240,
    dir: [-0.8, -0.6, 0],
    cone: 2.7,
  },
  {
    id: 'boiler-east',
    zone: 'boiler',
    kind: 'wall',
    at: [22.15, 2.55, 8.1],
    color: EMBER,
    power: 270,
    dir: [-0.8, -0.6, 0],
    cone: 2.7,
  },
  {
    id: 'slipway-flood',
    zone: 'slipway',
    kind: 'flood',
    at: [13.2, 6.1, 4.55],
    color: STORM,
    power: 1000,
    dir: [-0.22, -0.62, -0.75],
    cone: 2.1,
  },
  {
    id: 'slipway-dock',
    zone: 'slipway',
    kind: 'flood',
    at: [22, 5.3, -7.2],
    color: STORM,
    power: 1100,
    dir: [-0.62, -0.78, 0],
    cone: 2.1,
  },
  {
    id: 'slipway-gate',
    zone: 'slipway',
    kind: 'wall',
    at: [5.05, 5.7, 4.78],
    color: WORK,
    power: 130,
    dir: [0, -0.6, -0.8],
    cone: 2.7,
  },
  {
    id: 'slipway-outside',
    zone: 'slipway',
    kind: 'wall',
    at: [14.9, 4.75, -17.64],
    color: WORK,
    power: 420,
    dir: [0, -0.7, -0.7],
    cone: 2.8,
  },
]
interface Signal {
  id: 'tide-lamp' | 'harbour-red' | 'harbour-green' | 'lighthouse'
  zone: ZoneId
  field: 0 | 1 | 2
  at: V3
  color: V3
  power: number
}
export const SIGNALS: Record<'tide' | 'red' | 'green' | 'far', Signal> = {
  tide: { id: 'tide-lamp', zone: 'packing', field: 0, at: [1.55, 3.5, -2.6], color: [1, 0.045, 0.02], power: 900 },
  red: { id: 'harbour-red', zone: 'slipway', field: 0, at: [14.6, 3.3, -14.6], color: [1, 0.05, 0.025], power: 330 },
  green: { id: 'harbour-green', zone: 'slipway', field: 1, at: [5.4, 3.3, -14.6], color: [0.05, 1, 0.42], power: 250 },
  far: { id: 'lighthouse', zone: 'slipway', field: 2, at: [70, 26, -330], color: [1, 0.93, 0.74], power: 9 },
}
export const LANTERN = 3.5
