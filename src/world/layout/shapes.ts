import type { Surface } from '../../contract.ts'
import type { V3 } from './building.ts'

export type Blocks = 'solid' | 'tall' | 'none' | 'only'
export interface Solid {
  corners?: V3[]
  tube?: { from: V3; to: V3; r: number }
  look: string
  surface: Surface
  blocks: Blocks
}
export interface Slope {
  x0: number
  x1: number
  z0: number
  z1: number
  y: number
  y1: number
  up: 'x' | 'z'
}

export function box(
  look: string,
  surface: Surface,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  blocks: Blocks = 'solid',
): Solid {
  return {
    look,
    surface,
    blocks,
    corners: [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y0, z1],
      [x0, y0, z1],
      [x0, y1, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
  }
}

export function ramp(
  look: string,
  surface: Surface,
  f: Slope,
  depth: number,
  blocks: Blocks,
  lift = 0,
  to?: number,
): Solid {
  const h = (x: number, z: number) => (f.up === 'z' ? (z === f.z0 ? f.y : f.y1) : x === f.x0 ? f.y : f.y1) + lift
  const { x0, x1, z0, z1 } = f,
    under = (x: number, z: number) => Math.min(to ?? h(x, z) - depth, h(x, z) - 0.001)
  return {
    look,
    surface,
    blocks,
    corners: [
      [x0, under(x0, z0), z0],
      [x1, under(x1, z0), z0],
      [x1, under(x1, z1), z1],
      [x0, under(x0, z1), z1],
      [x0, h(x0, z0), z0],
      [x1, h(x1, z0), z0],
      [x1, h(x1, z1), z1],
      [x0, h(x0, z1), z1],
    ],
  }
}

export function rail(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Solid[] {
  const along = Math.abs(bx - ax) > Math.abs(bz - az) ? 'x' : 'z',
    t = 0.03
  if (along === 'x' ? bx < ax : bz < az) {
    ;[ax, ay, az, bx, by, bz] = [bx, by, bz, ax, ay, az]
  }
  const f: Slope =
    along === 'x'
      ? { x0: ax, x1: bx, z0: az - t, z1: az + t, y: ay, y1: by, up: 'x' }
      : { x0: ax - t, x1: ax + t, z0: az, z1: bz, y: ay, y1: by, up: 'z' }
  const h = (x: number, z: number) => ((along === 'x' ? x === ax : z === az) ? ay : by)
  const at = (lift: number): V3[] => [
    [f.x0, h(f.x0, f.z0) + lift, f.z0],
    [f.x1, h(f.x1, f.z0) + lift, f.z0],
    [f.x1, h(f.x1, f.z1) + lift, f.z1],
    [f.x0, h(f.x0, f.z1) + lift, f.z1],
  ]
  const parts: Solid[] = [
    ramp('rail', 'metal', f, 0.05, 'none', 1.05),
    ramp('rail', 'metal', f, 0.04, 'none', 0.55),
    ramp('rail', 'metal', f, 0.12, 'none', 0.12),
    { look: 'none', surface: 'metal', blocks: 'only', corners: [...at(-0.1), ...at(2.4)] },
  ]
  const len = Math.hypot(bx - ax, bz - az),
    n = Math.max(1, Math.round(len / 1.9))
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      x = ax + (bx - ax) * k,
      y = ay + (by - ay) * k,
      z = az + (bz - az) * k
    parts.push(box('rail', 'metal', x - 0.025, x + 0.025, y, y + 1.03, z - 0.025, z + 0.025, 'none'))
  }
  return parts
}
