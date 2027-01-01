import * as THREE from 'three'
import type { Ctx, DoorSpot, ZoneId } from '../contract.ts'
import { covers, type Part } from '../core/covers.ts'
import type { Batch, Group } from './batch.ts'

export interface Place {
  name: string
  zones: readonly ZoneId[] | null
  groups: Group[]
  loose: THREE.Object3D[]
  ball: THREE.Sphere | null
  always: boolean
  shows: boolean
}

const SHADOW = 2

const LOOSE = 0.3,
  ALL: Part = [-1, -1, 1, 1]
const m = new THREE.Matrix4(),
  box: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0],
  eye = new THREE.Vector3(),
  all = new THREE.Sphere()
const put = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
  box[0] = x0
  box[1] = y0
  box[2] = z0
  box[3] = x1
  box[4] = y1
  box[5] = z1
}

export interface Sight {
  readonly places: readonly Place[]

  look(camera: THREE.Camera): void
}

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

      put(x - a, -y - d.size.h - LOOSE, z - b, x + a, y + d.size.h + LOOSE, z + b)
      if (covers(m.elements, box, within, part)) go(to, part)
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
    put(x - r, -Math.abs(y) - r, z - r, x + r, y + r, z + r)
    return covers(m.elements, box, part, spare)
  }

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
            if (shown(z, here, ball!)) {
              on = true
              break
            }
        } else if (zone !== null) on = shown(zone, here, ball!)
        show(p, on)
      }
      solid.near(eye)
    },
  }
}
