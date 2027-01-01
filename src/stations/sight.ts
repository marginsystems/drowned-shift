// Which places can be in the picture. From room to room one looks through a doorway, so what stands in the next room is drawn only
// while its door is open and in view, and then only what the doorway shows. Without this the crane is drawn behind every wall.
import * as THREE from 'three'
import type { Ctx, DoorSpot, ZoneId } from '../contract.ts'
import type { Batch, Group } from './batch.ts'

/** Left, bottom, right, top of the picture, each from -1 to 1. */
type Part = [number, number, number, number]
/** What is shown and hidden together. zones: the rooms that it can be seen from, or null when it moves about. always: it is wherever the player is. */
export interface Place {
  name: string
  zones: readonly ZoneId[] | null
  groups: Group[]
  loose: THREE.Object3D[]
  ball: THREE.Sphere | null
  always: boolean
  shows: boolean
}

/** Metres. What stands this near to the picture is kept, because its shadow may lie in there. In a hundred places of the real map no shadow was missing without it either, and it costs 2 % of the triangles. */
const SHADOW = 2
/** Frames stand a little before the wall, and an eye that sways must not come before its room. */
const LOOSE = 0.3,
  NEAR = 0.02,
  ALL: Part = [-1, -1, 1, 1]
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7],
  at = new Float64Array(24)
const m = new THREE.Matrix4(),
  low = new THREE.Vector3(),
  high = new THREE.Vector3(),
  eye = new THREE.Vector3(),
  all = new THREE.Sphere()
let x0 = 0,
  y0 = 0,
  x1 = 0,
  y1 = 0
const see = (x: number, y: number) => {
  if (x < x0) x0 = x
  if (x > x1) x1 = x
  if (y < y0) y0 = y
  if (y > y1) y1 = y
}
/** The part of `within` that the box from low to high covers in the picture, or false when it covers none of it. */
function covers(within: Part, part: Part): boolean {
  const e = m.elements
  x0 = y0 = Infinity
  x1 = y1 = -Infinity
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? high.x : low.x,
      y = i & 2 ? high.y : low.y,
      z = i & 4 ? high.z : low.z,
      w = e[3] * x + e[7] * y + e[11] * z + e[15]
    at[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]
    at[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
    at[i * 3 + 2] = w
    if (w >= NEAR) see(at[i * 3] / w, at[i * 3 + 1] / w)
  }
  // Where an edge goes past the eye, what counts is the place at which it leaves the picture.
  for (let n = 0; n < 24; n += 2) {
    const i = EDGES[n] * 3,
      j = EDGES[n + 1] * 3,
      a = at[i + 2],
      c = at[j + 2]
    if (a < NEAR !== c < NEAR) {
      const k = (NEAR - a) / (c - a)
      see((at[i] + (at[j] - at[i]) * k) / NEAR, (at[i + 1] + (at[j + 1] - at[i + 1]) * k) / NEAR)
    }
  }
  part[0] = Math.max(within[0], x0)
  part[1] = Math.max(within[1], y0)
  part[2] = Math.min(within[2], x1)
  part[3] = Math.min(within[3], y1)
  return part[0] < part[2] && part[1] < part[3]
}

export interface Sight {
  readonly places: readonly Place[]
  /** Leaves out of the next picture what this camera cannot see, and draws simpler what is far from it. Its matrices must be up to date. */
  look(camera: THREE.Camera): void
}
/** One can look through a net at any time, and through any other door from the moment it is paid for. */
export function createSight(ctx: Ctx, places: Place[], solid: Batch): Sight {
  const rooms = new Map<ZoneId, { part: Part; seen: boolean }>(),
    way: ZoneId[] = [],
    steps: Part[] = [],
    spare: Part = [0, 0, 0, 0]
  const room = (z: ZoneId) => {
    let r = rooms.get(z)
    if (!r) rooms.set(z, (r = { part: [0, 0, 0, 0], seen: false }))
    return r
  }
  for (const d of ctx.world.doors) for (const z of d.joins) room(z)
  for (const p of places) for (const z of p.zones ?? []) room(z)
  for (let i = 0; i <= rooms.size; i++) steps.push([0, 0, 0, 0])
  const open = (d: DoorSpot) => ctx.rules.openDoors.has(d.id) || /net/.test(d.id)
  const add = (z: ZoneId, p: Part) => {
    const r = room(z),
      q = r.part
    if (r.seen) {
      q[0] = Math.min(q[0], p[0])
      q[1] = Math.min(q[1], p[1])
      q[2] = Math.max(q[2], p[2])
      q[3] = Math.max(q[3], p[3])
    } else {
      q[0] = p[0]
      q[1] = p[1]
      q[2] = p[2]
      q[3] = p[3]
      r.seen = true
    }
  }
  function go(from: ZoneId, within: Part) {
    const part = steps[way.push(from) - 1]
    add(from, within)
    for (const d of ctx.world.doors) {
      const to = d.joins[0] === from ? d.joins[1] : d.joins[1] === from ? d.joins[0] : null
      if (to === null || way.includes(to) || !open(d)) continue
      const c = Math.abs(Math.cos(d.yaw)),
        s = Math.abs(Math.sin(d.yaw)),
        a = (d.size.w / 2) * c + LOOSE,
        b = (d.size.w / 2) * s + LOOSE,
        { x, y, z } = d.position
      // Down to its own image in the floor, because a puddle shows what is behind it as well.
      low.set(x - a, -y - d.size.h - LOOSE, z - b)
      high.set(x + a, y + d.size.h + LOOSE, z + b)
      if (covers(within, part)) go(to, part)
    }
    way.pop()
  }
  const show = (p: Place, on: boolean) => {
    if (p.shows === on) return
    p.shows = on
    for (const g of p.groups) g.mesh.layers.mask = on ? 1 : 0
    for (const o of p.loose) o.layers.mask = on ? 1 : 0
  }
  const first = places.find(p => p.groups.length)?.groups[0].mesh
  const inPart = (b: THREE.Sphere, part: Part, more = 0) => {
    const { x, y, z } = b.center,
      r = b.radius + more
    low.set(x - r, -Math.abs(y) - r, z - r)
    high.set(x + r, y + r, z + r)
    return covers(part, spare)
  }
  // In the room that the eye is in stays also what is only near the picture: its shadow may lie in there.
  const shown = (z: ZoneId, here: ZoneId, b: THREE.Sphere) => {
    const r = room(z)
    return r.seen && inPart(b, r.part, z === here ? SHADOW : 0)
  }
  return {
    places,
    look(camera) {
      for (const r of rooms.values()) r.seen = false
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      eye.setFromMatrixPosition(camera.matrixWorld)
      const here = ctx.world.zoneAt(eye)
      // From the sea one looks in through the windows, and in a wall one is nowhere: then all of them are open. The same when somebody asks for all there is, see everything.ts in core.
      const whole = here === null || (!!first && !first.frustumCulled)
      if (whole) for (const z of rooms.keys()) add(z, ALL)
      else go(here, ALL)
      for (const p of places) {
        let ball = p.ball,
          some = !!ball
        if (!ball)
          for (const g of p.groups)
            if (g.shows) {
              if (some) all.union(g.ball)
              else all.copy(g.ball)
              some = true
              ball = all
            }
        if (whole || p.always || !some) {
          show(p, true)
          continue
        }
        const zone = p.zones ? null : ctx.world.zoneAt(ball!.center)
        let on = !p.zones && zone === null
        if (p.zones) {
          for (const z of p.zones)
            if (shown(z, here!, ball!)) {
              on = true
              break
            }
        } else if (zone !== null) on = shown(zone, here!, ball!)
        show(p, on)
      }
      solid.near(eye)
    },
  }
}
