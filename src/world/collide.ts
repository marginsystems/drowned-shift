// What stops people and shots. Two static meshes, each with a bounding volume tree: one for shots, as drawn, and one for people, where
// furniture and railings also block above themselves, so that everything a person can stand on is a floor of layout.ts.
import * as THREE from 'three'
import { type ExtendedTriangle, MeshBVH } from 'three-mesh-bvh'
import type { Hit, Surface } from '../contract.ts'
import {
  BUILDING,
  DECK,
  DOORS,
  floorAt,
  FLOORS,
  outsideGround,
  SHORE,
  SLIP,
  SOLIDS,
  type Floor,
  type Solid,
  WALL,
  WATER,
  zoneOf,
} from './layout.ts'

const SURFACES: Surface[] = ['concrete', 'metal', 'wood', 'water', 'ice', 'flesh', 'glass', 'brick']
/** What a foot climbs without a jump. Lower things never stop anybody. */
export const STEP_UP = 0.36
const SNAP = 0.4

/** Triangles of one solid, wound so that they face out. */
export function triangles(s: Solid): number[] {
  const out: number[] = []
  if (s.corners) {
    const c = s.corners,
      quad = (a: number, b: number, d: number, e: number) => {
        for (const i of [a, b, d, a, d, e]) out.push(...c[i]!)
      }
    quad(0, 1, 2, 3)
    quad(4, 7, 6, 5)
    quad(0, 4, 5, 1)
    quad(1, 5, 6, 2)
    quad(2, 6, 7, 3)
    quad(3, 7, 4, 0)
  } else if (s.tube) {
    const { from, to, r } = s.tube,
      a = new THREE.Vector3(...from),
      axis = new THREE.Vector3(...to).sub(a),
      n = 20
    const g = new THREE.CylinderGeometry(r, r, axis.length(), n).toNonIndexed()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()))
    g.translate(a.x + axis.x / 2, a.y + axis.y / 2, a.z + axis.z / 2)
    out.push(...g.attributes.position!.array)
  }
  return out
}
function lifted(s: Solid): Solid {
  if (s.blocks !== 'tall' || !s.corners) return s
  // To the roof, so that nobody lands on it from the gantry either; only to head height where a deck runs above.
  const [x0, base, z0] = s.corners[0]!,
    [x1, , z1] = s.corners[6]!
  const deck = FLOORS.some(f => f.y === DECK && f.x0 < x1 && f.x1 > x0 && f.z0 < z1 && f.z1 > z0),
    top = base + (deck ? 2.6 : 5.5)
  return { ...s, corners: s.corners.map((c, i) => (i < 4 ? c : ([c[0], Math.max(c[1], top), c[2]] as const))) }
}
function mesh(solids: Solid[], extra?: { points: number[]; surface: Surface }) {
  const points: number[] = [],
    surface: number[] = []
  for (const s of solids) {
    const t = triangles(s)
    points.push(...t)
    for (let i = 0; i < t.length / 9; i++) surface.push(SURFACES.indexOf(s.surface))
  }
  if (extra) {
    for (const p of extra.points) points.push(p)
    for (let i = 0; i < extra.points.length / 9; i++) surface.push(SURFACES.indexOf(extra.surface))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3))
  return { bvh: new MeshBVH(g, { indirect: true }), surface: new Uint8Array(surface) }
}
/** The rock around the building, as a coarse grid with a hole where the building stands. */
export function outsideTriangles(reach = 34, cell = 1): number[] {
  const { x0, x1, z0, z1 } = BUILDING,
    out: number[] = []
  const line = (from: number, to: number, cuts: number[]) => {
    const s = new Set(cuts)
    for (let v = Math.ceil(from); v <= to; v += cell) s.add(v)
    return [...s].sort((a, b) => a - b)
  }
  const xs = line(x0 - reach, x1 + reach, [
      x0,
      x1,
      x0 - SHORE.flat,
      x1 + SHORE.flat,
      SLIP.x0,
      SLIP.x1,
      SLIP.x0 - 0.01,
      SLIP.x1 + 0.01,
    ]),
    zs = line(z0 - reach, z1 + reach, [z0, z1, z0 - SHORE.flat, z1 + SHORE.flat, SLIP.bottom])
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < zs.length; j++) {
      const a = xs[i]!,
        b = xs[i + 1]!,
        c = zs[j]!,
        d = zs[j + 1]!,
        mx = (a + b) / 2,
        mz = (c + d) / 2
      if (mx > x0 && mx < x1 && mz > z0 && mz < z1) continue
      const h = (x: number, z: number) => outsideGround(x, z)
      out.push(a, h(a, c), c, a, h(a, d), d, b, h(b, d), d, a, h(a, c), c, b, h(b, d), d, b, h(b, c), c)
    }
  return out
}

export interface Moved {
  ground: Surface | null
  hitWall: boolean
  hitHead: boolean
}
export function createCollider() {
  const shots = mesh(
    SOLIDS.filter(s => s.blocks !== 'only'),
    { points: outsideTriangles(), surface: 'concrete' },
  )
  const people = mesh(SOLIDS.filter(s => s.blocks !== 'none').map(lifted))
  const doors = new Map(
    DOORS.map(d => {
      const w = d.w / 2,
        t = WALL / 2 - 0.05,
        x = d.axis === 'x' ? w : t,
        z = d.axis === 'x' ? t : w
      const box = new THREE.Box3(
        new THREE.Vector3(d.at[0] - x, d.at[1], d.at[2] - z),
        new THREE.Vector3(d.at[0] + x, d.at[1] + d.h, d.at[2] + z),
      )
      return [d.id, { box, open: false }]
    }),
  )
  const doorList = [...doors.values()]
  let water: number = WATER.calm

  const _ray = new THREE.Ray(),
    _p = new THREE.Vector3(),
    _q = new THREE.Vector3(),
    _n = new THREE.Vector3()
  function ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null {
    _ray.origin.copy(origin)
    _ray.direction.copy(dir).normalize()
    let best = max,
      surface: Surface | null = null
    const hit = shots.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, max)
    if (hit) {
      best = hit.distance
      surface = SURFACES[shots.surface[hit.faceIndex!]!]!
      _n.copy(hit.face!.normal)
      if (_n.dot(_ray.direction) > 0) _n.negate()
    }
    for (const d of doorList) {
      if (d.open || !_ray.intersectBox(d.box, _p)) continue
      const at = _p.distanceTo(_ray.origin)
      if (at >= best) continue
      best = at
      surface = 'metal'
      // The side it came in by.
      _q.copy(_p)
      let least = Infinity
      for (const [axis, sign] of SIDES) {
        const gap = Math.abs(_p.getComponent(axis) - (sign > 0 ? d.box.max : d.box.min).getComponent(axis))
        if (gap < least) {
          least = gap
          _n.set(0, 0, 0).setComponent(axis, sign)
        }
      }
    }
    // The sea is flat and moves up and down, so it is not in the mesh.
    if (_ray.direction.y < -1e-4 && _ray.origin.y > water) {
      const at = (water - _ray.origin.y) / _ray.direction.y
      if (at < best) {
        const x = _ray.origin.x + _ray.direction.x * at,
          z = _ray.origin.z + _ray.direction.z * at
        if (isSea(x, z)) {
          best = at
          surface = 'water'
          _n.set(0, 1, 0)
        }
      }
    }
    return surface && { point: _ray.at(best, new THREE.Vector3()), normal: _n.clone(), distance: best, surface }
  }

  const seg = new THREE.Line3(),
    box = new THREE.Box3(),
    onTri = new THREE.Vector3(),
    onSeg = new THREE.Vector3(),
    start = new THREE.Vector3(),
    before = new THREE.Vector3()
  let r = 0,
    deepest = 0,
    wall = false,
    head = false,
    push = true,
    under: Floor | null = null
  /** One for all calls: read it before the next move. */
  const result: Moved = { ground: null, hitWall: false, hitHead: false }
  const cast = {
    intersectsBounds: (b: THREE.Box3) => b.intersectsBox(box),
    intersectsTriangle: (t: ExtendedTriangle) => {
      const d = t.closestPointToSegment(seg, onTri, onSeg)
      if (d >= r) return false
      if (!push) {
        deepest = Math.max(deepest, r - d)
        return false
      }
      _p.subVectors(onSeg, onTri)
      if (d < 1e-5) t.getNormal(_p)
      shove(_p, r - d)
      return false
    },
  }
  /** Moves the capsule out along `way`: sideways for walls, straight down for a ceiling. */
  function shove(way: THREE.Vector3, depth: number) {
    const len = way.length() || 1,
      ny = way.y / len
    if (ny < -0.75) {
      head = true
      way.set(0, -depth / -ny, 0)
    } else {
      const flat = Math.hypot(way.x, way.z)
      if (flat < 1e-6) return
      wall = true
      const k = Math.min((depth * len) / flat, r) / flat
      way.set(way.x * k, 0, way.z * k)
    }
    seg.start.add(way)
    seg.end.add(way)
    box.min.add(way)
    box.max.add(way)
  }
  function shoveDoors() {
    for (const d of doorList) {
      if (d.open || !box.intersectsBox(d.box)) continue
      const x = Math.min(Math.max(seg.start.x, d.box.min.x), d.box.max.x),
        z = Math.min(Math.max(seg.start.z, d.box.min.z), d.box.max.z)
      _p.set(seg.start.x - x, 0, seg.start.z - z)
      const dist = _p.length()
      if (dist < 1e-6) {
        // the middle is inside the door: out by the nearer face
        const thin = d.box.max.x - d.box.min.x < d.box.max.z - d.box.min.z
        if (thin) _p.set(seg.start.x < (d.box.min.x + d.box.max.x) / 2 ? -1 : 1, 0, 0)
        else _p.set(0, 0, seg.start.z < (d.box.min.z + d.box.max.z) / 2 ? -1 : 1)
        const half = (thin ? d.box.max.x - d.box.min.x : d.box.max.z - d.box.min.z) / 2,
          off = Math.abs(
            thin ? seg.start.x - (d.box.min.x + d.box.max.x) / 2 : seg.start.z - (d.box.min.z + d.box.max.z) / 2,
          )
        if (push) shove(_p, Math.min(r, half - off + r))
        else deepest = r
        continue
      }
      if (dist >= r) continue
      if (push) shove(_p, r - dist)
      else deepest = Math.max(deepest, r - dist)
    }
  }
  function place(x: number, y: number, z: number, height: number) {
    const hi = Math.max(y + height - r, y + r),
      lo = Math.min(y + STEP_UP + r, hi)
    seg.start.set(x, lo, z)
    seg.end.set(x, hi, z)
    box.min.set(x - r, lo - r, z - r)
    box.max.set(x + r, hi + r, z + r)
  }
  /** How far a standing capsule would be inside something, 0 when there is room. */
  function overlap(x: number, y: number, z: number, radius: number, height: number): number {
    r = radius
    place(x, y, z, height)
    push = false
    deepest = 0
    people.bvh.shapecast(cast)
    shoveDoors()
    push = true
    return deepest
  }
  function ground(x: number, z: number, top: number): number {
    if (zoneOf(x, z) === null) return outsideGround(x, z)
    const f = floorAt(x, z, top)
    if (f) {
      under = f.floor
      return f.y
    }
    return -Infinity
  }
  function move(p: THREE.Vector3, delta: THREE.Vector3, radius: number, height: number): Moved {
    start.copy(p)
    wall = head = false
    under = null
    const inside = zoneOf(p.x, p.z) !== null,
      far = Math.hypot(delta.x, delta.y, delta.z)
    const n = Math.min(64, Math.max(1, Math.ceil(far / Math.max(0.05, radius * 0.45)))),
      dx = delta.x / n,
      dy = delta.y / n,
      dz = delta.z / n
    let stands = p.y - ground(p.x, p.z, p.y + 0.02) < 0.03 && delta.y <= 0,
      landed = false
    r = radius
    for (let i = 0; i < n; i++) {
      before.copy(p)
      p.x += dx
      p.y += dy
      p.z += dz
      if (dx !== 0 || dz !== 0 || dy > 0) {
        let touched = false
        for (let pass = 0; pass < 4; pass++) {
          const wasWall: boolean = wall,
            wasHead: boolean = head
          wall = head = false
          place(p.x, p.y, p.z, height)
          people.bvh.shapecast(cast)
          shoveDoors()
          const moved = wall || head
          const up = head
          wall ||= wasWall
          head ||= wasHead
          p.x = seg.start.x
          p.z = seg.start.z
          if (up) p.y = Math.min(p.y, seg.end.y - Math.max(height - r, r))
          if (!moved) break
          touched = true
        }
        // In a corner too tight for the body: stay where there was room.
        if (
          touched &&
          overlap(p.x, p.y, p.z, radius, height) > 0.02 &&
          overlap(before.x, before.y, before.z, radius, height) <= 0.02
        ) {
          p.x = before.x
          p.z = before.z
          wall = true
        }
      }
      // The chain across the slip lets them in, but nobody out.
      if (before.z >= SLIP.boom && p.z < SLIP.boom && p.x > SLIP.x0 && p.x < SLIP.x1) {
        p.z = SLIP.boom
        wall = true
      }
      if (inside && (zoneOf(p.x, p.z) === null || ground(p.x, p.z, p.y + STEP_UP) === -Infinity)) {
        p.x = before.x
        p.z = before.z
        wall = true
      }
      const g = ground(p.x, p.z, Math.max(before.y, p.y) + STEP_UP)
      if (p.y <= g || (stands && p.y - g < SNAP)) {
        p.y = g
        landed = true
        stands = delta.y <= 0
      } else {
        landed = false
        stands = false
      }
    }
    if (!Number.isFinite(p.x + p.y + p.z)) p.copy(start)
    result.hitWall = wall
    result.hitHead = head
    result.ground = !landed
      ? null
      : p.y < water - 0.03
        ? 'water'
        : zoneOf(p.x, p.z) === null
          ? 'concrete'
          : ((under as Floor | null)?.surface ?? 'concrete')
    return result
  }
  return {
    ray,
    move,
    overlap,
    setDoor(id: string, open: boolean) {
      const d = doors.get(id)
      if (d) d.open = open
    },
    isOpen: (id: string) => doors.get(id)?.open ?? true,
    setWater(level: number) {
      water = level
    },
    get water() {
      return water
    },
  }
}
const SIDES: [number, number][] = [
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 1],
  [2, -1],
  [2, 1],
]
/** Is there sea, not floor, at this place. */
export const isSea = (x: number, z: number) => zoneOf(x, z) === null || (x > SLIP.x0 && x < SLIP.x1 && z < SLIP.top)
export type Collider = ReturnType<typeof createCollider>
