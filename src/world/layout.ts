// The cannery as plain data. Collision, navigation, the drawn level, the tests and the Blender build all read this one file,
// so what you see, what stops you and where they walk can never disagree. No three.js in here: it runs anywhere.
//
// Metres, Y up, -Z is the sea side (north). The floor of the building is y = 0. Written up for the other parts in docs/MAP.md.
import type { DoorId, PerkId, Surface, WeaponId, WindowId, ZoneId } from '../contract.ts'

export type V3 = readonly [number, number, number]
/** solid: as drawn. tall: also blocks above itself, so that nobody can stand on it. none: shots only. only: people only, never shots, never drawn. */
export type Blocks = 'solid' | 'tall' | 'none' | 'only'
export interface Solid {
  /** Eight corners: the bottom four, then the top four, both counter-clockwise from (-x, -z) seen from below to above. */
  corners?: V3[]
  /** Or an upright or lying cylinder. */
  tube?: { from: V3; to: V3; r: number }
  look: string
  surface: Surface
  blocks: Blocks
}
/** A walkable rectangle. y is the height at the low-coordinate end, y1 at the high end along the axis `up`. */
export interface Floor { x0: number; x1: number; z0: number; z1: number; y: number; y1: number; up: 'x' | 'z' | null; surface: Surface; zone: ZoneId }

export const FACE = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 } as const // yaw that looks to that side: N is -Z, E is +X
export const WALL = 0.4
export const DECK = 3.2 // the gantry floor
/** Ground around the building, and the sea bed. */
export const APRON = 0, SEABED = -3.2
/** How far from the wall the ground stays level, and where it has come down to the sea bed. The drowned rise there. */
export const SHORE = { flat: 1.6, end: 7.9 }
export const WATER = { calm: -1.2, high: -0.15 }
/** Outer faces of the walls. */
export const BUILDING = { x0: -22.4, x1: 22.8, z0: -17.4, z1: 17.8 }
export const WINDOW = { width: 1.6, sill: 1.0, top: 2.4 }
/** The slip: a ramp from the dock floor into the sea. The living stop at `boom`, a floating chain; the drowned come up under it. */
export const SLIP = { x0: 6.5, x1: 13.5, top: -5, bottom: -24, boom: -11, mouth: 4.2 }

export const ZONES: { id: ZoneId; label: string; ceiling: number; rects: [number, number, number, number][] }[] = [
  // Rects reach to the middle of the walls, so that a doorway belongs to one of its two zones.
  { id: 'packing', label: 'Packing floor', ceiling: 5.6, rects: [[-22.2, 2.2, -17.2, 1.2]] },
  { id: 'cold', label: 'Cold store', ceiling: 3.4, rects: [[-22.2, -3.8, 1.2, 17.6]] },
  { id: 'boiler', label: 'Boiler house', ceiling: 7.5, rects: [[-3.8, 22.6, 5.2, 17.6], [-3.8, 2.2, 1.2, 5.2]] },
  { id: 'slipway', label: 'Slipway', ceiling: 7.5, rects: [[2.2, 22.6, -17.2, 5.2]] },
]

// ---------------------------------------------------------------- places the other parts build on. Ids never change.
export interface Place { id: string; zone: ZoneId; at: V3; yaw: number }
export const START: Place = { id: 'start', zone: 'packing', at: [-11, 0, -1.2], yaw: FACE.N }

export interface WindowPlace extends Place { id: WindowId; outside: V3; inside: V3; width: number; sill: number; open?: boolean }
const OUT = SHORE.end, IN = 1.2 // how far from the wall they rise from the sea, and where they land in the room
function onWall(id: string, zone: ZoneId, side: 'N' | 'S' | 'E' | 'W', along: number): WindowPlace {
  const f = { width: WINDOW.width, sill: WINDOW.sill, id, zone }
  const { x0, x1, z0, z1 } = BUILDING
  if (side === 'N') return { ...f, at: [along, 0, z0 + WALL], yaw: FACE.S, outside: [along, SEABED, z0 - OUT], inside: [along, 0, z0 + WALL + IN] }
  if (side === 'S') return { ...f, at: [along, 0, z1 - WALL], yaw: FACE.N, outside: [along, SEABED, z1 + OUT], inside: [along, 0, z1 - WALL - IN] }
  if (side === 'W') return { ...f, at: [x0 + WALL, 0, along], yaw: FACE.E, outside: [x0 - OUT, SEABED, along], inside: [x0 + WALL + IN, 0, along] }
  return { ...f, at: [x1 - WALL, 0, along], yaw: FACE.W, outside: [x1 + OUT, SEABED, along], inside: [x1 - WALL - IN, 0, along] }
}
export const slipFloor = (z: number) => Math.max(SEABED, Math.min(0, (z - SLIP.top) * (-SEABED / (SLIP.top - SLIP.bottom))))
export const WINDOWS: WindowPlace[] = [
  onWall('window-packing-1', 'packing', 'N', -18.5), onWall('window-packing-2', 'packing', 'N', -11), onWall('window-packing-3', 'packing', 'N', -3.5),
  onWall('window-cold-1', 'cold', 'W', 9.7), onWall('window-cold-2', 'cold', 'S', -9.3),
  onWall('window-boiler-1', 'boiler', 'S', 2), onWall('window-boiler-2', 'boiler', 'S', 16),
  onWall('window-slipway-1', 'slipway', 'E', -10), onWall('window-slipway-2', 'slipway', 'E', 0), onWall('window-slipway-3', 'slipway', 'N', 18),
  { id: 'slip', zone: 'slipway', at: [10, slipFloor(SLIP.boom), SLIP.boom], yaw: FACE.S, outside: [10, SEABED, SLIP.bottom], inside: [10, 0, -3.6], width: 5, sill: 0, open: true },
]

export interface DoorPlace extends Place { id: DoorId; cost: number; joins: [ZoneId, ZoneId]; label: string; w: number; h: number; axis: 'x' | 'z' }
/** at is the middle of the opening on the floor. The opening runs along `axis`. yaw looks into the first zone of `joins`. */
export const DOORS: DoorPlace[] = [
  { id: 'freezer-door', zone: 'packing', joins: ['packing', 'cold'], label: 'Freezer door', cost: 750, at: [-17.2, 0, 1.2], yaw: FACE.N, w: 2.2, h: 2.4, axis: 'x' },
  { id: 'dock-shutter', zone: 'packing', joins: ['packing', 'slipway'], label: 'Dock shutter', cost: 1000, at: [2.2, 0, -2.6], yaw: FACE.W, w: 2.8, h: 2.8, axis: 'z' },
  { id: 'boiler-shutter', zone: 'cold', joins: ['cold', 'boiler'], label: 'Boiler house shutter', cost: 1250, at: [-3.8, 0, 13], yaw: FACE.W, w: 2.4, h: 2.6, axis: 'z' },
  { id: 'net-gate', zone: 'boiler', joins: ['boiler', 'slipway'], label: 'Net gate', cost: 1500, at: [3.6, DECK, 5.2], yaw: FACE.S, w: 1.8, h: 2.3, axis: 'x' },
]
/** Glazed windows high in the walls, for the moon. `wall` is the middle of the wall, `at` the middle of the window along it. */
export const HIGH: { axis: 'x' | 'z'; wall: number; at: number; w: number; y0: number; y1: number }[] = [
  ...[-18.5, -11, -3.5].map(at => ({ axis: 'x' as const, wall: -17.2, at, w: 3.2, y0: 3.2, y1: 4.9 })),
  { axis: 'x', wall: -17.2, at: 10, w: 5, y0: 5, y1: 6.7 }, { axis: 'x', wall: -17.2, at: 18, w: 3.6, y0: 4.4, y1: 6.7 },
  ...[-10, 0].map(at => ({ axis: 'z' as const, wall: 22.6, at, w: 3.2, y0: 4.4, y1: 6.5 })),
  ...[2, 9, 16].map(at => ({ axis: 'x' as const, wall: 17.6, at, w: 3.2, y0: 4.6, y1: 6.5 })),
]
/** at is on the floor at the face of the wall. The weapon hangs above it, at about 1.5 m. */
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
/** The room a tin locker and a crane cradle take on the floor: width along the wall, depth, height. at is the middle of it. */
export const LOCKER = { w: 0.95, d: 0.55, h: 1.95 }, CRADLE = { w: 1.9, d: 1.2, h: 0.5 }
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

// ---------------------------------------------------------------- floors
const flat = (zone: ZoneId, x0: number, x1: number, z0: number, z1: number, surface: Surface = 'concrete', y = 0): Floor => ({ x0, x1, z0, z1, y, y1: y, up: null, surface, zone })
export const STAIRS = {
  boiler: { x0: 20.6, x1: 22.4, z0: 10, z1: 14.6 }, // up towards -Z
  slipway: { x0: 6.2, x1: 10.8, z0: 3.2, z1: 5 }, // up towards -X
}
export const FLOORS: Floor[] = [
  flat('packing', -22, 2, -17, 1),
  flat('cold', -22, -4, 1.4, 17.4, 'ice'),
  flat('boiler', -3.6, 22.4, 5.4, 17.4), flat('boiler', -3.6, 2, 1.4, 5.4),
  flat('slipway', 2.4, 22.4, -5, 5), flat('slipway', 2.4, 6.5, -17, -5, 'wood'), flat('slipway', 13.5, 22.4, -17, -5, 'wood'),
  { x0: SLIP.x0, x1: SLIP.x1, z0: SLIP.bottom, z1: SLIP.top, y: SEABED, y1: 0, up: 'z', surface: 'concrete', zone: 'slipway' },
  // Under the doors.
  flat('packing', -18.3, -16.1, 1, 1.4, 'metal'), flat('packing', 2, 2.4, -4, -1.2, 'metal'), flat('cold', -4, -3.6, 11.8, 14.2, 'metal'),
  // Up: the gantry in the boiler house, through the wall, and the landing in the slipway.
  flat('boiler', 2.6, 22.4, 8.2, 10, 'metal', DECK), flat('boiler', 2.6, 4.6, 5, 8.2, 'metal', DECK), flat('slipway', 2.4, 6.2, 3.2, 5, 'metal', DECK),
  { ...STAIRS.boiler, y: DECK, y1: 0, up: 'z', surface: 'metal', zone: 'boiler' },
  { ...STAIRS.slipway, y: DECK, y1: 0, up: 'x', surface: 'metal', zone: 'slipway' },
]

// ---------------------------------------------------------------- solids
export const SOLIDS: Solid[] = []
function put(look: string, surface: Surface, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, blocks: Blocks = 'solid') {
  SOLIDS.push({ look, surface, blocks, corners: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] })
}
interface Hole { at: number; w: number; y0: number; y1: number; look?: 'window' | 'glass' }
/** A wall with holes. `axis` is the way it runs, `face` its low-coordinate side. */
function wall(axis: 'x' | 'z', face: number, from: number, to: number, top: number, look: string, surface: Surface, holes: Hole[] = [], bottom = -1) {
  const piece = (a: number, b: number, y0: number, y1: number, l = look, s = surface, blocks: Blocks = 'solid') => {
    if (b - a < 1e-6 || y1 - y0 < 1e-6) return
    if (axis === 'x') put(l, s, a, b, y0, y1, face, face + WALL, blocks)
    else put(l, s, face, face + WALL, y0, y1, a, b, blocks)
  }
  const cuts = [...new Set([from, to, ...holes.flatMap(h => [h.at - h.w / 2, h.at + h.w / 2])])].sort((p, q) => p - q)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!, b = cuts[i]!, mid = (a + b) / 2
    let y = bottom
    for (const h of holes.filter(h => Math.abs(h.at - mid) < h.w / 2).sort((p, q) => p.y0 - q.y0)) {
      piece(a, b, y, h.y0); y = h.y1
      if (h.look === 'window') piece(a, b, h.y0, h.y1, 'none', 'glass', 'only') // nobody climbs out
      if (h.look === 'glass') piece(a, b, h.y0, h.y1, 'glass', 'glass')
    }
    piece(a, b, y, top)
  }
}
const holesFor = (side: 'x' | 'z', where: number): Hole[] => [
  ...WINDOWS.filter(w => !w.open && (side === 'x') === (Math.abs(Math.sin(w.yaw)) < 0.5) && Math.abs(w.at[side === 'x' ? 2 : 0] - where) < 0.5).map(w => ({ at: w.at[side === 'x' ? 0 : 2], w: w.width, y0: WINDOW.sill, y1: WINDOW.top, look: 'window' as const })),
  ...DOORS.filter(d => d.axis === side && Math.abs(d.at[side === 'x' ? 2 : 0] - where) < 0.5).map(d => ({ at: d.at[side === 'x' ? 0 : 2], w: d.w, y0: d.at[1], y1: d.at[1] + d.h })),
  ...HIGH.filter(h => h.axis === side && Math.abs(h.wall - where) < 0.5).map(h => ({ ...h, look: 'glass' as const })),
]
const inX = (a: number, b: number) => (h: Hole) => h.at > a && h.at < b
{
  // Sea side.
  wall('x', -17.4, -22.4, 2, 5.6, 'wall-packing', 'brick', holesFor('x', -17.2).filter(inX(-22, 2)))
  wall('x', -17.4, 2, 22.8, 7.5, 'wall-slipway', 'brick', [...holesFor('x', -17.2).filter(inX(2, 23)), { at: 10, w: 7, y0: -3.2, y1: SLIP.mouth }], -3.2)
  // West.
  wall('z', -22.4, -17, 1.4, 5.6, 'wall-packing', 'brick')
  wall('z', -22.4, 1.4, 17.4, 5.6, 'wall-cold', 'brick', holesFor('z', -22.2))
  // Land side.
  wall('x', 17.4, -22.4, -4, 5.6, 'wall-cold', 'brick', holesFor('x', 17.6).filter(inX(-22, -4)))
  wall('x', 17.4, -4, 22.8, 7.5, 'wall-boiler', 'brick', holesFor('x', 17.6).filter(inX(-4, 23)))
  // East.
  wall('z', 22.4, -17, 5, 7.5, 'wall-slipway', 'brick', holesFor('z', 22.6))
  wall('z', 22.4, 5, 17.4, 7.5, 'wall-boiler', 'brick')
  // Inside.
  wall('z', 2, -17, 5, 7.5, 'wall-packing', 'brick', holesFor('z', 2.2))
  wall('x', 1, -22, 2, 5.6, 'wall-packing', 'brick', holesFor('x', 1.2))
  wall('z', -4, 1.4, 17.4, 7.5, 'wall-boiler', 'brick', holesFor('z', -3.8))
  wall('x', 5, 2, 22.4, 7.5, 'wall-boiler', 'brick', holesFor('x', 5.2))
  // Roofs.
  put('roof', 'metal', -22.4, 2, 5.6, 5.8, -17.4, 1.4)
  put('roof-cold', 'metal', -22, -4, 3.4, 3.6, 1.4, 17.4)
  put('roof', 'metal', 2, 22.8, 7.5, 7.7, -17.4, 5.4)
  put('roof', 'metal', -4, 22.8, 7.5, 7.7, 5.4, 17.8); put('roof', 'metal', -4, 2, 7.5, 7.7, 1.4, 5.4)
  // Ground slabs. The slip is cut out of them.
  put('floor-packing', 'concrete', -22, 2.4, -1, 0, -17, 1.4, 'none')
  put('floor-cold', 'ice', -22, -3.6, -1, 0, 1.4, 17.4, 'none')
  put('floor-boiler', 'concrete', -3.6, 22.4, -1, 0, 5.4, 17.4, 'none'); put('floor-boiler', 'concrete', -3.6, 2, -1, 0, 1.4, 5.4, 'none')
  put('floor-slipway', 'concrete', 2.4, 22.4, -1, 0, -5, 5, 'none')
  put('floor-dock', 'wood', 2.4, 6.5, -3.2, 0, -17, -5, 'none'); put('floor-dock', 'wood', 13.5, 22.4, -3.2, 0, -17, -5, 'none')
  ramp('floor-slip', 'concrete', { x0: SLIP.x0, x1: SLIP.x1, z0: SLIP.bottom, z1: SLIP.top, y: SEABED, y1: 0, up: 'z' }, 0.6, 'none')
  // The two arms of the breakwater beside the slip, outside.
  put('stone', 'brick', 5.9, 6.5, -3.4, 0.1, -25, -17.4); put('stone', 'brick', 13.5, 14.1, -3.4, 0.1, -25, -17.4)
}
/** A slab under a sloping floor. depth: how thick, or down to `to`. */
function ramp(look: string, surface: Surface, f: { x0: number; x1: number; z0: number; z1: number; y: number; y1: number; up: 'x' | 'z' }, depth: number, blocks: Blocks, lift = 0, to?: number) {
  const h = (x: number, z: number) => (f.up === 'z' ? (z === f.z0 ? f.y : f.y1) : x === f.x0 ? f.y : f.y1) + lift
  const { x0, x1, z0, z1 } = f, under = (x: number, z: number) => Math.min(to ?? h(x, z) - depth, h(x, z) - 0.001)
  SOLIDS.push({ look, surface, blocks, corners: [
    [x0, under(x0, z0), z0], [x1, under(x1, z0), z0], [x1, under(x1, z1), z1], [x0, under(x0, z1), z1],
    [x0, h(x0, z0), z0], [x1, h(x1, z0), z0], [x1, h(x1, z1), z1], [x0, h(x0, z1), z1] ] })
}
/** Handrail from a to b (feet of the posts). Shots pass between the bars, people do not pass, not even with a jump. */
function rail(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const along = Math.abs(bx - ax) > Math.abs(bz - az) ? 'x' : 'z', t = 0.03
  if ((along === 'x' ? bx < ax : bz < az)) { [ax, ay, az, bx, by, bz] = [bx, by, bz, ax, ay, az] }
  const f = along === 'x' ? { x0: ax, x1: bx, z0: az - t, z1: az + t, y: ay, y1: by, up: 'x' as const } : { x0: ax - t, x1: ax + t, z0: az, z1: bz, y: ay, y1: by, up: 'z' as const }
  ramp('rail', 'metal', f, 0.05, 'none', 1.05); ramp('rail', 'metal', f, 0.04, 'none', 0.55); ramp('rail', 'metal', f, 0.12, 'none', 0.12)
  // The unseen part that stops people: from the feet of the posts to over their heads.
  const h = (x: number, z: number) => (along === 'x' ? x === ax : z === az) ? ay : by
  const at = (lift: number): V3[] => [[f.x0, h(f.x0, f.z0) + lift, f.z0], [f.x1, h(f.x1, f.z0) + lift, f.z0], [f.x1, h(f.x1, f.z1) + lift, f.z1], [f.x0, h(f.x0, f.z1) + lift, f.z1]]
  SOLIDS.push({ look: 'none', surface: 'metal', blocks: 'only', corners: [...at(-0.1), ...at(2.4)] })
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.9))
  for (let i = 0; i <= n; i++) { const k = i / n, x = ax + (bx - ax) * k, y = ay + (by - ay) * k, z = az + (bz - az) * k; put('rail', 'metal', x - 0.025, x + 0.025, y, y + 1.03, z - 0.025, z + 0.025, 'none') }
}
{
  // ---- the gantry
  const deck = (x0: number, x1: number, z0: number, z1: number) => put('grating', 'metal', x0, x1, DECK - 0.12, DECK, z0, z1)
  deck(2.6, 22.4, 8.2, 10); deck(2.6, 4.6, 5.4, 8.2); deck(2.4, 6.2, 3.2, 5)
  rail(4.6, DECK, 8.2, 22.4, DECK, 8.2); rail(2.6, DECK, 10, 20.6, DECK, 10); rail(2.6, DECK, 5.4, 2.6, DECK, 10); rail(4.6, DECK, 5.4, 4.6, DECK, 8.2)
  rail(2.4, DECK, 3.2, 6.2, DECK, 3.2)
  rail(20.6, DECK, 10, 20.6, 0, 14.6); rail(6.2, DECK, 3.2, 10.8, 0, 3.2)
  ramp('stairs', 'metal', { ...STAIRS.boiler, y: DECK, y1: 0, up: 'z' }, 0.2, 'none')
  ramp('stairs', 'metal', { ...STAIRS.slipway, y: DECK, y1: 0, up: 'x' }, 0.2, 'none')
  // Nobody walks under the stairs: old lockers and coal sacks fill it.
  ramp('none', 'metal', { ...STAIRS.boiler, y: DECK, y1: 0, up: 'z' }, 0, 'only', -0.12, -0.2)
  ramp('none', 'metal', { ...STAIRS.slipway, y: DECK, y1: 0, up: 'x' }, 0, 'only', -0.12, -0.2)
  // ---- the slip
  rail(SLIP.x0, 0, -17, SLIP.x0, 0, -5.8); rail(SLIP.x1, 0, -17, SLIP.x1, 0, -5.8)
}
/** What fills the rooms. Boxes here are what stops people and shots; the drawn thing stands inside its box. */
export interface Prop { look: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; surface: Surface }
export const PROPS: Prop[] = []
const prop = (look: string, surface: Surface, x0: number, x1: number, z0: number, z1: number, h: number, y0 = 0) => { PROPS.push({ look, surface, x0, x1, y0, y1: y0 + h, z0, z1 }); put(look, surface, x0, x1, y0, y0 + h, z0, z1, 'tall') }
/** A table shots can pass under: a top and what is below it. */
function table(look: string, x0: number, x1: number, z0: number, z1: number, h: number) {
  PROPS.push({ look, surface: 'metal', x0, x1, y0: 0, y1: h, z0, z1 })
  put(look, 'metal', x0, x1, h - 0.06, h, z0, z1, 'none'); put(look, 'metal', x0 + 0.08, x1 - 0.08, 0.25, 0.29, z0 + 0.08, z1 - 0.08, 'none')
  for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) for (const z of [z0 + 0.1, z1 - 0.1]) put(look, 'metal', x - 0.03, x + 0.03, 0, h - 0.06, z - 0.03, z + 0.03, 'none')
  put('none', 'metal', x0, x1, 0, 2.6, z0, z1, 'only')
}
{
  // Packing floor.
  for (const [x0, x1] of [[-19.2, -12.6], [-9.4, -2.8]]) { table('table', x0, x1, -8.9, -7.7, 0.9); table('table', x0, x1, -4.6, -3.4, 0.9) }
  prop('conveyor', 'metal', -20, -12.6, -12.8, -11.9, 0.85); prop('scales', 'metal', -9.4, -5.6, -12.8, -11.8, 1.0)
  prop('fish-crates', 'wood', -0.6, 2, -0.6, 1, 1.5); prop('barrels', 'metal', 0.3, 2, -17, -15.3, 1.0); prop('barrels', 'metal', -22, -20.5, -17, -15.5, 1.0)
  prop('fish-crates', 'wood', -22, -20.4, -1, 1, 1.9); prop('pallets', 'wood', -2.6, -1.2, 0, 1, 0.7)
  prop('tins', 'metal', 0.4, 2, -13.6, -11.4, 1.4); prop('trough', 'metal', -22, -21.45, -14.9, -11.7, 0.95)
  // Cold store: rows of hanging fish on racks, with one long look from the west window through the middle.
  for (const x of [-19.4, -15, -11.2, -7.4]) for (const z of [4.2, 11]) {
    PROPS.push({ look: 'fish-rack', surface: 'flesh', x0: x - 0.45, x1: x + 0.45, y0: 0, y1: 2.3, z0: z, z1: z + 4 })
    put('none', 'metal', x - 0.45, x + 0.45, 0, 2.6, z, z + 4, 'only')
    put('fish', 'flesh', x - 0.3, x + 0.3, 0.75, 2.0, z + 0.2, z + 3.8, 'none'); put('rack', 'metal', x - 0.03, x + 0.03, 2.2, 2.26, z, z + 4, 'none')
    for (const zz of [z + 0.05, z + 3.95]) for (const xx of [x - 0.4, x + 0.4]) put('rack', 'metal', xx - 0.03, xx + 0.03, 0, 2.26, zz - 0.03, zz + 0.03, 'none')
  }
  prop('ice-blocks', 'ice', -22, -20.6, 15.8, 17.4, 1.1); prop('ice-boxes', 'wood', -5.4, -4, 16.1, 17.4, 1.5)
  // Boiler house: two boilers with their fire doors to the south, the gantry runs over them.
  for (const x of [7.9, 13.4]) {
    SOLIDS.push({ look: 'boiler', surface: 'metal', blocks: 'none', tube: { from: [x, 1.5, 7.4], to: [x, 1.5, 13.2], r: 1.4 } })
    put('boiler-base', 'brick', x - 1.4, x + 1.4, 0, 1.2, 7.5, 13.1, 'none'); put('none', 'metal', x - 1.4, x + 1.4, 0, 2.95, 7.4, 13.2, 'only')
    PROPS.push({ look: 'boiler', surface: 'metal', x0: x - 1.4, x1: x + 1.4, y0: 0, y1: 2.9, z0: 7.4, z1: 13.2 })
  }
  SOLIDS.push({ look: 'tank', surface: 'metal', blocks: 'solid', tube: { from: [17.9, 0, 12.4], to: [17.9, 3.6, 12.4], r: 1.05 } }); PROPS.push({ look: 'tank', surface: 'metal', x0: 16.85, x1: 18.95, y0: 0, y1: 3.6, z0: 11.35, z1: 13.45 })
  prop('coal-bunker', 'wood', -0.6, 1.8, 8.4, 11.4, 1.2); prop('workbench', 'wood', 1.1, 2, 2.2, 4.4, 0.95); prop('coal-sacks', 'wood', -3.6, -2.4, 15.9, 17.4, 0.9)
  prop('barrow', 'metal', 1.8, 2.5, 8.9, 10.5, 0.75); prop('bench', 'wood', 6.6, 10.4, 16.7, 17.4, 0.45) // the bench where the shift changed: 0.35 m of seat at the wall, and the row of their boots before it, which is in the box so that nobody walks through them
  // Slipway: a boat on its cradle, the winch above the slip.
  prop('boat', 'wood', 16, 18.6, -10.6, -4.4, 1.9); prop('winch', 'metal', 9.1, 10.9, -1.1, 0.3, 1.2)
  prop('fish-crates', 'wood', 20.8, 22.4, 3.4, 5, 1.7); prop('nets', 'wood', 2.4, 3.5, -9, -6.6, 0.9); prop('barrels', 'metal', 4.7, 6.2, 3.4, 5, 1.0)
  prop('barrels', 'metal', 20.8, 22.4, -17, -15.6, 1.0)
  // What stands at the walls: cases, buckets, boxes, pots for lobsters. tools/world/litter.py fills each box with what belongs to the room.
  for (const [x0, x1, z0, z1, h] of [
    [-22, -21.4, -9, -7, 0.75], [-15.7, -14.1, -17, -16.45, 0.65], [-7.9, -6.3, -17, -16.45, 0.75],
    [-22, -21.45, 4.9, 6.9, 0.75], [-4.55, -4, 7, 9, 0.75], [-13.9, -12.3, 1.4, 1.95, 0.65],
    [11.4, 13.2, 16.85, 17.4, 0.75], [18.2, 19.9, 16.85, 17.4, 0.65], [9.6, 11.3, 5.4, 5.95, 0.75], [14, 15.4, 5.4, 5.95, 0.65], [-3.6, -3.05, 6, 8, 0.65],
    [21.85, 22.4, -7.2, -5.6, 0.75], [15.3, 16.9, -17, -16.45, 0.75], [2.4, 2.95, -14.9, -12.9, 0.75], [18.2, 20, 4.4, 5, 0.65],
  ] as const) prop('things', 'wood', x0, x1, z0, z1, h)
  // The pipes and rods that lean in three of them stand higher than their box. A shot meets them up there, and nobody walks into that.
  for (const [x0, x1, z0, z1, h] of [[12.5, 13.06, 16.93, 17.16, 1.66], [9.78, 10.34, 5.48, 5.71, 1.6], [-3.53, -3.41, 6.77, 7.26, 1.46]] as const) put('none', 'metal', x0, x1, 0.6, h, z0, z1, 'none')
  // Room for what stations draws.
  const stand = (p: Place, s: { w: number; d: number; h: number }) => {
    const side = Math.abs(Math.sin(p.yaw)) > 0.5, w = (side ? s.d : s.w) / 2, d = (side ? s.w : s.d) / 2
    put('none', 'metal', p.at[0] - w, p.at[0] + w, 0, 2.6, p.at[2] - d, p.at[2] + d, 'only')
  }
  for (const p of PERKS) stand(p, LOCKER)
  for (const p of CRATES) stand(p, CRADLE)
}

/** Height of the ground outside the walls: a narrow apron, then a slope of rock into the sea. */
export function outsideGround(x: number, z: number): number {
  const { x0, x1, z0, z1 } = BUILDING
  if (x > SLIP.x0 && x < SLIP.x1 && z < z0 + 1) return slipFloor(z)
  const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
  return Math.max(SEABED, APRON - Math.max(0, d - SHORE.flat) * (APRON - SEABED) / (SHORE.end - SHORE.flat))
}

/** The highest floor under a point that is not above y. null outside. */
export function floorAt(x: number, z: number, y: number): { y: number; floor: Floor } | null {
  let best: Floor | null = null, top = -Infinity
  for (const f of FLOORS) {
    if (x < f.x0 - 0.02 || x > f.x1 + 0.02 || z < f.z0 - 0.02 || z > f.z1 + 0.02) continue
    const h = heightOn(f, x, z)
    if (h <= y && h > top) { top = h; best = f }
  }
  return best && { y: top, floor: best }
}
export function heightOn(f: Floor, x: number, z: number): number {
  if (!f.up) return f.y
  const k = f.up === 'x' ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0)
  return f.y + (f.y1 - f.y) * Math.min(1, Math.max(0, k))
}
export function zoneOf(x: number, z: number): ZoneId | null {
  for (const zone of ZONES) for (const [x0, x1, z0, z1] of zone.rects) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return zone.id
  if (x >= SLIP.x0 && x <= SLIP.x1 && z >= SLIP.bottom && z <= SLIP.top) return 'slipway'
  return null
}

// ---------------------------------------------------------------- light
/** Where the moon stands: the way its light travels. */
export const MOON: V3 = [0.42, -0.5, 0.757]
export interface Lamp {
  id: string; zone: ZoneId; at: V3
  /** Linear colour, and how strong the bake makes it (watts in Blender). */
  color: V3; power: number
  /** What hangs there. fire burns on when the current fails. */
  kind: 'pendant' | 'tube' | 'wall' | 'flood' | 'red' | 'fire'
  /** The way it shines, and how wide (full angle, radians). */
  dir: V3; cone: number
}
// One strong colour for each room against a cold night: work lamps in the packing hall, blue-green in the cold store with one amber bulb at its door,
// the fires in the boiler house, and on the slip a storm with the two lights of the harbour. What stands around is muted, so that the colour is theirs.
const WORK: V3 = [1, 0.52, 0.17], AMBER: V3 = [1, 0.42, 0.08], TEAL: V3 = [0.2, 0.82, 0.88], STORM: V3 = [0.5, 0.8, 1], EMBER: V3 = [1, 0.34, 0.075], FIRE: V3 = [1, 0.21, 0.025]
/** Where the fires of the boilers burn, in z. */
export const FIRES = 13.45
export const LAMPS: Lamp[] = [
  { id: 'packing-west', zone: 'packing', kind: 'pendant', at: [-15.9, 3.0, -4], color: WORK, power: 1100, dir: [0, -1, 0], cone: 2.2 },
  { id: 'packing-salt', zone: 'packing', kind: 'pendant', at: [-15.9, 3.0, -8.3], color: WORK, power: 700, dir: [0, -1, 0], cone: 2.2 },
  { id: 'packing-east', zone: 'packing', kind: 'pendant', at: [-6.1, 3.0, -4], color: WORK, power: 760, dir: [0, -1, 0], cone: 2.2 },
  { id: 'packing-freezer', zone: 'packing', kind: 'wall', at: [-17.2, 2.85, 0.78], color: WORK, power: 150, dir: [0, -0.6, -0.8], cone: 2.7 },
  { id: 'cold-tube', zone: 'cold', kind: 'tube', at: [-13.1, 2.72, 9.7], color: TEAL, power: 900, dir: [0, -1, 0], cone: 2.1 },
  { id: 'cold-freezer', zone: 'cold', kind: 'wall', at: [-15.3, 2.7, 1.62], color: AMBER, power: 260, dir: [0, -0.6, 0.8], cone: 2.7 },
  { id: 'cold-shutter', zone: 'cold', kind: 'wall', at: [-4.22, 2.7, 11.2], color: TEAL, power: 260, dir: [-0.8, -0.6, 0], cone: 2.7 },
  { id: 'cold-north', zone: 'cold', kind: 'wall', at: [-7.4, 2.7, 1.62], color: TEAL, power: 260, dir: [0, -0.6, 0.8], cone: 2.7 },
  { id: 'boiler-fire-west', zone: 'boiler', kind: 'fire', at: [7.9, 0.95, FIRES], color: FIRE, power: 1700, dir: [0, 0.05, 1], cone: 2.8 },
  { id: 'boiler-fire-east', zone: 'boiler', kind: 'fire', at: [13.4, 0.95, FIRES], color: FIRE, power: 1700, dir: [0, 0.05, 1], cone: 2.8 },
  { id: 'boiler-gantry', zone: 'boiler', kind: 'pendant', at: [10.6, 5.75, 9.1], color: EMBER, power: 800, dir: [0, -1, 0], cone: 2.4 },
  { id: 'boiler-nook', zone: 'boiler', kind: 'wall', at: [-3.35, 2.9, 3.6], color: EMBER, power: 330, dir: [0.8, -0.6, 0], cone: 2.7 },
  { id: 'boiler-shutter', zone: 'boiler', kind: 'wall', at: [-3.38, 2.75, 11.2], color: EMBER, power: 260, dir: [0.8, -0.6, 0], cone: 2.7 },
  { id: 'boiler-stairs', zone: 'boiler', kind: 'wall', at: [22.15, 2.8, 16.2], color: EMBER, power: 240, dir: [-0.8, -0.6, 0], cone: 2.7 },
  { id: 'boiler-east', zone: 'boiler', kind: 'wall', at: [22.15, 2.55, 8.1], color: EMBER, power: 270, dir: [-0.8, -0.6, 0], cone: 2.7 },
  { id: 'slipway-flood', zone: 'slipway', kind: 'flood', at: [13.2, 6.1, 4.55], color: STORM, power: 1000, dir: [-0.22, -0.62, -0.75], cone: 2.1 },
  { id: 'slipway-dock', zone: 'slipway', kind: 'flood', at: [22, 5.3, -7.2], color: STORM, power: 1100, dir: [-0.62, -0.78, 0], cone: 2.1 },
  { id: 'slipway-gate', zone: 'slipway', kind: 'wall', at: [5.05, 5.7, 4.78], color: WORK, power: 130, dir: [0, -0.6, -0.8], cone: 2.7 },
  { id: 'slipway-outside', zone: 'slipway', kind: 'wall', at: [14.9, 4.75, -17.64], color: WORK, power: 420, dir: [0, -0.7, -0.7], cone: 2.8 }, // over the arm of the slip, for whoever comes home by sea
]
/** The lamps that move. Each is baked alone, as it reaches every point past walls and tables, into one channel of light-live.webp; signals.ts says where it points right now, and
 *  shade.ts multiplies the two. field: 0 red, 1 green, 2 blue. Two may share a channel when a wall is between them. power: watts of a bulb that shines all round, but for the lighthouse, which is as far as the moon. */
export interface Signal { id: 'tide-lamp' | 'harbour-red' | 'harbour-green' | 'lighthouse'; zone: ZoneId; field: 0 | 1 | 2; at: V3; color: V3; power: number }
export const SIGNALS: Record<'tide' | 'red' | 'green' | 'far', Signal> = {
  tide: { id: 'tide-lamp', zone: 'packing', field: 0, at: [1.55, 3.5, -2.6], color: [1, 0.045, 0.02], power: 900 }, // over the dock shutter
  red: { id: 'harbour-red', zone: 'slipway', field: 0, at: [14.6, 3.3, -14.6], color: [1, 0.05, 0.025], power: 330 }, // whoever comes home has red to his left and green to his right
  green: { id: 'harbour-green', zone: 'slipway', field: 1, at: [5.4, 3.3, -14.6], color: [0.05, 1, 0.42], power: 250 },
  far: { id: 'lighthouse', zone: 'slipway', field: 2, at: [70, 26, -330], color: [1, 0.93, 0.74], power: 9 },
}
/** The lanterns of the harbour hang on this much chain. */
export const LANTERN = 3.5
/** Where the pictures all round were taken that shiny things show (rooms.ts): three in each zone, one in the nook of the boiler house and one out at sea.
 *  The order is that of the layers in the files. After a change here, or a new bake: node tools/world/rooms.mjs */
export const VIEWS: V3[] = [
  [-17, 1.6, -6.2], [-4.6, 1.6, -6.2], [-11, 1.6, -14.3], // packing
  [-17.2, 1.5, 9.6], [-9.3, 1.5, 9.6], [-13.1, 1.5, 2.7], // cold
  [3.9, 1.6, 14.4], [10.65, 1.6, 15.4], [20.2, 1.6, 8.6], // boiler
  [5, 1.7, -10], [12.4, 1.7, -1.6], [20.4, 1.7, -8.6], // slipway
  [-0.7, 1.6, 3.2], [-6, 2.2, -25], // the nook, the sea
]
/** The box a picture is set right to: x, y and z from, then to. Its lid is at the height of the lamps and not at the ceiling, because the lamps are what one sees in a table, and over them it is dark. */
export const VIEW_BOXES: [V3, V3][] = [
  [[-22, 0, -17], [2, 3.05, 1]], [[-22, 0, 1.4], [-4, 2.75, 17.4]], [[-3.6, 0, 5.2], [22.4, 5.8, 17.4]], [[2.4, 0, -17], [22.4, 5.9, 5]],
  [[-3.6, 0, 1.4], [2, 2.95, 5.2]], [[-60, -1.2, -80], [60, 30, -17.4]],
]
/** Ways for the camera at the start of a run, to be shown in this order: in from the sea, along the lit windows, and down to where the
 *  player's eyes are. The last one ends there, with the same look, so that nothing jumps when the player takes over. They are short: a
 *  camera that rushes past glittering water and lit tables makes them flash. At 2, 1.5 and 1.5 s they keep to three flashes a second. */
export const EYE = 1.65
export const SHOTS: { id: string; from: V3; to: V3; look: V3; fov: number; tall?: number }[] = [
  { id: 'sea', from: [30.6, 2.3, -61.6], to: [29.4, 2.2, -59], look: [10, 7.5, 0], fov: 42 },
  { id: 'windows', from: [-19.1, 1.86, -19.98], to: [-18.3, 1.82, -19.9], look: [-3.5, 1.9, -17.2], fov: 52, tall: 62 },
  { id: 'floor', from: [START.at[0], 2.1, -4.8], to: [START.at[0], EYE, START.at[2]], look: [START.at[0], EYE, -17], fov: 78 },
]
/** Signs on the walls: the middle of each, where it looks, how wide it is (half as high), and its cell in signs.webp (tools/world/signs.py). tall: only so much of the height of the cell, from its middle. left: how much of the paint is left at its left and right end. */
export const SIGNS: { cell: number; at: V3; yaw: number; w: number; tall?: number; left?: [number, number] }[] = [
  { cell: 0, at: [-17.2, 3.45, 0.97], yaw: FACE.N, w: 1.5 }, { cell: 1, at: [-17.2, 2.9, 1.43], yaw: FACE.S, w: 1.3 },
  { cell: 2, at: [1.97, 4.3, -2.6], yaw: FACE.W, w: 1.6 }, { cell: 1, at: [2.46, 3.4, -2.6], yaw: FACE.E, w: 1.5 },
  { cell: 3, at: [-4.03, 2.05, 14.95], yaw: FACE.W, w: 1.1 }, { cell: 0, at: [-3.57, 3.15, 13], yaw: FACE.E, w: 1.3 },
  { cell: 2, at: [3.6, 6.6, 5.43], yaw: FACE.S, w: 1.2 }, { cell: 3, at: [3.6, 5.95, 4.94], yaw: FACE.N, w: 1.2 },
  { cell: 4, at: [4.4, 3.5, -16.94], yaw: FACE.S, w: 1.7 }, { cell: 10, at: [15.1, 3.55, -16.94], yaw: FACE.S, w: 1.9 },
  { cell: 5, at: [1.98, 4.65, -12.6], yaw: FACE.W, w: 3.4 }, { cell: 9, at: [-9.2, 4.2, 0.98], yaw: FACE.N, w: 4.6 },
  { cell: 6, at: [-12.9, 2.98, 0.97], yaw: FACE.N, w: 1.4 }, { cell: 12, at: [-5.6, 2.98, 0.97], yaw: FACE.N, w: 1.3 },
  { cell: 7, at: [-4.02, 2.1, 5.4], yaw: FACE.W, w: 2.2 }, { cell: 8, at: [3.2, 2.2, 5.43], yaw: FACE.S, w: 1.2 }, { cell: 11, at: [-3.58, 2.6, 9.2], yaw: FACE.E, w: 2 },
  { cell: 13, at: [12.4, 8.4, -17.43], yaw: FACE.N, w: 6.6 }, // on the gable, for whoever comes by sea
  // The shoal on the wall of the packing hall, between the lower and the upper windows. Someone thought it would cheer the place up. The last one is no cod. It hangs before the beam of the last window hides the wall, and from where the shift begins it is behind a jacket.
  // None of them is behind a post of the roof.
  ...([[-19, 0.02, 0.45, 0.8], [-16.3, -0.04, 0.9, 1], [-13.15, 0.04, 1, 0.75], [-10.2, -0.03, 0.6, 1], [-7.3, 0.03, 1, 0.9]] as const)
    .map(([x, y, a, b]) => ({ cell: 14, at: [x, 2.79 + y, -16.965] as V3, yaw: FACE.S, w: 2.2, tall: 0.64, left: [a, b] as [number, number] })), { cell: 15, at: [-4.75, 2.77, -16.965], yaw: FACE.S, w: 2.05, tall: 0.64 },
]
/** Strength of the moon and the sky in the bake, and the turn that puts the bright gap in the clouds where the moon is. */
export const MOON_LIGHT = 8, MOON_COLOR: V3 = [0.55, 0.75, 1], SKY_LIGHT = 1.4, SKY_TURN = 1.25
