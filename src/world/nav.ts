// Ways through the cannery. A grid of floor points on every level, linked where a body can walk, cut where a door is shut. The way to one
// target is a distance field over the whole map, kept while the target stays near, so 24 drowned after one player cost one search, not 24.
import * as THREE from 'three'
import type { Collider } from './collide.ts'
import { DOORS, FLOORS, START, floorAt, heightOn } from './layout.ts'

const CELL = 0.3,
  X0 = -22.05,
  Z0 = -24.15,
  NX = 150,
  NZ = 140,
  LEVELS = 2
const BODY = 0.42,
  TALL = 1.75 // room a way has around its middle
const SLIM = 0.3 // and what a person needs at the least
const NEAR = 1.3 // a wall this close costs extra, so that a way does not scrape along corners

export function createNav(col: Collider) {
  // ---- points
  const cells = new Int32Array(NX * NZ * LEVELS).fill(-1)
  const px: number[] = [],
    py: number[] = [],
    pz: number[] = [],
    door: number[] = [],
    cost: number[] = [],
    pi: number[] = [],
    pj: number[] = []
  const shut = DOORS.filter(d => !col.isOpen(d.id))
  for (const d of shut) col.setDoor(d.id, true)
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const x = X0 + i * CELL,
        z = Z0 + j * CELL
      let level = 0
      const seen: number[] = []
      for (const f of FLOORS) {
        if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue
        const y = heightOn(f, x, z)
        if (seen.some(s => Math.abs(s - y) < 0.05) || level >= LEVELS) continue
        // Not the ground under a flight of stairs.
        if (
          FLOORS.some(
            g =>
              g !== f &&
              g.up &&
              x >= g.x0 &&
              x <= g.x1 &&
              z >= g.z0 &&
              z <= g.z1 &&
              heightOn(g, x, z) > y + 0.05 &&
              heightOn(g, x, z) < y + 3.19,
          )
        )
          continue
        const d = DOORS.findIndex(
          d =>
            Math.abs(d.at[1] - y) < 0.5 &&
            Math.abs(x - d.at[0]) <= (d.axis === 'x' ? d.w / 2 : 0.45) &&
            Math.abs(z - d.at[2]) <= (d.axis === 'z' ? d.w / 2 : 0.45),
        )
        const room = col.overlap(x, y, z, BODY, TALL) <= 0,
          tight = room && col.overlap(x, y, z, 0.75, TALL) > 0
        if (!room) continue
        seen.push(y)
        cells[(j * NX + i) * LEVELS + level++] = px.length
        px.push(x)
        py.push(y)
        pz.push(z)
        door.push(d)
        cost.push(tight ? NEAR : 1)
        pi.push(i)
        pj.push(j)
      }
    }
  for (const d of shut) col.setDoor(d.id, false)
  const count = px.length
  // ---- links: eight ways, no cutting of corners
  const link = new Int32Array(count * 8).fill(-1)
  const at = (i: number, j: number, y: number, reach: number): number => {
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1
    for (let l = 0; l < LEVELS; l++) {
      const n = cells[(j * NX + i) * LEVELS + l]!
      if (n >= 0 && Math.abs(py[n]! - y) < reach) return n
    }
    return -1
  }
  const DI = [1, -1, 0, 0, 1, 1, -1, -1],
    DJ = [0, 0, 1, -1, 1, -1, 1, -1],
    LEN = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2]
  for (let n = 0; n < count; n++)
    for (let k = 0; k < 8; k++) {
      const m = at(pi[n]! + DI[k]!, pj[n]! + DJ[k]!, py[n]!, 0.45)
      if (
        m < 0 ||
        (k > 3 && (at(pi[n]! + DI[k]!, pj[n]!, py[n]!, 0.45) < 0 || at(pi[n]!, pj[n]! + DJ[k]!, py[n]!, 0.45) < 0))
      )
        continue
      link[n * 8 + k] = m
    }
  // Points nobody can get to (the hollow inside of a big crate) are no points.
  const known = new Uint8Array(count),
    todo = [at(Math.round((START.at[0] - X0) / CELL), Math.round((START.at[2] - Z0) / CELL), START.at[1], 0.45)]
  known[todo[0]!] = 1
  while (todo.length) {
    const n = todo.pop()!
    for (let k = 0; k < 8; k++) {
      const m = link[n * 8 + k]!
      if (m >= 0 && !known[m]) {
        known[m] = 1
        todo.push(m)
      }
    }
  }
  for (let c = 0; c < cells.length; c++) if (cells[c]! >= 0 && !known[cells[c]!]) cells[c] = -1
  // ---- the nearest point a body can stand on
  /** Points round a place, the nearest first. Kept, not made anew. */
  const around: number[] = [],
    away = new Float64Array(count)
  function gather(x: number, y: number, z: number, reach: number) {
    const ci = Math.round((x - X0) / CELL),
      cj = Math.round((z - Z0) / CELL),
      span = Math.ceil(reach / CELL)
    around.length = 0
    for (let j = cj - span; j <= cj + span; j++)
      for (let i = ci - span; i <= ci + span; i++) {
        const n = at(i, j, y, 0.9)
        if (n < 0) continue
        const dx = px[n]! - x,
          dz = pz[n]! - z,
          dy = py[n]! - y,
          d = dx * dx + dz * dz + dy * dy * 0.25
        if (d < reach * reach) {
          away[n] = d
          around.push(n)
        }
      }
  }
  /** Can a slim body walk from here to that point in a line? It asks the walls and the shut doors and not the grid: a gap has no points. */
  function slips(x: number, y: number, z: number, n: number): boolean {
    const dx = px[n]! - x,
      dz = pz[n]! - z,
      dy = py[n]! - y,
      steps = Math.ceil(Math.hypot(dx, dz) / 0.2)
    for (let i = steps - 1; i > 0; i--) {
      const k = i / steps
      if (col.overlap(x + dx * k, y + dy * k, z + dz * k, SLIM, TALL) > 0.05) return false
    }
    return true
  }
  /** A person is slimmer than a way is wide, and gets into gaps that have no point, like the one behind the cradle of a crane. From there
      the nearest point may be behind a wall, or too far off. Then the nearest that one can walk to in a line is the one that counts. */
  function search(x: number, y: number, z: number): number {
    gather(x, y, z, 1.2)
    let first = -1
    for (const n of around) if (first < 0 || away[n]! < away[first]!) first = n
    if (first >= 0 && slips(x, y, z, first)) return first
    gather(x, y, z, 2.7)
    around.sort((a, b) => away[a]! - away[b]! || a - b)
    for (let i = 0, end = Math.min(around.length, 40); i < end; i++) if (slips(x, y, z, around[i]!)) return around[i]!
    return first
  }
  // Everyone asks for the way to the same player: the last place that was looked for is kept, until a door moves.
  const last = { x: NaN, y: 0, z: 0, n: -1 }
  function nearest(x: number, y: number, z: number): number {
    if (last.x !== x || last.y !== y || last.z !== z) {
      last.n = search(x, y, z)
      last.x = x
      last.y = y
      last.z = z
    }
    return last.n
  }
  // ---- fields
  interface Field {
    root: number
    dist: Float32Array
    used: number
  }
  const fields: Field[] = []
  let uses = 0
  const barred = (n: number) => door[n]! >= 0 && !col.isOpen(DOORS[door[n]!]!.id)
  const ring: number[][] = Array.from({ length: 64 }, () => []) // buckets of a quarter cell
  function build(f: Field, root: number) {
    const { dist } = f
    dist.fill(Infinity)
    f.root = root
    for (const b of ring) b.length = 0
    dist[root] = 0
    ring[0]!.push(root)
    let left = 1
    for (let slot = 0; left > 0; slot++) {
      const b = ring[slot & 63]!
      while (b.length) {
        const n = b.pop()!
        left--
        const d = dist[n]!
        if (Math.floor(d * 4) !== slot) continue // a shorter way was found since
        if (n !== root && barred(n)) continue // the step in front of a shut door: a way may start here, none leads on
        for (let k = 0; k < 8; k++) {
          const m = link[n * 8 + k]!
          if (m < 0) continue
          const e = d + (LEN[k]! * (cost[m]! + cost[n]!)) / 2
          if (e < dist[m]! - 1e-4) {
            dist[m] = e
            ring[Math.floor(e * 4) & 63]!.push(m)
            left++
          }
        }
      }
    }
  }
  function fieldTo(root: number): Field {
    let old: Field | null = null
    for (const f of fields) {
      if (
        f.root === root ||
        (f.root >= 0 &&
          Math.hypot(px[f.root]! - px[root]!, pz[f.root]! - pz[root]!) < 0.95 &&
          Math.abs(py[f.root]! - py[root]!) < 0.5 &&
          clear(f.root, root))
      ) {
        f.used = ++uses
        return f
      }
      if (!old || f.used < old.used) old = f
    }
    if (fields.length < 6) fields.push((old = { root: -1, dist: new Float32Array(count), used: 0 }))
    build(old!, root)
    old!.used = ++uses
    return old!
  }
  const _a = new THREE.Vector3(),
    _b = new THREE.Vector3()
  const clear = (n: number, m: number) => straight(_a.set(px[n]!, py[n]!, pz[n]!), _b.set(px[m]!, py[m]!, pz[m]!))
  /** Can a body walk this line: every step of it is on a point of the grid, without a jump in height or a shut door. */
  function straight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz),
      n = Math.ceil(len / 0.12)
    let y = a.y
    for (let i = 0; i <= n; i++) {
      const k = n ? i / n : 0,
        m = at(Math.round((a.x + dx * k - X0) / CELL), Math.round((a.z + dz * k - Z0) / CELL), y, 0.45)
      if (m < 0) return false
      if (barred(m)) return false
      y = py[m]!
    }
    return Math.abs(y - b.y) < 0.5
  }
  const floorPoint = (p: THREE.Vector3) => {
    const f = floorAt(p.x, p.z, p.y + 0.5)
    return new THREE.Vector3(p.x, f ? f.y : p.y, p.z)
  }
  const trail: number[] = []

  function path(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
    const from = floorPoint(a),
      to = floorPoint(b)
    const s = search(from.x, from.y, from.z),
      e = nearest(to.x, to.y, to.z)
    if (s < 0 || e < 0) return []
    if (straight(from, to)) return [from, to]
    const f = fieldTo(e)
    if (f.dist[s] === Infinity) return []
    // Down the field from a to the target, then pull it straight.
    trail.length = 0
    trail.push(s)
    for (let n = s; n !== f.root;) {
      let next = -1,
        least = f.dist[n]!
      for (let k = 0; k < 8; k++) {
        const m = link[n * 8 + k]!
        if (m >= 0 && f.dist[m]! < least && (m === f.root || !barred(m))) {
          least = f.dist[m]!
          next = m
        }
      }
      if (next < 0) break
      trail.push((n = next))
    }
    const out = [from]
    let here = from,
      i = 0
    if (!straight(from, _b.set(px[s]!, py[s]!, pz[s]!))) out.push((here = new THREE.Vector3(px[s]!, py[s]!, pz[s]!)))
    while (i < trail.length - 1) {
      if (straight(here, to)) break
      // As far along the trail as can be walked in a line: long strides first, then small ones.
      let j = i + 1
      for (let stride = 32; stride >= 1; stride >>= 1)
        while (j + stride < trail.length && sees(here, trail[j + stride]!)) j += stride
      i = j
      const n = trail[i]!
      out.push((here = new THREE.Vector3(px[n]!, py[n]!, pz[n]!)))
    }
    if (here.distanceToSquared(to) > 1e-6) out.push(to)
    return out
  }
  const sees = (a: THREE.Vector3, n: number) => straight(a, _b.set(px[n]!, py[n]!, pz[n]!))
  return {
    path,
    count,
    /** After a door opened or shut. */
    changed() {
      last.x = NaN
      for (const f of fields) f.root = -1
    },
    /** Every point, for tests and the debug view. */
    points: () => px.map((x, i) => new THREE.Vector3(x, py[i]!, pz[i]!)).filter((_, i) => known[i]),
  }
}
export type Nav = ReturnType<typeof createNav>
