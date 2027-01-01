import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { createCollider } from '../../src/world/collide.ts'
import { floorAt } from '../../src/world/layout.ts'
import { RADIUS, TALL, dice, length, openAll, stands, told, world } from './world.ts'

beforeEach(() => world.reset())

describe('ways', () => {
  it('leads to every gap a person fits in, so that no place is safe', () => {
    openAll()
    const col = createCollider(),
      from = world.start.position,
      STEP = 0.1,
      seen = new Set<string>(),
      gaps: THREE.Vector3[] = []
    for (const d of world.doors) col.setDoor(d.id, true)
    const todo: [number, number, number][] = [[Math.round(from.x / STEP), Math.round(from.z / STEP), from.y]]
    while (todo.length) {
      const [i, j, y] = todo.pop()!
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const x = (i + a) * STEP,
          z = (j + b) * STEP,
          h = floorAt(x, z, y + 0.36)?.y,
          key = `${i + a},${j + b},${Math.round((h ?? 0) * 5)}`
        if (h === undefined || h < y - 0.36 || h < -1.2 || seen.has(key)) continue
        seen.add(key)
        if (col.overlap(x, h, z, RADIUS, TALL) > 0.01) continue
        todo.push([i + a, j + b, h])
        if (col.overlap(x, h, z, 0.42, TALL) > 0) gaps.push(new THREE.Vector3(x, h, z))
      }
    }
    expect(gaps.length).toBeGreaterThan(5000)
    expect(
      gaps
        .filter(p => !world.path(from, p).length)
        .map(p =>
          p
            .toArray()
            .map(n => n.toFixed(1))
            .join(),
        ),
    ).toEqual([])
  })
  it('joins every zone with every other when the doors are open', () => {
    openAll()
    const inside = world.windows.map(w => w.inside)
    for (const a of inside) for (const b of inside) expect(world.path(a, b).length).toBeGreaterThan(a === b ? 0 : 1)
  })
  it('has a way round over the gantry, as long one way as the other', () => {
    openAll()
    const [freezer, dock] = [world.doors[0], world.doors[1]],
      a = freezer.position.clone().setZ(3),
      b = dock.position.clone().setX(4)
    world.setDoor('dock-shutter', false)
    const over = world.path(b, a)
    expect(Math.max(...over.map(p => p.y))).toBeCloseTo(3.2, 1)
    expect(length(over)).toBeGreaterThan(50)
    expect(Math.abs(length(world.path(a, b)) - length(over))).toBeLessThan(2)
    world.setDoor('dock-shutter', true)
    world.setDoor('net-gate', false)
    expect(Math.max(...world.path(b, a).map(p => p.y))).toBeLessThan(0.1)
  })
  it('never goes through a closed door', () => {
    const at = {
      packing: world.start.position,
      cold: new THREE.Vector3(-13, 0, 9.7),
      boiler: new THREE.Vector3(10.6, 0, 15),
      slipway: new THREE.Vector3(12, 0, 1.6),
    } as Record<string, THREE.Vector3>
    for (let mask = 0; mask < 16; mask++) {
      world.doors.forEach((d, i) => world.setDoor(d.id, !!(mask & (1 << i))))
      const joined = new Set(['packing'])
      for (let i = 0; i < 4; i++)
        world.doors.forEach((d, k) => {
          if (mask & (1 << k) && d.joins.some(z => joined.has(z))) d.joins.forEach(z => joined.add(z))
        })
      for (const [zone, p] of Object.entries(at)) {
        const way = world.path(at.packing, p)
        expect(way.length > 0, `${mask} ${zone}`).toBe(joined.has(zone))
        for (let i = 1; i < way.length; i++) {
          const a = way[i - 1].clone().setY(way[i - 1].y + 1),
            dir = way[i]
              .clone()
              .setY(way[i].y + 1)
              .sub(a)
          if (dir.length() > 0.01) expect(world.ray(a, dir, dir.length()), `${mask} ${zone} leg ${i}`).toBeNull()
        }
      }
    }
  })
  it('is found from right in front of a shut door, on both sides, and back', () => {
    const side = new THREE.Vector3(),
      push = new THREE.Vector3(),
      at = new THREE.Vector3(),
      start = world.start.position
    for (const d of world.doors)
      for (const k of [1, -1])
        for (const off of [-0.6, 0, 0.6]) {
          openAll()
          side.set(Math.sin(d.yaw), 0, Math.cos(d.yaw))
          at.copy(d.position)
            .addScaledVector(side, 1.1 * k)
            .add(new THREE.Vector3(side.z, 0, -side.x).multiplyScalar(off))
          world.setDoor(d.id, false)
          for (let i = 0; i < 40; i++)
            world.move(
              at,
              push
                .copy(side)
                .multiplyScalar(-0.05 * k)
                .setY(-0.05),
              RADIUS,
              TALL,
            )
          const name = `${d.id} ${k} ${off} at ${told(at)}`
          expect(Math.abs(at.clone().sub(d.position).dot(side)), name).toBeLessThan(0.75)
          for (const way of [world.path(at, start), world.path(start, at)]) {
            expect(way.length, name).toBeGreaterThan(1)
            for (let i = 1; i < way.length; i++) {
              const a = way[i - 1].clone().setY(way[i - 1].y + 1),
                dir = way[i]
                  .clone()
                  .setY(way[i].y + 1)
                  .sub(a)
              if (dir.length() > 0.01) expect(world.ray(a, dir, dir.length()), `${name} leg ${i}`).toBeNull()
            }
          }
        }
    openAll()
  })
  it('can be walked: a body that follows it arrives', () => {
    openAll()
    const rand = dice(7),
      ends = stands(),
      p = new THREE.Vector3(),
      d = new THREE.Vector3()
    for (let n = 0; n < 150; n++) {
      const a = ends[Math.floor(rand() * ends.length)],
        b = ends[Math.floor(rand() * ends.length)],
        way = world.path(a.at, b.at)
      p.copy(a.at)
      let steps = 0
      for (const next of way)
        while (Math.hypot(next.x - p.x, next.z - p.z) > 0.15) {
          d.set(next.x - p.x, 0, next.z - p.z)
            .setLength(0.05)
            .setY(-0.02)
          world.move(p, d, RADIUS, TALL)
          if (++steps > 6000) throw new Error(`stuck from ${a.id} to ${b.id} at ${told(p)}`)
        }
      expect(p.distanceTo(b.at)).toBeLessThan(0.3)
    }
  })
  it('walks out of the sea up the slip', () => {
    const slip = world.windows.at(-1)!,
      way = world.path(slip.outside, slip.inside),
      p = slip.outside.clone(),
      d = new THREE.Vector3()
    expect(way.length).toBeGreaterThan(1)
    for (let i = 0; i < 2000 && p.distanceTo(slip.inside) > 0.2; i++) {
      d.subVectors(slip.inside, p).setY(0).setLength(0.05).setY(-0.02)
      world.move(p, d, RADIUS, TALL)
    }
    expect(p.distanceTo(slip.inside)).toBeLessThan(0.3)
  })
  it('is cheap: 24 of them after a running player', () => {
    openAll()
    const from = world.windows.map(w => w.inside),
      to = new THREE.Vector3(),
      t0 = performance.now(),
      calls = 960
    for (let i = 0; i < calls; i++) {
      const k = i / calls
      to.set(-11 + Math.sin(k * 20) * 9, 0, -1.2 + Math.cos(k * 20) * 1.2)
      world.path(from[i % from.length], to)
    }
    const each = (performance.now() - t0) / calls
    console.log(`path: ${each.toFixed(3)} ms each`)
    expect(each).toBeLessThan(2)
  })
})
