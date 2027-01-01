// Which rooms can be in a picture. One looks from room to room through a doorway and out of the building through a window, so what lies
// behind an opening is drawn only if that opening is in view, and then no more of it than the opening shows. The same holds for an eye
// outside, in a shot from the sea: it looks in through the windows on its side of the building. Only such an eye sees what is `above`: the
// roofs, the gables and the stacks, which no look from inside can meet.
import * as THREE from 'three'
import { BUILDING, DOORS, HIGH, SEABED, SLIP, WALL, WINDOW, WINDOWS, ZONES, zoneOf } from './layout.ts'

/** A part of the picture: left, bottom, right, top, from -1 to 1. */
export type Part = [number, number, number, number]
/** x0, y0, z0, x1, y1, z1. */
export type Box = readonly [number, number, number, number, number, number]
interface Opening {
  door: string
  from: string
  to: string
  box: Box
  /** For a look in from outside: the axis across the wall, where its outer face stands on it, and which way is out. */
  face?: readonly [axis: 0 | 2, wall: number, out: number]
}

/** Frames stand a little before the wall, and an eye that sways must not come before its room. */
const LOOSE = 0.25
const loose = (b: Box): Box => [b[0] - LOOSE, b[1] - LOOSE, b[2] - LOOSE, b[3] + LOOSE, b[4] + LOOSE, b[5] + LOOSE]

export const OPENINGS: Opening[] = []
for (const d of DOORS) {
  const [x, y, z] = d.at,
    a = d.w / 2,
    t = WALL / 2,
    box = loose(d.axis === 'x' ? [x - a, y, z - t, x + a, y + d.h, z + t] : [x - t, y, z - a, x + t, y + d.h, z + a])
  OPENINGS.push(
    { door: d.id, from: d.joins[0], to: d.joins[1], box },
    { door: d.id, from: d.joins[1], to: d.joins[0], box },
  )
}
const out = (room: string, b: Box, axis: 0 | 2) => {
  const low = axis ? BUILDING.z0 : BUILDING.x0,
    high = axis ? BUILDING.z1 : BUILDING.x1,
    north = b[axis] - low < high - b[axis + 3]!,
    box = loose(b)
  OPENINGS.push(
    { door: '', from: room, to: 'outside', box },
    { door: '', from: 'outside', to: room, box, face: [axis, north ? low : high, north ? -1 : 1] },
  )
}
for (const w of WINDOWS)
  if (!w.open) {
    const [x, , z] = w.at,
      dx = Math.sin(w.yaw),
      dz = Math.cos(w.yaw),
      a = w.width / 2,
      along = Math.abs(dz) > 0.5 // the wall is behind whoever looks out of it into the room
    const far = along ? z + Math.sign(dz) * WALL : x + Math.sign(dx) * WALL
    out(
      w.zone,
      along
        ? [x - a, w.sill, Math.min(z, far), x + a, WINDOW.top, Math.max(z, far)]
        : [Math.min(x, far), w.sill, z - a, Math.max(x, far), WINDOW.top, z + a],
      along ? 2 : 0,
    )
  }
for (const h of HIGH) {
  const inward = Math.sign((h.axis === 'x' ? BUILDING.z0 + BUILDING.z1 : BUILDING.x0 + BUILDING.x1) / 2 - h.wall),
    a = h.w / 2,
    t = WALL / 2,
    room = h.axis === 'x' ? zoneOf(h.at, h.wall + inward) : zoneOf(h.wall + inward, h.at)
  out(
    room!,
    h.axis === 'x'
      ? [h.at - a, h.y0, h.wall - t, h.at + a, h.y1, h.wall + t]
      : [h.wall - t, h.y0, h.at - a, h.wall + t, h.y1, h.at + a],
    h.axis === 'x' ? 2 : 0,
  )
}
out('slipway', [SLIP.x0, SEABED, BUILDING.z0, SLIP.x1, SLIP.mouth, BUILDING.z0 + WALL], 2)

/** The same openings, and the image of each in the floor. A look into a puddle comes through an image on its way down to the floor, or
 *  through the opening itself on its way up from there. */
const DEEP = OPENINGS.flatMap(o => [
  o,
  { ...o, box: [o.box[0], -o.box[4], o.box[2], o.box[3], -o.box[1], o.box[5]] as Box },
])

/** How far a point is from a box, and 0 inside it. */
export const distance = (b: Box, p: { x: number; y: number; z: number }): number =>
  Math.hypot(
    Math.max(b[0] - p.x, 0, p.x - b[3]),
    Math.max(b[1] - p.y, 0, p.y - b[4]),
    Math.max(b[2] - p.z, 0, p.z - b[5]),
  )

const at = new Float64Array(24),
  NEAR = 0.02
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]
/** The part of `within` that a box covers in the picture of a camera, or false if it covers nothing of it. `m` leads from the world into the picture. */
export function covers(m: ArrayLike<number>, b: Box, within: Part, part: Part): boolean {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  const see = (x: number, y: number) => {
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  for (let i = 0; i < 8; i++) {
    const x = b[i & 1 ? 3 : 0],
      y = b[i & 2 ? 4 : 1],
      z = b[i & 4 ? 5 : 2],
      w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!
    at[i * 3] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!
    at[i * 3 + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!
    at[i * 3 + 2] = w
    if (w >= NEAR) see(at[i * 3]! / w, at[i * 3 + 1]! / w)
  }
  // Where an edge goes past the eye, what counts is the place at which it leaves the picture.
  for (let e = 0; e < 24; e += 2) {
    const i = EDGES[e]! * 3,
      j = EDGES[e + 1]! * 3,
      a = at[i + 2]!,
      c = at[j + 2]!
    if (a < NEAR !== c < NEAR) {
      const k = (NEAR - a) / (c - a)
      see((at[i]! + (at[j]! - at[i]!) * k) / NEAR, (at[i + 1]! + (at[j + 1]! - at[i + 1]!) * k) / NEAR)
    }
  }
  part[0] = Math.max(within[0], x0)
  part[1] = Math.max(within[1], y0)
  part[2] = Math.min(within[2], x1)
  part[3] = Math.min(within[3], y1)
  return part[0] < part[2] && part[1] < part[3]
}

const ALL: Part = [-1, -1, 1, 1]
/** What of the picture each room can be in. A room that is not in here is not in the picture. */
export interface Sight {
  parts: Map<string, Part>
  /** How far away the nearest opening is through which one sees each of them, and 0 for the room one is in. */
  near: Map<string, number>
  /** `puddle`: the camera is the one of the mirror in the floor. `most`: how many metres it sees, all round. */
  look(camera: THREE.Camera, through: (door: string, from: string) => boolean, puddle?: boolean, most?: number): void
  /** The piece of the list, first and past the last corner, that holds every slice in this part of the picture. */
  range(slices: Slice[], part: Part, into: [number, number]): void
}
export function createSight(): Sight {
  const parts = new Map<string, Part>(),
    kept = new Map<string, Part>([...ZONES.map(z => z.id as string), 'outside', 'above'].map(k => [k, [0, 0, 0, 0]])),
    steps: Part[] = ['', ...ZONES].map(() => [0, 0, 0, 0]),
    m = new THREE.Matrix4(),
    way: string[] = []
  const spare: Part = [0, 0, 0, 0],
    eye = [0, 0, 0],
    here = new THREE.Vector3()
  let far = Infinity
  let openings = OPENINGS
  const near = new Map<string, number>()
  const add = (room: string, p: Part, away = 0) => {
    near.set(room, parts.has(room) ? Math.min(near.get(room)!, away) : away)
    const old = parts.get(room),
      k = kept.get(room)!
    if (old) {
      k[0] = Math.min(k[0], p[0])
      k[1] = Math.min(k[1], p[1])
      k[2] = Math.max(k[2], p[2])
      k[3] = Math.max(k[3], p[3])
    } else {
      k[0] = p[0]
      k[1] = p[1]
      k[2] = p[2]
      k[3] = p[3]
      parts.set(room, k)
    }
  }
  function go(room: string, within: Part, through: (door: string, from: string) => boolean): void {
    const depth = way.push(room) - 1,
      part = steps[depth]!
    for (const o of openings)
      if (
        o.from === room &&
        !way.includes(o.to) &&
        (!o.face || (eye[o.face[0]]! - o.face[1]) * o.face[2] > 0) &&
        (!o.door || through(o.door, room)) &&
        covers(m.elements, o.box, within, part)
      ) {
        add(o.to, part, distance(o.box, here))
        if (o.to !== 'outside') go(o.to, part, through)
      }
    way.pop()
  }
  return {
    parts,
    near,
    look(camera, through, puddle, most = Infinity) {
      openings = puddle ? DEEP : OPENINGS
      far = most
      here.setFromMatrixPosition(camera.matrixWorld)
      const e = camera.matrixWorld.elements,
        x = (eye[0] = e[12]!),
        z = (eye[2] = e[14]!),
        inside = z > BUILDING.z0 ? zoneOf(x, z) : null // the ramp goes on out in the sea
      const room =
        inside ??
        (x < BUILDING.x0 - LOOSE || x > BUILDING.x1 + LOOSE || z < BUILDING.z0 - LOOSE || z > BUILDING.z1 + LOOSE
          ? 'outside'
          : null)
      parts.clear()
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      if (room) {
        add(room, ALL)
        if (room === 'outside') add('above', ALL)
        go(room, ALL, through)
      } else for (const k of kept.keys()) add(k, ALL) // inside a wall
    },
    range(slices, part, into) {
      into[0] = Infinity
      into[1] = 0
      for (const s of slices)
        if ((far === Infinity || distance(s.box, here) <= far) && covers(m.elements, s.box, part, spare)) {
          if (s.start < into[0]) into[0] = s.start
          if (s.start + s.count > into[1]) into[1] = s.start + s.count
        }
      if (into[0] > into[1]) into[0] = 0
    },
  }
}

/** A slice of a mesh: where its corners stand in the list, how many they are, and the room they take. */
export interface Slice {
  start: number
  count: number
  box: Box
}
/** How thick a slice is, in metres. */
const THICK = 1.2
/** Puts the triangles of a mesh in order along x (0) or z (2), in `index` itself, so that what is in view is one piece of the list and one draw call. */
export function slice(position: ArrayLike<number>, index: Uint16Array | Uint32Array, axis: 0 | 2): Slice[] {
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < index.length; i++) {
    const v = position[index[i]! * 3 + axis]!
    if (v < low) low = v
    if (v > high) high = v
  }
  const wide = Math.max(1e-3, high - low),
    n = Math.max(1, Math.ceil(wide / THICK)),
    old = index.slice(),
    key = new Uint16Array(index.length / 3),
    many = new Uint32Array(n)
  for (let t = 0; t < key.length; t++) {
    const middle =
      (position[old[t * 3]! * 3 + axis]! +
        position[old[t * 3 + 1]! * 3 + axis]! +
        position[old[t * 3 + 2]! * 3 + axis]!) /
      3
    many[(key[t] = Math.min(n - 1, Math.max(0, Math.floor(((middle - low) / wide) * n))))]!++
  }
  const boxes = Array.from({ length: n }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]),
    next = new Uint32Array(n),
    slices: Slice[] = []
  for (let i = 1; i < n; i++) next[i] = next[i - 1]! + many[i - 1]! * 3
  for (let i = 0; i < n; i++)
    if (many[i]) slices.push({ start: next[i]!, count: many[i]! * 3, box: boxes[i] as unknown as Box })
  for (let t = 0; t < key.length; t++) {
    const k = key[t]!,
      b = boxes[k]!
    for (let c = 0; c < 3; c++) {
      const v = old[t * 3 + c]!
      index[next[k]!++] = v
      for (let a = 0; a < 3; a++) {
        const q = position[v * 3 + a]!
        if (q < b[a]!) b[a] = q
        if (q > b[a + 3]!) b[a + 3] = q
      }
    }
  }
  return slices
}
