// A small level for tests and for dev/zombies.html: two rooms with a doorway between them, a third behind a closed door,
// tables, four windows and a slip. Boxes only, with the same promises as the real World.
import * as THREE from 'three'
import type { DoorSpot, Hit, WindowSpot, World } from '../../src/contract.ts'
export interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
  kind: 'wall' | 'table' | 'floor' | 'sill' | 'lintel'
}
const H = 3,
  T = 0.12,
  CELL = 0.2,
  X0 = -9,
  Z0 = -7,
  NX = 125,
  NZ = 70

export function makeLevel(open = new Set<string>()) {
  const boxes: Box[] = [],
    windows: WindowSpot[] = [],
    doors: DoorSpot[] = []
  const box = (kind: Box['kind'], x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = H) =>
    boxes.push({ kind, x0, x1, y0, y1, z0, z1 })
  /** A wall along x or z with holes: [centre, width, sill]. A sill of 0 is a doorway. */
  function wall(axis: 'x' | 'z', at: number, a: number, b: number, holes: [number, number, number][]) {
    const put = (kind: Box['kind'], p: number, q: number, y0: number, y1: number) =>
      axis === 'x' ? box(kind, p, q, at - T, at + T, y0, y1) : box(kind, at - T, at + T, p, q, y0, y1)
    let p = a
    for (const [c, w, s] of [...holes].sort((m, n) => m[0] - n[0])) {
      put('wall', p, c - w / 2, 0, H)
      if (s > 0) put('sill', c - w / 2, c + w / 2, 0, s)
      put('lintel', c - w / 2, c + w / 2, Math.max(2.2, s + 1.4), H)
      p = c + w / 2
    }
    put('wall', p, b, 0, H)
  }
  box('floor', -20, 30, -20, 20, -1, 0)
  wall('x', -5, -7, 13, [
    [-3, 1.3, 0.95],
    [2, 1.7, 0.85],
    [9, 1.3, 0.95],
  ])
  wall('x', 5, -7, 13, [
    [-2, 1.3, 0.95],
    [9, 2.4, 0],
  ])
  wall('z', -7, -5, 5, [])
  wall('z', 13, -5, 5, [])
  wall('z', 5, -5, 5, [[1, 1.1, 0]])
  wall('z', -4.5, 0, 5, [[2.5, 1.1, 0]])
  wall('x', 0, -7, -4.5, [])
  box('table', -2, 2, -1.2, -0.3, 0, 0.9)
  box('table', 0.5, 1.4, 1.5, 4, 0, 0.9)
  box('table', 8, 10.5, -1, 0, 0, 0.9)
  const win = (id: string, x: number, z: number, yaw: number, width: number, sill: number, zone = 'a', deep = -0.5) => {
    const ix = -Math.sin(yaw),
      iz = -Math.cos(yaw)
    windows.push({
      id,
      zone,
      position: new THREE.Vector3(x, 0, z),
      yaw,
      outside: new THREE.Vector3(x - ix * 5, deep, z - iz * 5),
      inside: new THREE.Vector3(x + ix * 0.8, 0, z + iz * 0.8),
      width,
      sill,
      open: sill === 0,
    })
  }
  win('w1', -3, -5, Math.PI, 1.3, 0.95)
  win('w2', 2, -5, Math.PI, 1.7, 0.85)
  win('w3', 9, -5, Math.PI, 1.3, 0.95, 'b')
  win('w4', -2, 5, 0, 1.3, 0.95)
  win('slip', 9, 5, 0, 2.4, 0, 'b')
  doors.push({
    id: 'closed',
    zone: 'a',
    position: new THREE.Vector3(-4.5, 0, 2.5),
    yaw: Math.PI / 2,
    cost: 750,
    joins: ['a', 'c'],
    label: 'Closed',
    size: { w: 1.1, h: 2.2 },
  })
  const door: Box = { kind: 'wall', x0: -4.5 - 0.06, x1: -4.5 + 0.06, y0: 0, y1: 2.2, z0: 1.95, z1: 3.05 }
  const shut = [...boxes, door],
    solid = () => (open.has('closed') ? boxes : shut)
  let grid: Uint8Array
  function flood() {
    grid = new Uint8Array(NX * NZ)
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const x = X0 + i * CELL,
          z = Z0 + j * CELL,
          r = 0.3
        for (const b of solid())
          if (b.y0 < 1.5 && b.y1 > 0.3 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) {
            grid[j * NX + i] = 1
            break
          }
      }
  }
  flood()
  const cell = (p: THREE.Vector3) => {
    let i = Math.round((p.x - X0) / CELL),
      j = Math.round((p.z - Z0) / CELL)
    i = Math.min(NX - 1, Math.max(0, i))
    j = Math.min(NZ - 1, Math.max(0, j))
    if (!grid[j * NX + i]) return j * NX + i
    for (let r = 1; r < 4; r++)
      for (let b = -r; b <= r; b++)
        for (let a = -r; a <= r; a++) {
          const k = (j + b) * NX + i + a
          if (k >= 0 && k < grid.length && !grid[k]) return k
        }
    return -1
  }
  const from = new Int32Array(NX * NZ),
    cost = new Float32Array(NX * NZ)
  const free = (a: number, b: number) => {
    const ax = a % NX,
      ay = (a / NX) | 0,
      bx = b % NX,
      by = (b / NX) | 0,
      n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2
    for (let k = 0; k <= n; k++)
      if (grid[Math.round(ay + ((by - ay) * k) / n) * NX + Math.round(ax + ((bx - ax) * k) / n)]) return false
    return true
  }
  function path(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
    const s = cell(a),
      e = cell(b)
    if (s < 0 || e < 0) return []
    if (s === e) return [b.clone()]
    from.fill(-1)
    cost.fill(Infinity)
    cost[s] = 0
    const ring: number[][] = [[s]],
      ex = e % NX,
      ey = (e / NX) | 0,
      h = (k: number) => Math.hypot((k % NX) - ex, ((k / NX) | 0) - ey),
      base = h(s)
    for (let f = 0; f < 4000; f++) {
      const q = ring[f]
      if (!q) continue
      for (let n = 0; n < q.length; n++) {
        const k = q[n]
        if (k === e) {
          f = 1e9
          break
        }
        const x = k % NX
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue
            const m = k + dy * NX + dx
            if (x + dx < 0 || x + dx >= NX || m < 0 || m >= grid.length || grid[m]) continue
            if (dx && dy && (grid[k + dx] || grid[k + dy * NX])) continue
            const c = cost[k] + (dx && dy ? 1.414 : 1)
            if (c < cost[m] - 1e-4) {
              cost[m] = c
              from[m] = k
              const g = Math.max(f, Math.round((c + h(m) - base) * 4))
              ;(ring[g] ??= []).push(m)
            }
          }
      }
    }
    if (from[e] < 0) return []
    const raw = [e]
    while (raw[0] !== s) raw.unshift(from[raw[0]])
    const out: THREE.Vector3[] = []
    let at = 0
    while (at < raw.length - 1) {
      let k = raw.length - 1
      while (k > at + 1 && !free(raw[at], raw[k])) k--
      at = k
      out.push(new THREE.Vector3(X0 + (raw[k] % NX) * CELL, 0, Z0 + ((raw[k] / NX) | 0) * CELL))
    }
    out[out.length - 1].copy(b)
    return out
  }
  function ray(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null {
    let best = max,
      n = 0,
      s = 0,
      hit: Box | null = null,
      t0 = 0,
      t1 = 0,
      a = -1,
      g = 0
    const slab = (k: number, at: number, by: number, lo: number, hi: number) => {
      if (Math.abs(by) < 1e-9) return at >= lo && at <= hi
      const u = (lo - at) / by,
        v = (hi - at) / by,
        p = Math.min(u, v)
      if (p > t0) {
        t0 = p
        a = k
        g = by > 0 ? -1 : 1
      }
      t1 = Math.min(t1, Math.max(u, v))
      return t0 <= t1
    }
    for (const b of solid()) {
      t0 = 0
      t1 = best
      a = -1
      g = 0
      if (
        slab(0, o.x, d.x, b.x0, b.x1) &&
        slab(1, o.y, d.y, b.y0, b.y1) &&
        slab(2, o.z, d.z, b.z0, b.z1) &&
        a >= 0 &&
        t0 < best
      ) {
        best = t0
        n = a
        s = g
        hit = b
      }
    }
    if (!hit) return null
    const normal = new THREE.Vector3()
    normal.setComponent(n, s)
    return {
      point: new THREE.Vector3().copy(d).multiplyScalar(best).add(o),
      normal,
      distance: best,
      surface: 'concrete',
    }
  }
  function move(p: THREE.Vector3, delta: THREE.Vector3, r: number, h: number) {
    p.x += delta.x
    p.z += delta.z
    let hitWall = false
    for (let k = 0; k < 3; k++)
      for (const b of solid()) {
        if (b.y1 <= p.y + 0.3 || b.y0 >= p.y + h) continue
        const cx = Math.min(b.x1, Math.max(b.x0, p.x)),
          cz = Math.min(b.z1, Math.max(b.z0, p.z))
        let x = p.x - cx,
          z = p.z - cz
        const d = Math.sqrt(x * x + z * z)
        if (d >= r) continue
        hitWall = true
        if (d > 1e-6) {
          x /= d
          z /= d
          p.x = cx + x * r
          p.z = cz + z * r
        } else {
          const e = [
            [p.x - b.x0, -1, 0],
            [b.x1 - p.x, 1, 0],
            [p.z - b.z0, 0, -1],
            [b.z1 - p.z, 0, 1],
          ].sort((m, n) => m[0] - n[0])[0]
          p.x += e[1] * (e[0] + r)
          p.z += e[2] * (e[0] + r)
        }
      }
    p.y += delta.y
    let ground = false
    for (const b of solid())
      if (p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y < b.y1 && p.y > b.y1 - 0.5) {
        p.y = b.y1
        ground = true
      }
    return { ground: ground ? ('concrete' as const) : null, hitWall, hitHead: false }
  }
  const none = () => {}
  const world: World = {
    init: async () => {},
    reset: none,
    step: none,
    frame: none,
    start: { id: 's', zone: 'a', position: new THREE.Vector3(0, 0, 1), yaw: 0 },
    windows,
    doors,
    wallWeapons: [],
    perks: [],
    crates: [],
    zones: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ],
    zoneAt: p => (p.x > 5 ? 'b' : p.x < -4.5 && p.z > 0 ? 'c' : 'a'),
    ray,
    move,
    path,
    setDoor(id, o) {
      if (o) open.add(id)
      else open.delete(id)
      flood()
    },
    light: none,
    setTide: none,
  }
  return { world, boxes, door, solid }
}
