import type { Vector3 } from 'three'
import type { DoorSpot, World, ZoneId } from '../../../src/contract.ts'
import { layout, roomAt, type Room } from './map.ts'
import { idle } from './parts.ts'

export interface CanneryWorld extends World {
  tide: number
  via(from: ZoneId, to: ZoneId): DoorSpot | null
  keepIn(room: Room, p: Vector3, margin: number): void
}

const beyond = (door: DoorSpot, zone: ZoneId) =>
  door.joins[0] === zone ? door.joins[1] : door.joins[1] === zone ? door.joins[0] : null

export function createWorld(): CanneryWorld {
  const map = layout(),
    doorsOpen = new Set<string>(),
    routes = new Map<string, DoorSpot | null>()

  const world: CanneryWorld = {
    ...idle,
    ...map,
    tide: 0,
    zoneAt: p => roomAt(p)?.id ?? null,
    ray: () => null,
    via(from, to) {
      const key = from + '>' + to,
        known = routes.get(key)
      if (known !== undefined) return known
      const next = new Map<ZoneId, DoorSpot | null>([[to, null]]),
        queue = [to]
      for (const zone of queue)
        for (const door of map.doors) {
          const other = doorsOpen.has(door.id) ? beyond(door, zone) : null
          if (other && !next.has(other)) {
            next.set(other, door)
            queue.push(other)
          }
        }
      routes.set(key, next.get(from) ?? null)
      return next.get(from) ?? null
    },
    keepIn(room, p, margin) {
      if (p.x >= room.x0 + margin && p.x <= room.x1 - margin && p.z >= room.z0 + margin && p.z <= room.z1 - margin)
        return
      for (const door of map.doors)
        if (
          doorsOpen.has(door.id) &&
          beyond(door, room.id) &&
          Math.hypot(p.x - door.position.x, p.z - door.position.z) < 1.5
        )
          return
      p.x = Math.max(room.x0 + margin, Math.min(room.x1 - margin, p.x))
      p.z = Math.max(room.z0 + margin, Math.min(room.z1 - margin, p.z))
    },
    move(p, delta, radius) {
      const room = roomAt(p)
      p.add(delta)
      if (room) world.keepIn(room, p, radius)
      return { ground: 'concrete', hitWall: false, hitHead: false }
    },
    path(a, b) {
      const out: Vector3[] = [],
        to = roomAt(b)?.id
      let from = roomAt(a)?.id
      while (from && to && from !== to) {
        const door = world.via(from, to)
        if (!door) return []
        out.push(door.position.clone())
        from = beyond(door, from)!
      }
      return [...out, b.clone()]
    },
    setDoor(id, open) {
      if (open) doorsOpen.add(id)
      else doorsOpen.delete(id)
      routes.clear()
    },
    light() {},
    setTide(level) {
      world.tide = level
    },
    reset() {
      doorsOpen.clear()
      routes.clear()
      world.tide = 0
    },
  }
  return world
}
