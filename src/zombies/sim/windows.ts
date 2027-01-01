import * as THREE from 'three'
import type { WindowSpot } from '../../contract.ts'
import { PLANKS, RISE, WINDOW } from '../tuning.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Modes } from './modes.ts'

export interface Win {
  spot: WindowSpot
  ix: number
  iz: number
  sx: number
  sz: number
  from: number
  front: (Drowned | null)[]
  climber: Drowned | null
  pitch: number
  deep: number
  high: Float32Array
  users: number
}

export interface Windows {
  windowOf: (s: WindowSpot) => Win
  boards: (w: Win) => number
  atSill: (w: Win) => boolean
  begin: (z: Drowned, s: WindowSpot) => void
  clear: () => void
}

const V = new THREE.Vector3(),
  D = new THREE.Vector3()

export const ground = (w: Win, d: number): number => {
  const u = Math.min(1, Math.max(0, (w.from - d) / Math.max(0.01, w.from - WINDOW.front))) * 16,
    i = Math.min(15, u | 0)
  return w.high[i] + (w.high[i + 1] - w.high[i]) * (u - i)
}

export const slotX = (w: Win, k: number): number => (k - (w.front.length - 1) / 2) * WINDOW.gap

export function inside(z: Drowned, w: Win, b: number): number {
  const s = w.spot.position
  return (z.wp[b * 3] - s.x) * w.ix + (z.wp[b * 3 + 2] - s.z) * w.iz
}

export function leaveWindow(z: Drowned): void {
  const w = z.win
  if (!w) return
  if (z.spotIx >= 0 && w.front[z.spotIx] === z) w.front[z.spotIx] = null
  if (w.climber === z) w.climber = null
  w.users--
  z.win = null
  z.spotIx = -1
}

export function createWindows(ctx: SimCtx, { between }: Dice, { enter }: Modes): Windows {
  const wins = new Map<string, Win>()

  function measure(s: WindowSpot): Win {
    const ix = -Math.sin(s.yaw),
      iz = -Math.cos(s.yaw),
      n = Math.max(1, Math.min(3, Math.floor((s.width + 0.15) / WINDOW.gap))),
      from = Math.max(1, (s.position.x - s.outside.x) * ix + (s.position.z - s.outside.z) * iz)
    return {
      spot: s,
      ix,
      iz,
      sx: iz,
      sz: -ix,
      from,
      front: Array.from({ length: n }, () => null),
      climber: null,
      ...opening(s, ix, iz),
      high: slope(s, ix, iz, from),
      users: 0,
    }
  }

  function opening(s: WindowSpot, ix: number, iz: number) {
    const top = ctx.world.ray(V.set(s.position.x, s.position.y + s.sill + 0.2, s.position.z), D.set(0, 1, 0), 2.4),
      side = s.width / 2 + 0.12,
      wall = ctx.world.ray(
        V.set(s.position.x + ix * 0.9 + iz * side, s.position.y + s.sill + 0.5, s.position.z + iz * 0.9 - ix * side),
        D.set(-ix, 0, -iz),
        1.2,
      )
    return {
      pitch: (top ? top.distance + 0.2 : 1.25) / PLANKS.length,
      deep: wall ? Math.max(0, 0.9 - wall.distance) : 0.12,
    }
  }

  function slope(s: WindowSpot, ix: number, iz: number, from: number) {
    const high = new Float32Array(17)
    for (let i = 0; i <= 16; i++) {
      const u = i / 16,
        d = from * (1 - u) + WINDOW.front * u,
        line = s.outside.y + (s.position.y - s.outside.y) * u,
        h = ctx.world.ray(V.set(s.position.x - ix * d, line + 1, s.position.z - iz * d), D.set(0, -1, 0), 2.4)
      high[i] = h ? h.point.y : line
    }
    return high
  }

  function windowOf(s: WindowSpot): Win {
    let w = wins.get(s.id)
    if (!w) {
      w = measure(s)
      wins.set(s.id, w)
    }
    return w
  }

  const boards = (w: Win) => ctx.rules.boards.get(w.spot.id) ?? 0

  function atSill(w: Win) {
    const s = w.spot,
      p = ctx.player.position,
      x = p.x - s.position.x,
      z = p.z - s.position.z,
      deep = x * w.ix + z * w.iz
    return deep > -0.2 && deep < WINDOW.through + 0.3 && Math.abs(x * w.sx + z * w.sz) < s.width / 2 + 0.7
  }

  function begin(z: Drowned, s: WindowSpot) {
    const w = windowOf(s)
    leaveWindow(z)
    z.win = w
    w.users++
    z.rowX = (ctx.random() - 0.5) * Math.min(3, Math.max(1, s.width + 1))
    const back = ctx.random() * 0.8
    z.position.set(
      s.position.x - w.ix * (w.from + back) + w.sx * z.rowX,
      s.outside.y - RISE.under,
      s.position.z - w.iz * (w.from + back) + w.sz * z.rowX,
    )
    z.yaw = s.yaw + (ctx.random() - 0.5) * 0.7
    z.until = between(RISE.seconds)
    z.stareAt = 0.35 + ctx.random() * 0.2
    z.wind = between(RISE.stare)
    z.markAt = ctx.now
    z.snap = true
    z.ways = 0
    enter(z, Mode.Rise)
  }

  return { windowOf, boards, atSill, begin, clear: () => wins.clear() }
}
