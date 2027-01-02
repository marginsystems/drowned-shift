import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { createCollider } from '../../src/world/collide.ts'
import {
  HIGH,
  LAMPS,
  PROPS,
  SIGNALS,
  SIGNS,
  SLIP,
  SOLIDS,
  WATER,
  WINDOW,
  WINDOWS,
  outsideGround,
} from '../../src/world/layout.ts'
import { CHAINS } from '../../src/world/life.ts'
import { createNav } from '../../src/world/nav.ts'
import { ASIDE, REST } from '../../src/world/signals.ts'
import { drawn, halves, indices, info, named, positions, tints } from './built.ts'
import { dice, facing, openAll, stands, told, world } from './world.ts'

beforeEach(() => world.reset())

const light = (zone: string, ...at: [number, number, number]) => lit(ASIDE, zone, ...at)
const lit = (tide: number, zone: string, ...at: [number, number, number]) => {
  const { width, height, moon, lamps, boxes } = info.probes,
    b = boxes.find(q => q.zone === zone)!
  const [x, y, z] = at.map((v, i) => Math.max(0, Math.min(b.count[i] - 1, Math.floor((v - b.low[i]) / b.step[i])))) as [
      number,
      number,
      number,
    ],
    i = x + width * (z + height * (y + b.first))
  const of = (o: number) => {
    const v = halves(o + i * 8, 3)
    return (
      0.2126 * THREE.DataUtils.fromHalfFloat(v[0]) +
      0.7152 * THREE.DataUtils.fromHalfFloat(v[1]) +
      0.0722 * THREE.DataUtils.fromHalfFloat(v[2])
    )
  }
  const half = (width * height * info.probes.depth) / 2,
    f = (o: number, n: number) => THREE.DataUtils.fromHalfFloat(halves(o + (i + half) * 8 + n * 2, 1)[0]),
    lum = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const live =
    zone === 'packing'
      ? f(moon, 2) * tide * lum(SIGNALS.tide.color)
      : zone === 'slipway'
        ? 0.1 * (f(moon, 2) * lum(SIGNALS.red.color) + f(moon, 3) * lum(SIGNALS.green.color))
        : 0
  return of(moon) + of(lamps) + live
}

describe('what is drawn', () => {
  it('stands where the walls, the floors and the furniture are', () => {
    openAll()
    const all = drawn(n => !n.startsWith('door:')),
      random = dice(5),
      way = new THREE.Vector3(),
      near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
    const wrong: string[] = []
    let hits = 0
    for (let i = 0; i < 4000; i++) {
      const z = world.zones[i % 4],
        spots = stands().filter(s => world.zoneAt(s.at) === z.id),
        s = spots[Math.floor(random() * spots.length)]
      way.set(random() * 2 - 1, random() * 1.2 - 0.6, random() * 2 - 1).normalize()
      const hit = world.ray(s.at.clone().setY(s.at.y + 1.5), way, 40)
      if (!hit || hit.surface === 'water') continue
      hits++
      if (!all.some(b => b.closestPointToPoint(hit.point, near, 0, 0.22)))
        wrong.push(
          `${hit.surface} ${hit.point
            .toArray()
            .map(v => v.toFixed(2))
            .join(' ')}`,
        )
    }
    expect(hits).toBeGreaterThan(3000)
    expect(wrong.length / hits, wrong.slice(0, 12).join(' | ')).toBeLessThan(0.02)
  })
  it('leaves the ways free: nobody walks through a thing that looks solid', () => {
    openAll()
    const all = drawn(n => !n.startsWith('door:') && n !== 'glass'),
      box = new THREE.Box3(),
      still = new THREE.Matrix4(),
      ids = stands(),
      wrong = new Set<string>()
    for (const a of ids)
      for (const b of ids.slice(0, 12))
        for (const p of world.path(a.at, b.at)) {
          box.min.set(p.x - 0.12, p.y + 0.45, p.z - 0.12)
          box.max.set(p.x + 0.12, p.y + 1.65, p.z + 0.12)
          if (all.some(m => m.intersectsBox(box, still)))
            wrong.add(
              p
                .toArray()
                .map(v => v.toFixed(2))
                .join(' '),
            )
        }
    expect([...wrong]).toEqual([])
  })
  it('puts nothing in the way that does not stop anybody: what stands free has a box, or lies flat', () => {
    const stops = SOLIDS.map(q => {
      const ends = q.tube ? [q.tube.from, q.tube.to] : (q.corners ?? []),
        r = q.tube?.r ?? 0,
        low = (i: 0 | 1 | 2) => Math.min(...ends.map(c => c[i])) - r,
        high = (i: 0 | 1 | 2) => Math.max(...ends.map(c => c[i])) + r
      return { x0: low(0), x1: high(0), y0: low(1), y1: high(1), z0: low(2), z1: high(2) }
    }).filter(q => q.y1 > 0.06 && q.y0 < 1.9)
    const known: [
      what: string,
      zone: string,
      x0: number,
      x1: number,
      z0: number,
      z1: number,
      low: number,
      high: number,
    ][] = [
      ['pipes with valves before the south wall', 'boiler', 5.2, 5.6, 16.6, 17.4, 0, 1.9],
      ['the same', 'boiler', 11.6, 12, 16.6, 17.4, 0, 1.9],
      ['the same', 'boiler', 20.2, 20.6, 16.6, 17.4, 0, 1.9],
      ['a hose on the wall', 'packing', -22, -21.6, -10.9, -10.1, 1.2, 1.7],
      ['a hose on the wall', 'packing', 1.6, 2, -6, -5.2, 1.2, 1.7],
      ['the clock for the cards', 'packing', -10.5, -9.8, 0.6, 1, 1.1, 1.75],
      ['a net on the wall', 'slipway', 11.8, 12.4, 4.5, 5, 1.2, 1.7],
      ['what hangs over the cases', 'boiler', -3.6, -3.2, 8.5, 9.2, 1.2, 1.6],
      ['fish over the edge of a table', 'packing', -17.3, -7.3, -13.4, -4.4, 0.85, 1.05],
      ['floats on the wall', 'slipway', 2.4, 3, -12.6, -10.4, 1.8, 1.9],
      ['the ladder to the gantry', 'slipway', 2.4, 3, 3, 3.5, 0, 1.9],
      ['the slip, its rails, its chain and the bollards', 'slipway', 4.6, 15.5, -17, -7.4, 0, 1.9],
      ['the cable of the winch', 'slipway', 8.5, 11.5, -5.5, -1.5, 0, 0.4],
    ]
    const seen = new Set<string>(),
      wrong: string[] = [],
      at = new THREE.Vector3(),
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3()
    for (const m of info.meshes.filter(q => /^(packing|cold|boiler|slipway)$/.test(q.name))) {
      const p = positions(m),
        t = indices(m)
      for (let i = 0; i < t.length; i += 3) {
        a.fromArray(p, t[i] * 3)
        b.fromArray(p, t[i + 1] * 3)
        c.fromArray(p, t[i + 2] * 3)
        for (const [u, v] of [
          [1, 0],
          [0, 1],
          [0, 0],
          [1 / 3, 1 / 3],
        ] as const) {
          at.copy(c)
            .multiplyScalar(1 - u - v)
            .addScaledVector(a, u)
            .addScaledVector(b, v)
          if (at.y < 0.2 || at.y > 1.9) continue
          const cell = `${m.name} ${at.x.toFixed(1)} ${at.z.toFixed(1)}`
          if (
            seen.has(cell) ||
            known.some(
              ([, zone, x0, x1, z0, z1, low, high]) =>
                zone === m.name && at.x > x0 && at.x < x1 && at.z > z0 && at.z < z1 && at.y > low && at.y < high,
            )
          )
            continue
          if (!stops.some(q => at.x > q.x0 - 0.25 && at.x < q.x1 + 0.25 && at.z > q.z0 - 0.25 && at.z < q.z1 + 0.25)) {
            seen.add(cell)
            wrong.push(`${cell} at ${at.y.toFixed(2)}`)
          }
        }
      }
    }
    expect(wrong).toEqual([])
  })
  it('keeps the ways free round the tables of the packing hall, and the view over them', () => {
    const tables = PROPS.filter(q => q.look === 'table' && q.x1 < 2),
      clothes = tables.findIndex(q => q.x0 > -10 && q.z0 < -8),
      m = info.meshes.find(q => q.name === 'packing' && !q.props)!,
      scans = info.meshes.find(q => q.name === 'packing' && q.props)!
    expect(tables.length).toBe(4)
    const wrong: string[] = [],
      lies = [0, 0, 0, 0]
    let hangs = 0
    for (const q of [m, scans]) {
      const p = positions(q)
      for (let i = 0; i < q.vertices; i++) {
        const x = p[i * 3],
          y = p[i * 3 + 1],
          z = p[i * 3 + 2],
          where = `${q.props ? 'a scan' : 'something'} at ${told([x, y, z])}`
        tables.forEach(({ x0, x1, y1, z0, z1 }, n) => {
          if (x < x0 - 0.45 || x > x1 + 0.45 || z < z0 - 0.45 || z > z1 + 0.45 || y < y1 + 0.025 || y > 2.6) return
          const out = Math.max(x0 - x, x - x1, z0 - z, z - z1),
            hung = n === clothes && y > y1 + 0.34
          if (hung) hangs++
          else lies[n]++
          if (out > (hung ? 0 : 0.12)) wrong.push(`${where} is ${out.toFixed(2)} outside table ${n}`)
          else if (!hung && y > y1 + 0.46) wrong.push(`${where} is too high over table ${n}`)
        })
      }
    }
    expect(wrong.slice(0, 12)).toEqual([])
    for (const n of lies) expect(n).toBeGreaterThan(1000)
    expect(hangs).toBeGreaterThan(5000)
  })
  it('has splinters of glass in the frame of every low window, with a bright rim and dirt, and clear panes in the high ones', () => {
    const glass = info.meshes.filter(m => m.name === 'glass')
    expect(glass.length).toBe(1)
    const m = glass[0],
      p = positions(m),
      tint = tints(m),
      low = new Map(WINDOWS.filter(w => !w.open).map(w => [w.id, { n: 0, rim: 0, dirt: 0 }]))
    let high = 0
    for (let i = 0; i < m.vertices; i++) {
      const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]],
        rim = tint[i * 4],
        dirt = tint[i * 4 + 1]
      if (y > 2.6) {
        high++
        if (rim || dirt) expect.fail(`a high pane has a rim or dirt at ${[x, y, z].join()}`)
        continue
      }
      const w = WINDOWS.find(w => !w.open && Math.hypot(w.at[0] - x, w.at[2] - z) < 1.2),
        where = told([x, y, z])
      if (!w) expect.fail(`a splinter outside a window at ${where}`)
      const along = w.yaw % Math.PI ? z - w.at[2] : x - w.at[0]
      expect(Math.abs(along), where).toBeLessThan(WINDOW.width / 2 + 0.02)
      expect(y, where).toBeGreaterThan(WINDOW.sill - 0.02)
      expect(y, where).toBeLessThan(WINDOW.top + 0.02)
      const q = low.get(w.id)!
      q.n++
      q.rim = Math.max(q.rim, rim)
      q.dirt = Math.max(q.dirt, dirt)
    }
    expect(high).toBeGreaterThan(100)
    for (const [id, q] of low) {
      expect(q.n, id).toBeGreaterThan(60)
      expect(q.rim, id).toBeGreaterThan(100)
      expect(q.dirt, id).toBeGreaterThan(200)
    }
  })
  it('has a light probe within reach of every place', () => {
    for (const s of stands()) {
      const zone = world.zoneAt(s.at),
        b = info.probes.boxes.find(q => q.zone === zone)!
      ;[s.at.x, s.at.y + 1, s.at.z].forEach((v, i) => {
        expect(v, s.id).toBeGreaterThan(b.low[i] - 0.5)
        expect(v, s.id).toBeLessThan(b.low[i] + b.step[i] * b.count[i] + 0.5)
      })
    }
  })
  it('packs the four probe slabs into one 3D texture within the WebGL 2 minimum size limit', () => {
    const { width, height, depth, moon, lamps, boxes } = info.probes
    expect(lamps - moon).toBe(width * height * depth * 4 * Uint16Array.BYTES_PER_ELEMENT)
    expect(Math.max(width, height, depth * 2)).toBeLessThanOrEqual(256)
    expect(depth % 2).toBe(0)
    for (const b of boxes) expect(b.first + b.count[1]).toBeLessThanOrEqual(depth / 2)
  })
  it('lights every place well enough to see somebody there', () => {
    const { width, height, depth, moon, lamps } = info.probes
    for (const o of [moon, lamps]) {
      const all = halves(o, width * height * depth * 4)
      expect(all.every(v => Number.isFinite(THREE.DataUtils.fromHalfFloat(v)))).toBe(true)
    }
    for (const s of stands())
      expect(light(world.zoneAt(s.at)!, s.at.x, s.at.y + 1.2, s.at.z), s.id).toBeGreaterThan(0.004)
  })
  it('shows every door from both sides', () => {
    const dark = world.doors
      .flatMap(d =>
        [1, -1].map(k => {
          const p = d.position
              .clone()
              .add(new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw)).multiplyScalar(1.2 * k)),
            zone = world.zoneAt(p)!
          return { name: `${d.id} from ${zone}`, bright: lit(REST, zone, p.x, p.y + 1.6, p.z) }
        }),
      )
      .filter(q => q.bright < 0.03)
    expect(dark).toEqual([])
  })
  it('leaves the racks of the cold store in the dark, and somebody between them still to be seen', () => {
    const all: number[] = []
    for (let x = -21.5; x < -4; x += 0.8) for (let z = 2; z < 17; z += 0.8) all.push(light('cold', x, 1.6, z))
    all.sort((a, b) => a - b)
    expect(all[Math.floor(all.length * 0.9)]).toBeLessThan(0.45)
    expect(all[Math.floor(all.length * 0.1)]).toBeGreaterThan(0.012)
  })
  it('has nothing one sees through, and no way for a look out of the rooms but through a window or the gate', () => {
    const col = createCollider(),
      points = createNav(col)
        .points()
        .filter(p => p.z > -16.5),
      random = dice(11),
      ray = new THREE.Ray(),
      meshes = named(info.meshes)
    const open = PROPS.filter(p =>
      ['tins', 'winch', 'things', 'boat', 'boiler', 'tank', 'table', 'fish-crates'].includes(p.look),
    )
    const into = (p: THREE.Vector3) =>
      open.some(
        q =>
          p.x > q.x0 - 0.03 &&
          p.x < q.x1 + 0.03 &&
          p.z > q.z0 - 0.03 &&
          p.z < q.z1 + 0.03 &&
          p.y > q.y0 - 0.03 &&
          p.y < q.y1 + 0.03,
      )
    const holes: string[] = [],
      small: string[] = [],
      out: string[] = [],
      roofs: string[] = [],
      looks = 40000,
      e = new THREE.Vector3()
    const opening = (x: number, y: number, z: number, room = 0.35) =>
      (Math.abs(x - 10) < SLIP.x1 - 10 + room && z < -16 && y < SLIP.mouth + room) ||
      HIGH.some(
        h =>
          Math.abs((h.axis === 'x' ? x : z) - h.at) < h.w / 2 + room &&
          Math.abs((h.axis === 'x' ? z : x) - h.wall) < 0.5 &&
          y > h.y0 - room &&
          y < h.y1 + room,
      ) ||
      world.windows.some(
        w =>
          Math.abs(x - w.position.x) < (Math.abs(Math.sin(w.yaw)) > 0.5 ? 0.5 : WINDOW.width / 2 + room) &&
          Math.abs(z - w.position.z) < (Math.abs(Math.sin(w.yaw)) > 0.5 ? WINDOW.width / 2 + room : 0.5) &&
          y > WINDOW.sill - room &&
          y < WINDOW.top + room,
      )
    for (let i = 0; i < looks; i++) {
      const p = points[Math.floor(random() * points.length)],
        u = random() * 2 - 1,
        a = random() * Math.PI * 2,
        r = Math.sqrt(1 - u * u)
      ray.origin.set(p.x, p.y + (random() < 0.8 ? 1.65 : 1), p.z)
      ray.direction.set(r * Math.cos(a), u, r * Math.sin(a))
      let near = Infinity,
        name = '',
        back = false
      for (const m of meshes) {
        const h = m.bvh.raycastFirst(ray, THREE.DoubleSide, 0, near)
        if (h && h.distance < near) {
          near = h.distance
          name = m.name
          back = h.face!.normal.dot(ray.direction) > 0
        }
      }
      const place = `${name} ${told(ray.at(Math.min(near, 99), e))} from ${told(ray.origin)}`
      if (name === 'above') roofs.push(place)
      if (near === Infinity || name === 'outside') {
        const d = ray.direction,
          o = ray.origin,
          t = Math.min(
            d.x < 0 ? (-22.1 - o.x) / d.x : (22.5 - o.x) / d.x,
            d.z < 0 ? (-17.1 - o.z) / d.z : (17.5 - o.z) / d.z,
            d.y > 0 ? (7.6 - o.y) / d.y : Infinity,
          )
        ray.at(t, e)
        if (!opening(e.x, e.y, e.z)) out.push(`${told(e)} from ${told(o)}`)
      } else if (
        back &&
        !meshes.some(m => {
          const h = m.bvh.raycastFirst(ray, THREE.FrontSide, 0, near + 0.03)
          return !!h
        })
      )
        (into(e) ? small : holes).push(place)
    }
    expect(holes.length / looks, holes.slice(0, 12).join(' | ')).toBeLessThan(0.0002)
    expect(small.length / looks, small.slice(0, 12).join(' | ')).toBeLessThan(0.0004)
    expect(out.length / looks, out.slice(0, 12).join(' | ')).toBeLessThan(0.0003)
    expect(roofs).toEqual([])
  })
  it('hangs every sign on a wall, with nothing before the writing', () => {
    const meshes = drawn(() => true),
      ray = new THREE.Ray(),
      wide = 24,
      high = 12
    for (const s of SIGNS) {
      const x = Math.sin(s.yaw),
        z = Math.cos(s.yaw)
      let hidden = 0,
        loose = 0
      ray.direction.set(x, 0, z)
      for (let i = 0; i < wide; i++)
        for (let j = 0; j < high; j++) {
          const k = ((i + 0.5) / wide - 0.5) * s.w
          ray.origin.set(
            s.at[0] + k * z - 0.6 * x,
            s.at[1] + ((j + 0.5) / high - 0.5) * s.w * 0.5 * (s.tall ?? 1),
            s.at[2] - k * x - 0.6 * z,
          )
          let d = Infinity
          for (const m of meshes) d = Math.min(d, m.raycastFirst(ray, THREE.DoubleSide)?.distance ?? Infinity)
          if (d < 0.595) hidden++
          else if (d > 0.72) loose++
        }
      expect(hidden / wide / high, `something stands before the sign at ${s.at.join()}`).toBeLessThan(0.025)
      expect(loose, `no wall behind the sign at ${s.at.join()}`).toBe(0)
    }
  })
  it('keeps the wreck and everything else out there out of the way of whoever climbs in', () => {
    const above = drawn(n => /outside|above/.test(n)),
      still = new THREE.Matrix4(),
      box = new THREE.Box3(),
      at = new THREE.Vector3()
    expect(above.length).toBeGreaterThan(0)
    for (const w of world.windows)
      for (let k = 0; k <= 1; k += 0.02) {
        at.lerpVectors(w.outside, w.position, k)
        if (Math.hypot(at.x - w.position.x, at.z - w.position.z) < 1.1) break
        at.y = w.open ? Math.max(at.y, world.windows.at(-1)!.outside.y) : outsideGround(at.x, at.z)
        box.min.set(at.x - 0.45, at.y + 0.5, at.z - 0.45)
        box.max.set(at.x + 0.45, at.y + 1.8, at.z + 0.45)
        expect(
          above.some(m => m.intersectsBox(box, still)),
          `${w.id} at ${told(at, 1)}`,
        ).toBe(false)
      }
  })
  it('has three ways for the camera, free on all sides, that show nothing unfinished and end in the eyes of the player', () => {
    const shots = world.shots!,
      col = createCollider(),
      meshes = named(info.meshes)
    expect(shots.map(s => s.id)).toEqual(['sea', 'windows', 'floor'])
    const last = shots[2],
      start = world.start,
      ahead = last.look.clone().sub(last.to)
    expect(last.to.distanceTo(start.position.clone().setY(start.position.y + 1.65))).toBeLessThan(1e-6)
    expect(ahead.normalize().distanceTo(facing(start.yaw))).toBeLessThan(1e-6)
    const at = new THREE.Vector3(),
      near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 },
      eye = new THREE.PerspectiveCamera(60, 1.6, 0.05, 200),
      ray = new THREE.Ray(),
      p = new THREE.Vector3(),
      bad: string[] = []
    const NEAR = 0.5,
      lineTo = (x: number, y0: number, y1: number, z: number) =>
        Math.hypot(at.x - x, at.z - z, at.y - Math.max(y0, Math.min(y1, at.y)))
    for (const s of shots)
      for (let k = 0; k <= 1.0001; k += 0.02) {
        at.lerpVectors(s.from, s.to, k)
        const say = (what: string) => bad.push(`${s.id} ${k.toFixed(2)}: ${what}`)
        for (const m of meshes) if (m.bvh.closestPointToPoint(at, near, 0, NEAR)) say(`${m.name} ${told(near.point)}`)
        for (const l of LAMPS) if (at.distanceTo(p.set(...l.at)) < NEAR + 0.3) say(l.id)
        for (const [, x, y, z, long] of CHAINS) if (lineTo(x, y - long, y, z) < NEAR + 0.1) say(`chain ${x} ${z}`)
        if (col.overlap(at.x, at.y - NEAR, at.z, NEAR, NEAR * 2) > 0) say('a wall of ray')
        if (at.y < WATER.high + 1) say('the sea')
        if (s.id === 'floor') continue
        eye.position.copy(at)
        eye.fov = s.fov
        eye.lookAt(s.look)
        eye.updateProjectionMatrix()
        eye.updateMatrixWorld()
        for (let i = 0; i < 24; i++)
          for (let j = 0; j < 15; j++) {
            ray.origin.copy(at)
            ray.direction.copy(
              p
                .set((i + 0.5) / 12 - 1, (j + 0.5) / 7.5 - 1, 0.5)
                .unproject(eye)
                .sub(at)
                .normalize(),
            )
            let far = Infinity,
              back = '',
              name = ''
            for (const m of meshes) {
              const h = m.bvh.raycastFirst(ray, THREE.DoubleSide, 0, far)
              if (h && h.distance < far) {
                far = h.distance
                name = m.name
                back = !/outside|above/.test(m.name) && h.face!.normal.dot(ray.direction) > 0 ? m.name : ''
              }
            }
            if (back && back !== 'glass' && !meshes.some(m => m.bvh.raycastFirst(ray, THREE.FrontSide, 0, far + 0.03)))
              say(`the back of ${back} at ${told(ray.at(far, p))}`)
            if (name === 'outside' && ray.at(far, p).y < WATER.calm - 1 && ray.direction.y > -0.02)
              say(`under the sea at ${told(p)}`)
          }
      }
    expect(bad.slice(0, 12)).toEqual([])
  })
  it('names every corner with two bytes where that is enough, and none that is not there', () => {
    expect(info.meshes.some(m => m.short) && info.meshes.some(m => !m.short)).toBe(true)
    for (const m of info.meshes) {
      expect(m.short, m.name).toBe(m.vertices < 65536)
      expect(
        indices(m).reduce((a, b) => Math.max(a, b), 0),
        m.name,
      ).toBe(m.vertices - 1)
    }
  })
  it('fits the budget', () => {
    const at = (f: string) => new URL('../../public/world/' + f, import.meta.url)
    const size = (readdirSync(at(''), { recursive: true }) as string[]).reduce((n, f) => {
      const s = statSync(at(f))
      if (!s.isFile() || f.startsWith('phone')) return n
      return n + (f.endsWith('.bin') ? gzipSync(readFileSync(at(f)), { level: 9 }).length : s.size)
    }, 0)
    const row = Number(
      /\| World[^|]*\|\s*([\d.]+)/.exec(readFileSync(new URL('../../docs/DESIGN.md', import.meta.url), 'utf8'))![1],
    )
    expect(row).toBeLessThan(25)
    expect(size / 1e6).toBeLessThan(row)
    expect(info.meshes.reduce((n, m) => n + m.triangles, 0)).toBeLessThan(650000)
    expect(info.meshes.length).toBeLessThan(40)
  })
})
