import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { createCollider } from '../../src/world/collide.ts'
import { SIDES } from '../../src/world/glow.ts'
import { BUILDING, DOORS, SIGNALS, ZONES } from '../../src/world/layout.ts'
import { mirrored } from '../../src/world/mirror.ts'
import { createNav } from '../../src/world/nav.ts'
import type { Part } from '../../src/core/covers.ts'
import { createSight, slice } from '../../src/world/sight.ts'
import { indices, info, named, positions } from './built.ts'
import { dice, told, world } from './world.ts'

beforeEach(() => world.reset())

describe('what is drawn', () => {
  it('leaves out no room that is in the picture or in a puddle, and takes away those behind the eye', () => {
    const points = createNav(createCollider()).points(),
      random = dice(5),
      ray = new THREE.Ray(),
      rooms = named(info.meshes.filter(m => !/door|glass/.test(m.name))),
      leaves = named(info.meshes.filter(m => m.name.startsWith('door:')))
    const shut = (id: string, from: string) => id === 'net-gate' || DOORS.find(d => d.id === id)!.zone !== from
    const beyond = (from: string) => {
      const all = new Set([from, 'outside'])
      for (let n = 0; n < 3; n++)
        for (const d of DOORS)
          for (const [a, b] of [d.joins, [d.joins[1], d.joins[0]]] as const) if (all.has(a) && shut(d.id, a)) all.add(b)
      return all
    }
    let meshes = rooms
    const eye = new THREE.PerspectiveCamera(78, 1.6, 0.05, 200),
      below = new THREE.PerspectiveCamera(),
      place = new THREE.Matrix4(),
      sight = createSight(),
      p = new THREE.Vector3(),
      missed: string[] = []
    const first = () => {
      let near = Infinity,
        name = ''
      for (const m of meshes) {
        const h = m.bvh.raycastFirst(ray, THREE.FrontSide, 0, near)
        if (h && h.distance < near) {
          near = h.distance
          name = m.name
        }
      }
      return { near, name }
    }
    const on = new THREE.Vector3(),
      holds = (part: Part | undefined, from: THREE.Camera, at: THREE.Vector3) => {
        if (!part) return false
        on.copy(at).project(from)
        return on.x > part[0] - 0.04 && on.x < part[2] + 0.04 && on.y > part[1] - 0.04 && on.y < part[3] + 0.04
      }
    let drawnRooms = 0,
      pictures = 0,
      behind = 0,
      kept = 0
    const seen: string[] = []
    for (let i = 0; i < 2000; i++) {
      const at = points[Math.floor(random() * points.length)]
      eye.position.set(at.x, at.y + 1.65, at.z)
      eye.rotation.set((random() - 0.6) * 1.2, random() * 6.3, 0, 'YXZ')
      if (i >= 1500) {
        const zone = ZONES.find(z => z.id === world.zoneAt(eye.position))
        if (!zone) continue
        eye.position.y = at.y > 1 ? at.y + 0.1 + random() * 2 : 0.1 + random() * (zone.ceiling - 0.4)
        eye.rotation.x = (random() - 0.5) * 2.4
        eye.fov = 30 + random() * 60
        eye.updateProjectionMatrix()
      }
      eye.updateMatrixWorld()
      mirrored(eye, below, place)
      const through = i % 2 ? shut : () => true
      meshes = i % 2 ? [...rooms, ...leaves] : rooms
      sight.look(below, through, true)
      const puddle = new Map([...sight.parts].map(([k, v]) => [k, [...v] as Part]))
      sight.look(eye, through)
      if (!(i % 2)) {
        pictures++
        drawnRooms += [...sight.parts.keys()].filter(k => k !== 'outside').length
      } else {
        const here = world.zoneAt(eye.position)
        if (here && eye.position.z > -17) {
          const may = beyond(here)
          for (const k of [...puddle.keys(), ...sight.parts.keys()]) if (!may.has(k)) seen.push(`${k} from ${here}`)
          if (may.size < 5) kept++
        }
      }
      for (let k = 0; k < 40; k++) {
        ray.origin.copy(eye.position)
        ray.direction.copy(
          p
            .set(random() * 2 - 1, random() * 2 - 1, 0.5)
            .unproject(eye)
            .sub(eye.position)
            .normalize(),
        )
        const { near, name } = first()
        if (!name) continue
        if (name.startsWith('door:')) {
          behind++
          continue
        }
        if (!holds(sight.parts.get(name), eye, ray.at(near, p)))
          missed.push(`${name} from ${told(eye.position)} to ${told(ray.at(near, p))}`)
        ray.at(near, p)
        if (Math.abs(p.y) > 0.01 || ray.direction.y > 0) continue
        ray.origin.copy(p).addScaledVector(ray.direction, -0.02)
        ray.direction.y *= -1
        const up = first()
        if (up.name && !up.name.startsWith('door:') && !holds(puddle.get(up.name), below, ray.at(up.near, p)))
          missed.push(`in a puddle ${up.name} from ${told(eye.position)}, ${told(p)}`)
      }
    }
    expect(missed.length, missed.slice(0, 10).join(' | ')).toBe(0)
    expect(behind).toBeGreaterThan(500)
    expect(kept).toBeGreaterThan(200)
    expect(seen).toEqual([])
    expect(drawnRooms / pictures).toBeLessThan(2.2)
  })
  it('shows an eye outside the building whatever is behind its windows and in the mouth of the slip, and no other room', () => {
    const random = dice(21),
      ray = new THREE.Ray(),
      meshes = named(info.meshes.filter(m => !/glass/.test(m.name)))
    const eye = new THREE.PerspectiveCamera(60, 1.6, 0.05, 200),
      sight = createSight(),
      p = new THREE.Vector3(),
      on = new THREE.Vector3(),
      missed: string[] = [],
      shut = (id: string, from: string) => id === 'net-gate' || DOORS.find(d => d.id === id)!.zone !== from
    let rooms = 0,
      pictures = 0,
      inside = 0,
      above = 0
    for (let i = 0; i < 900; i++) {
      const a = random() * Math.PI * 2,
        far = random() ** 2 * 26
      let x = Math.cos(a) * 60,
        z = Math.sin(a) * 60
      x = Math.max(BUILDING.x0 - 0.5 - far, Math.min(BUILDING.x1 + 0.5 + far, x))
      z = Math.max(BUILDING.z0 - 0.5 - far, Math.min(BUILDING.z1 + 0.5 + far, z))
      eye.position.set(x, 0.2 + random() * 5, z)
      eye.lookAt((random() - 0.5) * 40, 1 + random() * 8, (random() - 0.5) * 30)
      eye.fov = 25 + random() * 60
      eye.updateProjectionMatrix()
      eye.updateMatrixWorld()
      sight.look(eye, shut)
      pictures++
      rooms += sight.parts.size - 2
      expect(sight.parts.has('outside') && sight.parts.has('above')).toBe(true)
      for (let k = 0; k < 60; k++) {
        ray.origin.copy(eye.position)
        ray.direction.copy(
          p
            .set(random() * 2 - 1, random() * 2 - 1, 0.5)
            .unproject(eye)
            .sub(eye.position)
            .normalize(),
        )
        let near = Infinity,
          name = ''
        for (const m of meshes) {
          const h = m.bvh.raycastFirst(ray, /outside|above/.test(m.name) ? THREE.DoubleSide : THREE.FrontSide, 0, near)
          if (h && h.distance < near) {
            near = h.distance
            name = m.name
          }
        }
        if (!name || name.startsWith('door:')) continue
        if (name === 'above') above++
        else if (name !== 'outside') inside++
        const part = sight.parts.get(name)
        on.copy(ray.at(near, p)).project(eye)
        if (!part || on.x < part[0] - 0.02 || on.x > part[2] + 0.02 || on.y < part[1] - 0.02 || on.y > part[3] + 0.02)
          missed.push(`${name} from ${told(eye.position)} to ${told(p)}`)
      }
    }
    expect(missed.length, missed.slice(0, 10).join(' | ')).toBe(0)
    expect(inside).toBeGreaterThan(1500)
    expect(above).toBeGreaterThan(1500)
    expect(rooms / pictures).toBeLessThan(2)
  })
  it('draws every triangle that is in view, and few that are not', () => {
    const points = createNav(createCollider()).points(),
      random = dice(9),
      eye = new THREE.PerspectiveCamera(78, 1.6, 0.05, 200),
      sight = createSight(),
      range: [number, number] = [0, 0],
      m = new THREE.Matrix4(),
      p = new THREE.Vector4()
    const lists = info.meshes
      .filter(q => !/door|glass/.test(q.name))
      .flatMap(q =>
        ([0, 2] as const).map(axis => {
          const at = positions(q),
            old = indices(q),
            list = old.slice(),
            slices = slice(at, list, axis),
            sum = (l: Uint32Array) => l.reduce((n, v) => n + v, 0)
          expect(slices.reduce((n, v) => n + v.count, 0)).toBe(old.length)
          expect(sum(list)).toBe(sum(old))
          return { room: q.name, at, list, slices }
        }),
      )
    let left = 0,
      all = 0
    const missed: string[] = []
    for (let i = 0; i < 300; i++) {
      const at = points[Math.floor(random() * points.length)]
      eye.position.set(at.x, at.y + 1.65, at.z)
      eye.rotation.set((random() - 0.6) * 1.2, random() * 6.3, 0, 'YXZ')
      eye.updateMatrixWorld()
      m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
      sight.look(eye, () => true)
      for (const l of lists) {
        const part = sight.parts.get(l.room)
        all += l.list.length
        if (!part) continue
        sight.range(l.slices, part, range)
        left += range[1] - range[0]
        for (let t = i % 111; t < l.list.length; t += 111) {
          const v = l.list[t] * 3
          p.set(l.at[v], l.at[v + 1], l.at[v + 2], 1).applyMatrix4(m)
          if (p.w < 0.05) continue
          const x = p.x / p.w,
            y = p.y / p.w
          if (x > part[0] && x < part[2] && y > part[1] && y < part[3] && (t < range[0] || t >= range[1]))
            missed.push(`${l.room} ${t}`)
        }
      }
    }
    expect(missed.length, missed.slice(0, 5).join(' | ')).toBe(0)
    expect(left / all).toBeLessThan(0.4)
  })
  it('knows how far away the nearest opening is through which one sees a room', () => {
    const eye = new THREE.PerspectiveCamera(78, 1.6, 0.05, 200),
      sight = createSight(),
      dock = DOORS.find(d => d.id === 'dock-shutter')!,
      [x, , z] = dock.at
    const look = (away: number) => {
      eye.position.set(x - away, 1.65, z)
      eye.lookAt(x, 1.65, z)
      eye.updateMatrixWorld(true)
      sight.look(eye, () => true)
      return sight.near
    }
    expect(look(12).get('packing')).toBe(0)
    expect(look(12).get('slipway')).toBeGreaterThan(11)
    expect(look(12).get('slipway')).toBeLessThan(12)
    expect(look(3).get('slipway')).toBeLessThan(3)
    expect(look(3).get('slipway')).toBeGreaterThan(2)
  })
  it('leaves nothing out that a side of a coloured lamp sees within its reach', () => {
    const eye = new THREE.PerspectiveCamera(90, 1, 0.22, 60),
      sight = createSight(),
      range: [number, number] = [0, 0],
      m = new THREE.Matrix4(),
      p = new THREE.Vector4(),
      v = new THREE.Vector3()
    const lists = info.meshes
      .filter(q => !/door|glass/.test(q.name))
      .flatMap(q =>
        ([0, 2] as const).map(axis => {
          const at = positions(q),
            list = indices(q).slice()
          return { room: q.name, at, list, slices: slice(at, list, axis) }
        }),
      )
    let left = 0,
      all = 0
    const missed: string[] = []
    for (const [at, reach] of [
      [SIGNALS.tide.at, 9],
      [SIGNALS.red.at, 15],
      [SIGNALS.green.at, 14],
    ] as const)
      for (const [f, up] of SIDES) {
        eye.position.set(...at)
        eye.up.copy(up)
        eye.lookAt(v.set(...at).add(f))
        eye.far = reach
        eye.updateProjectionMatrix()
        eye.updateMatrixWorld(true)
        m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
        sight.look(eye, () => true, false, reach)
        for (const l of lists) {
          const part = sight.parts.get(l.room)
          all += l.list.length
          if (!part) continue
          sight.range(l.slices, part, range)
          left += range[1] - range[0]
          for (let t = 0; t < l.list.length; t += 37) {
            const c = l.list[t] * 3
            v.set(l.at[c], l.at[c + 1], l.at[c + 2])
            if (v.distanceTo(eye.position) > reach) continue
            p.set(v.x, v.y, v.z, 1).applyMatrix4(m)
            if (p.w < 0.22) continue
            const x = p.x / p.w,
              y = p.y / p.w
            if (x > part[0] && x < part[2] && y > part[1] && y < part[3] && (t < range[0] || t >= range[1]))
              missed.push(`${l.room} ${t}`)
          }
        }
      }
    expect(missed.length, missed.slice(0, 5).join(' | ')).toBe(0)
    expect(left / all).toBeLessThan(0.3)
  })
})
