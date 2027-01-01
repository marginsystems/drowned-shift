import { FURNITURE } from './layout/furniture.ts'
import { GANTRY } from './layout/gantry.ts'
import { SHELL } from './layout/shell.ts'
import type { Solid } from './layout/shapes.ts'

export {
  BUILDING,
  DECK,
  SEABED,
  SHORE,
  SLIP,
  WALL,
  WATER,
  WINDOW,
  ZONES,
  outsideGround,
  slipFloor,
  zoneOf,
  type V3,
} from './layout/building.ts'
export { FLOORS, STAIRS, floorAt, heightOn, type Floor } from './layout/floors.ts'
export { PROPS } from './layout/furniture.ts'
export {
  FIRES,
  LAMPS,
  LANTERN,
  MOON,
  MOON_COLOR,
  MOON_LIGHT,
  SIGNALS,
  SKY_LIGHT,
  SKY_TURN,
  type Lamp,
} from './layout/lights.ts'
export {
  CRADLE,
  CRATES,
  DOORS,
  HIGH,
  LOCKER,
  PERKS,
  START,
  WALL_WEAPONS,
  WINDOWS,
  type Place,
  type WindowPlace,
} from './layout/places.ts'
export type { Solid } from './layout/shapes.ts'
export { SIGNS } from './layout/signs.ts'
export { SHOTS, VIEWS, VIEW_BOXES } from './layout/views.ts'

export const SOLIDS: Solid[] = [...SHELL, ...GANTRY, ...FURNITURE]
