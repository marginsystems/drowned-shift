import type { Surface } from '../../contract.ts'
import { SEABED, SLIP, WALL, WINDOW } from './building.ts'
import { DOORS, HIGH, WINDOWS } from './places.ts'
import { box, ramp, type Blocks, type Solid } from './shapes.ts'

interface Hole {
  at: number
  w: number
  y0: number
  y1: number
  look?: 'window' | 'glass'
}

function wall(
  axis: 'x' | 'z',
  face: number,
  from: number,
  to: number,
  top: number,
  look: string,
  surface: Surface,
  holes: Hole[] = [],
  bottom = -1,
): Solid[] {
  const parts: Solid[] = []
  const piece = (a: number, b: number, y0: number, y1: number, l = look, s = surface, blocks: Blocks = 'solid') => {
    if (b - a < 1e-6 || y1 - y0 < 1e-6) return
    parts.push(
      axis === 'x'
        ? box(l, s, a, b, y0, y1, face, face + WALL, blocks)
        : box(l, s, face, face + WALL, y0, y1, a, b, blocks),
    )
  }
  const cuts = [...new Set([from, to, ...holes.flatMap(h => [h.at - h.w / 2, h.at + h.w / 2])])].sort((p, q) => p - q)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i],
      mid = (a + b) / 2
    let y = bottom
    for (const h of holes.filter(h => Math.abs(h.at - mid) < h.w / 2).sort((p, q) => p.y0 - q.y0)) {
      piece(a, b, y, h.y0)
      y = h.y1
      if (h.look === 'window') piece(a, b, h.y0, h.y1, 'none', 'glass', 'only')
      if (h.look === 'glass') piece(a, b, h.y0, h.y1, 'glass', 'glass')
    }
    piece(a, b, y, top)
  }
  return parts
}

const holesFor = (side: 'x' | 'z', where: number): Hole[] => [
  ...WINDOWS.filter(
    w =>
      !w.open &&
      (side === 'x') === Math.abs(Math.sin(w.yaw)) < 0.5 &&
      Math.abs(w.at[side === 'x' ? 2 : 0] - where) < 0.5,
  ).map(w => ({
    at: w.at[side === 'x' ? 0 : 2],
    w: w.width,
    y0: WINDOW.sill,
    y1: WINDOW.top,
    look: 'window' as const,
  })),
  ...DOORS.filter(d => d.axis === side && Math.abs(d.at[side === 'x' ? 2 : 0] - where) < 0.5).map(d => ({
    at: d.at[side === 'x' ? 0 : 2],
    w: d.w,
    y0: d.at[1],
    y1: d.at[1] + d.h,
  })),
  ...HIGH.filter(h => h.axis === side && Math.abs(h.wall - where) < 0.5).map(h => ({ ...h, look: 'glass' as const })),
]
const inX = (a: number, b: number) => (h: Hole) => h.at > a && h.at < b

export const SHELL: Solid[] = [
  ...wall('x', -17.4, -22.4, 2, 5.6, 'wall-packing', 'brick', holesFor('x', -17.2).filter(inX(-22, 2))),
  ...wall(
    'x',
    -17.4,
    2,
    22.8,
    7.5,
    'wall-slipway',
    'brick',
    [...holesFor('x', -17.2).filter(inX(2, 23)), { at: 10, w: 7, y0: -3.2, y1: SLIP.mouth }],
    -3.2,
  ),
  ...wall('z', -22.4, -17, 1.4, 5.6, 'wall-packing', 'brick'),
  ...wall('z', -22.4, 1.4, 17.4, 5.6, 'wall-cold', 'brick', holesFor('z', -22.2)),
  ...wall('x', 17.4, -22.4, -4, 5.6, 'wall-cold', 'brick', holesFor('x', 17.6).filter(inX(-22, -4))),
  ...wall('x', 17.4, -4, 22.8, 7.5, 'wall-boiler', 'brick', holesFor('x', 17.6).filter(inX(-4, 23))),
  ...wall('z', 22.4, -17, 5, 7.5, 'wall-slipway', 'brick', holesFor('z', 22.6)),
  ...wall('z', 22.4, 5, 17.4, 7.5, 'wall-boiler', 'brick'),
  ...wall('z', 2, -17, 5, 7.5, 'wall-packing', 'brick', holesFor('z', 2.2)),
  ...wall('x', 1, -22, 2, 5.6, 'wall-packing', 'brick', holesFor('x', 1.2)),
  ...wall('z', -4, 1.4, 17.4, 7.5, 'wall-boiler', 'brick', holesFor('z', -3.8)),
  ...wall('x', 5, 2, 22.4, 7.5, 'wall-boiler', 'brick', holesFor('x', 5.2)),
  box('roof', 'metal', -22.4, 2, 5.6, 5.8, -17.4, 1.4),
  box('roof-cold', 'metal', -22, -4, 3.4, 3.6, 1.4, 17.4),
  box('roof', 'metal', 2, 22.8, 7.5, 7.7, -17.4, 5.4),
  box('roof', 'metal', -4, 22.8, 7.5, 7.7, 5.4, 17.8),
  box('roof', 'metal', -4, 2, 7.5, 7.7, 1.4, 5.4),
  box('floor-packing', 'concrete', -22, 2.4, -1, 0, -17, 1.4, 'none'),
  box('floor-cold', 'ice', -22, -3.6, -1, 0, 1.4, 17.4, 'none'),
  box('floor-boiler', 'concrete', -3.6, 22.4, -1, 0, 5.4, 17.4, 'none'),
  box('floor-boiler', 'concrete', -3.6, 2, -1, 0, 1.4, 5.4, 'none'),
  box('floor-slipway', 'concrete', 2.4, 22.4, -1, 0, -5, 5, 'none'),
  box('floor-dock', 'wood', 2.4, 6.5, -3.2, 0, -17, -5, 'none'),
  box('floor-dock', 'wood', 13.5, 22.4, -3.2, 0, -17, -5, 'none'),
  ramp(
    'floor-slip',
    'concrete',
    { x0: SLIP.x0, x1: SLIP.x1, z0: SLIP.bottom, z1: SLIP.top, y: SEABED, y1: 0, up: 'z' },
    0.6,
    'none',
  ),
  box('stone', 'brick', 5.9, 6.5, -3.4, 0.1, -25, -17.4),
  box('stone', 'brick', 13.5, 14.1, -3.4, 0.1, -25, -17.4),
]
