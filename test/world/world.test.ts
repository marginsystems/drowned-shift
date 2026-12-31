import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, World } from '../../src/contract.ts'
import { createWorld } from '../../src/world/index.ts'
import { createCollider } from '../../src/world/collide.ts'
import { BUILDING, DOORS, CRADLE, HIGH, LAMPS, LOCKER, PROPS, SHORE, SIGNALS, SOLIDS, SIGNS, SLIP, WATER, WINDOW, WINDOWS, ZONES, floorAt, outsideGround } from '../../src/world/layout.ts'
import { SIDES } from '../../src/world/glow.ts'
import { mirrored } from '../../src/world/mirror.ts'
import { createNav } from '../../src/world/nav.ts'
import { createSight, slice, type Part } from '../../src/world/sight.ts'
import { ASIDE, REST } from '../../src/world/signals.ts'
import { CHAINS } from '../../src/world/life.ts'
import { LIT, STACKS } from '../../src/world/night.ts'

const RADIUS = 0.32, TALL = 1.8
const down = new THREE.Vector3(0, -1, 0)
let world: World
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const facing = (yaw: number) => new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
/** How far a body is pushed when it stands still here. */
function pushed(p: THREE.Vector3, radius = RADIUS) { const q = p.clone(); for (let i = 0; i < 4; i++) world.move(q, new THREE.Vector3(1e-4, -0.01, 0), radius, TALL); return Math.hypot(q.x - p.x, q.z - p.z) }
const length = (way: THREE.Vector3[]) => way.slice(1).reduce((s, p, i) => s + p.distanceTo(way[i]!), 0)

beforeAll(() => { world = createWorld({ scene: new THREE.Scene() } as unknown as Ctx) })
beforeEach(() => world.reset())
const openAll = () => { for (const d of world.doors) world.setDoor(d.id, true) }

/** Where somebody stands to use each spot. */
function stands(): { id: string; at: THREE.Vector3 }[] {
  const front = (s: { id: string; position: THREE.Vector3; yaw: number }, by: number) => ({ id: s.id, at: s.position.clone().addScaledVector(facing(s.yaw), by) })
  return [
    { id: 'start', at: world.start.position.clone() },
    ...world.windows.filter(w => w.id !== 'slip').flatMap(w => [front(w, 0.6), { id: w.id + ' inside', at: w.inside.clone() }]), { id: 'slip inside', at: world.windows.at(-1)!.inside.clone() },
    ...world.wallWeapons.map(w => front(w, 0.6)), ...world.perks.map(p => front(p, LOCKER.d / 2 + 0.5)), ...world.crates.map(c => front(c, CRADLE.d / 2 + 0.5)),
    ...world.doors.flatMap(d => [front(d, 0.9), front(d, -0.9)]),
  ]
}

/** The tank is round, so the corners of its box are free. */
const inside = (q: typeof PROPS[number], p: THREE.Vector3) => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && (q.look !== 'tank' || Math.hypot(p.x - (q.x0 + q.x1) / 2, p.z - (q.z0 + q.z1) / 2) < (q.x1 - q.x0) / 2)

describe('places', () => {
  it('has everything the design asks for, with ids that stay', () => {
    expect(world.windows.map(w => w.id)).toEqual(['window-packing-1', 'window-packing-2', 'window-packing-3', 'window-cold-1', 'window-cold-2', 'window-boiler-1', 'window-boiler-2', 'window-slipway-1', 'window-slipway-2', 'window-slipway-3', 'slip'])
    expect(world.doors.map(d => d.id)).toEqual(['freezer-door', 'dock-shutter', 'boiler-shutter', 'net-gate'])
    expect(world.wallWeapons.map(w => w.id)).toEqual(['wall-lever', 'wall-pump', 'wall-machete', 'wall-cleaver', 'wall-smg', 'wall-carbine', 'wall-lmg', 'wall-saw'])
    expect(world.perks.map(p => p.id)).toEqual(['tin-secondwind', 'tin-quickhands', 'tin-ironbelly', 'tin-sealegs'])
    expect(world.crates.map(c => c.id)).toEqual(['crane-dock', 'crane-cold', 'crane-boiler'])
    expect(world.zones.map(z => z.id)).toEqual(['packing', 'cold', 'boiler', 'slipway'])
  })
  it('puts every spot on the floor of its own zone', () => {
    for (const s of [world.start, ...world.windows, ...world.doors, ...world.wallWeapons, ...world.perks, ...world.crates]) {
      expect(world.zoneAt(s.position.clone().addScaledVector(facing(s.yaw), 0.3)), s.id).toBe(s.zone)
      const eye = s.position.clone().addScaledVector(facing(s.yaw), 0.05).setY(s.position.y + 0.3), hit = world.ray(eye, down, 1)
      expect(hit, s.id).not.toBeNull(); expect(hit!.point.y, s.id).toBeCloseTo(s.position.y, 1)
    }
  })
  it('has room for a player at every spot, and a way from the start to each', () => {
    openAll()
    for (const s of stands()) {
      expect(pushed(s.at), s.id).toBeLessThan(0.02)
      const way = world.path(world.start.position, s.at)
      expect(way.length, s.id).toBeGreaterThan(1); expect(way.at(-1)!.distanceTo(s.at), s.id).toBeLessThan(0.05)
    }
  })
  it('puts the cleaver within a short walk of the start with all doors closed', () => {
    const rack = world.wallWeapons.find(w => w.id === 'wall-cleaver')!
    expect(rack).toMatchObject({ weapon: 'cleaver', zone: world.start.zone })
    const stand = rack.position.clone().addScaledVector(facing(rack.yaw), 1.2)
    const way = world.path(world.start.position, stand)
    expect(way.at(-1)!.distanceTo(stand)).toBeLessThan(0.05)
    expect(length(way)).toBeLessThan(3)
    const eye = stand.clone().setY(1.65), board = rack.position.clone().setY(1.44)
    expect(world.ray(eye, board.clone().sub(eye).normalize(), board.distanceTo(eye) - 0.05)).toBeNull()
  })
  it('shows head and shoulders of whoever stands at a window', () => {
    for (const w of world.windows) {
      if (w.id === 'slip') continue
      const out = w.outside.clone().sub(w.position).setY(0).normalize()
      for (const far of [0.7, 1.4]) {
        const at = w.position.clone().addScaledVector(out, far), ground = outsideGround(at.x, at.z)
        expect(ground + 1.45, w.id + ' shoulders').toBeGreaterThan(w.sill + 0.25); expect(ground + 1.8, w.id + ' head').toBeLessThan(WINDOW.top)
      }
    }
  })
  it('has windows that open to the ground outside, which rises out of the sea', () => {
    for (const w of world.windows) {
      expect(w.outside.y, w.id).toBeCloseTo(outsideGround(w.outside.x, w.outside.z), 1)
      if (w.id === 'slip') continue
      const from = w.position.clone().addScaledVector(facing(w.yaw), 1).setY(1.7), dir = w.outside.clone().setY(1.7).sub(from)
      expect(world.ray(from, dir, dir.length()), w.id).toBeNull()
      expect(world.path(w.outside, world.start.position), w.id).toEqual([])
    }
  })
  // The glazed windows let the moon in and nobody else: they must not pass for one of those above.
  it('has high windows that are shut and out of reach', () => {
    for (const h of HIGH) {
      const name = `${h.axis} ${h.at}`, y = (h.y0 + h.y1) / 2, inward = -Math.sign(h.wall)
      const point = (far: number, up: number) => h.axis === 'x' ? new THREE.Vector3(h.at, up, h.wall + inward * far) : new THREE.Vector3(h.wall + inward * far, up, h.at)
      const floor = floorAt(point(1, 0).x, point(1, 0).z, y)
      expect(floor, name).not.toBeNull(); expect(h.y0 - floor!.y, name + ' above the floor').toBeGreaterThan(3)
      const hit = world.ray(point(1, y), point(-1, y).sub(point(1, y)), 2)
      expect(hit, name + ' lets shots out').not.toBeNull()
      expect(world.windows.some(w => w.position.distanceTo(point(0, 0)) < 1 && w.sill > 2.4), name).toBe(false)
    }
  })
})

describe('ways', () => {
  it('leads to every gap a person fits in, so that no place is safe', () => {
    openAll()
    const col = createCollider(), from = world.start.position, STEP = 0.1, seen = new Set<string>(), gaps: THREE.Vector3[] = []
    for (const d of world.doors) col.setDoor(d.id, true)
    const todo: [number, number, number][] = [[Math.round(from.x / STEP), Math.round(from.z / STEP), from.y]]
    while (todo.length) {
      const [i, j, y] = todo.pop()!
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = (i + a) * STEP, z = (j + b) * STEP, h = floorAt(x, z, y + 0.36)?.y, key = `${i + a},${j + b},${Math.round((h ?? 0) * 5)}`
        if (h === undefined || h < y - 0.36 || h < -1.2 || seen.has(key)) continue
        seen.add(key)
        if (col.overlap(x, h, z, RADIUS, TALL) > 0.01) continue
        todo.push([i + a, j + b, h]); if (col.overlap(x, h, z, 0.42, TALL) > 0) gaps.push(new THREE.Vector3(x, h, z))
      }
    }
    expect(gaps.length).toBeGreaterThan(5000)
    expect(gaps.filter(p => !world.path(from, p).length).map(p => p.toArray().map(n => n.toFixed(1)).join())).toEqual([])
  })
  it('joins every zone with every other when the doors are open', () => {
    openAll()
    const inside = world.windows.map(w => w.inside)
    for (const a of inside) for (const b of inside) expect(world.path(a, b).length).toBeGreaterThan(a === b ? 0 : 1)
  })
  it('has a way round over the gantry, as long one way as the other', () => {
    openAll()
    const [freezer, dock] = [world.doors[0]!, world.doors[1]!], a = freezer.position.clone().setZ(3), b = dock.position.clone().setX(4)
    world.setDoor('dock-shutter', false); const over = world.path(b, a)
    expect(Math.max(...over.map(p => p.y))).toBeCloseTo(3.2, 1); expect(length(over)).toBeGreaterThan(50); expect(Math.abs(length(world.path(a, b)) - length(over))).toBeLessThan(2)
    world.setDoor('dock-shutter', true); world.setDoor('net-gate', false)
    expect(Math.max(...world.path(b, a).map(p => p.y))).toBeLessThan(0.1)
  })
  it('never goes through a closed door', () => {
    const at = { packing: world.start.position, cold: new THREE.Vector3(-13, 0, 9.7), boiler: new THREE.Vector3(10.6, 0, 15), slipway: new THREE.Vector3(12, 0, 1.6) } as Record<string, THREE.Vector3>
    for (let mask = 0; mask < 16; mask++) {
      world.doors.forEach((d, i) => world.setDoor(d.id, !!(mask & (1 << i))))
      const joined = new Set(['packing']); for (let i = 0; i < 4; i++) world.doors.forEach((d, k) => { if (mask & (1 << k) && d.joins.some(z => joined.has(z))) d.joins.forEach(z => joined.add(z)) })
      for (const [zone, p] of Object.entries(at)) {
        const way = world.path(at.packing!, p)
        expect(way.length > 0, `${mask} ${zone}`).toBe(joined.has(zone))
        for (let i = 1; i < way.length; i++) { const a = way[i - 1]!.clone().setY(way[i - 1]!.y + 1), dir = way[i]!.clone().setY(way[i]!.y + 1).sub(a); if (dir.length() > 0.01) expect(world.ray(a, dir, dir.length()), `${mask} ${zone} leg ${i}`).toBeNull() }
      }
    }
  })
  it('is found from right in front of a shut door, on both sides, and back', () => {
    const side = new THREE.Vector3(), push = new THREE.Vector3(), at = new THREE.Vector3(), start = world.start.position
    for (const d of world.doors) for (const k of [1, -1]) for (const off of [-0.6, 0, 0.6]) {
      openAll()
      // Pressed against the door, the way a player stands who wants it open.
      side.set(Math.sin(d.yaw), 0, Math.cos(d.yaw)); at.copy(d.position).addScaledVector(side, 1.1 * k).add(new THREE.Vector3(side.z, 0, -side.x).multiplyScalar(off))
      world.setDoor(d.id, false)
      for (let i = 0; i < 40; i++) world.move(at, push.copy(side).multiplyScalar(-0.05 * k).setY(-0.05), RADIUS, TALL)
      const name = `${d.id} ${k} ${off} at ${at.toArray().map(v => v.toFixed(2))}`
      expect(Math.abs(at.clone().sub(d.position).dot(side)), name).toBeLessThan(0.75)
      for (const way of [world.path(at, start), world.path(start, at)]) {
        expect(way.length, name).toBeGreaterThan(1)
        // No leg of it goes through the door.
        for (let i = 1; i < way.length; i++) { const a = way[i - 1]!.clone().setY(way[i - 1]!.y + 1), dir = way[i]!.clone().setY(way[i]!.y + 1).sub(a); if (dir.length() > 0.01) expect(world.ray(a, dir, dir.length()), `${name} leg ${i}`).toBeNull() }
      }
    }
    openAll()
  })
  it('can be walked: a body that follows it arrives', () => {
    openAll()
    const rand = rng(7), ends = stands(), p = new THREE.Vector3(), d = new THREE.Vector3()
    for (let n = 0; n < 150; n++) {
      const a = ends[Math.floor(rand() * ends.length)]!, b = ends[Math.floor(rand() * ends.length)]!, way = world.path(a.at, b.at)
      p.copy(a.at); let steps = 0
      for (const next of way) while (Math.hypot(next.x - p.x, next.z - p.z) > 0.15) {
        d.set(next.x - p.x, 0, next.z - p.z).setLength(0.05).setY(-0.02); world.move(p, d, RADIUS, TALL)
        if (++steps > 6000) throw new Error(`stuck from ${a.id} to ${b.id} at ${p.toArray().map(v => v.toFixed(2))}`)
      }
      expect(p.distanceTo(b.at)).toBeLessThan(0.3)
    }
  })
  it('walks out of the sea up the slip', () => {
    const slip = world.windows.at(-1)!, way = world.path(slip.outside, slip.inside), p = slip.outside.clone(), d = new THREE.Vector3()
    expect(way.length).toBeGreaterThan(1)
    for (let i = 0; i < 2000 && p.distanceTo(slip.inside) > 0.2; i++) { d.subVectors(slip.inside, p).setY(0).setLength(0.05).setY(-0.02); world.move(p, d, RADIUS, TALL) }
    expect(p.distanceTo(slip.inside)).toBeLessThan(0.3)
  })
  it('is cheap: 24 of them after a running player', () => {
    openAll()
    const from = world.windows.map(w => w.inside), to = new THREE.Vector3(), t0 = performance.now(), calls = 960
    for (let i = 0; i < calls; i++) { const k = i / calls; to.set(-11 + Math.sin(k * 20) * 9, 0, -1.2 + Math.cos(k * 20) * 1.2); world.path(from[i % from.length]!, to) }
    const each = (performance.now() - t0) / calls
    console.log(`path: ${each.toFixed(3)} ms each`)
    expect(each).toBeLessThan(2)
  })
})

describe('bodies', () => {
  it('never leaves the level in 10,000 random moves, walking, jumping, falling and thrown', () => {
    const rand = rng(1961), starts = stands().map(s => s.at), p = new THREE.Vector3(), d = new THREE.Vector3(), t0 = performance.now()
    let far = 0, moves = 0
    for (let run = 0; run < 100; run++) {
      if (run % 2) openAll(); else world.reset()
      p.copy(starts[run % starts.length]!)
      let yaw = rand() * 6.28, up = 0, feet = true
      const speed = run % 5 === 4 ? 6 : 0.02 + rand() * 0.5 // some are thrown metres in one step
      const seen = p.clone()
      for (let i = 0; i < 100; i++) {
        if (rand() < 0.06) yaw = rand() * 6.28
        up = feet && rand() < 0.1 ? 0.09 : up - 0.0045
        d.set(-Math.sin(yaw) * speed, up, -Math.cos(yaw) * speed)
        const m = world.move(p, d, RADIUS, TALL); feet = !!m.ground; if (feet) up = 0
        moves++
        const out = world.zoneAt(p) === null ? 'no zone' : p.y < -1.1 ? 'too low' : p.y > 6 ? 'too high' : p.x > SLIP.x0 && p.x < SLIP.x1 && p.z < SLIP.boom ? 'past the chain' : PROPS.find(q => q.y1 - q.y0 > 0.5 && inside(q, p) && p.y < 3.1)?.look ?? ''
        if (out) throw new Error(`${out}: run ${run} step ${i} at ${p.toArray()}`)
        far = Math.max(far, p.distanceTo(seen))
      }
    }
    console.log(`move: ${((performance.now() - t0) / moves).toFixed(4)} ms each`)
    expect(moves).toBe(10000); expect(far).toBeGreaterThan(5)
  }, 30000)
  it('does not walk through a closed door, and does through an open one', () => {
    for (const door of world.doors) for (const open of [false, true]) {
      world.setDoor(door.id, open)
      const n = facing(door.yaw), p = door.position.clone().addScaledVector(n, 1.2)
      for (let i = 0; i < 60; i++) world.move(p, n.clone().multiplyScalar(-0.07).setY(-0.02), RADIUS, TALL)
      expect(p.clone().sub(door.position).dot(n) < 0, `${door.id} ${open}`).toBe(open)
      const shot = world.ray(door.position.clone().addScaledVector(n, 1.2).setY(door.position.y + 1.2), n.clone().negate(), 2)
      expect(shot === null, `${door.id} ${open}`).toBe(open)
    }
  })
  it('climbs both stairs and comes down again without leaving the ground', () => {
    openAll()
    const way = world.path(new THREE.Vector3(10.6, 0, 15), new THREE.Vector3(12, 0, 1.6)), p = way[0]!.clone(), d = new THREE.Vector3()
    let top = 0, air = 0
    for (const next of way) {
      for (let i = 0; i < 900 && Math.hypot(next.x - p.x, next.z - p.z) > 0.1; i++) { d.set(next.x - p.x, 0, next.z - p.z).setLength(0.1).setY(-0.005); if (!world.move(p, d, RADIUS, TALL).ground) air++; top = Math.max(top, p.y) }
      expect(Math.hypot(next.x - p.x, next.z - p.z), `stopped short of ${next.toArray()}`).toBeLessThanOrEqual(0.1)
    }
    expect(top).toBeCloseTo(3.2, 1); expect(p.y).toBeCloseTo(0, 2); expect(air).toBe(0)
  })
  it('slides along a wall instead of stopping', () => {
    const p = new THREE.Vector3(-21, 0, -8)
    for (let i = 0; i < 40; i++) world.move(p, new THREE.Vector3(-0.07, -0.01, -0.07), RADIUS, TALL)
    expect(p.z).toBeLessThan(-10.5); expect(p.x).toBeCloseTo(-22 + RADIUS, 1)
  })
  it('stands in water when the tide is in', () => {
    const p = new THREE.Vector3(10, 0, -8), still = new THREE.Vector3(0, -0.02, 0); p.y = -0.4
    for (let i = 0; i < 30; i++) world.move(p, still, RADIUS, TALL)
    expect(world.move(p, still, RADIUS, TALL).ground).toBe('concrete')
    world.setTide(1); for (let i = 0; i < 60 * 16; i++) world.step(1 / 60)
    expect(world.move(p, still, RADIUS, TALL).ground).toBe('water')
    expect(world.ray(new THREE.Vector3(10, 1, -8), down, 5)!.surface).toBe('water')
  })
})

describe('what is drawn', () => {
  // The files of tools/world/build.py against layout.ts, so that nobody changes one and forgets the other.
  const file = readFileSync(new URL('../../public/world/cannery.bin', import.meta.url)), data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
  const head = new DataView(data).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head))) as { meshes: { name: string; props: boolean; vertices: number; triangles: number; short: boolean; index: number; p: number }[]; probes: { boxes: { zone: string; low: number[]; step: number[]; count: number[]; first: number }[]; width: number; height: number; depth: number; moon: number; lamps: number }; reach: { moon: number; lamps: number } }
  const drawn = (which: (name: string) => boolean) => info.meshes.filter(m => which(m.name)).map(treeOf)
  function positions(m: (typeof info.meshes)[number]): Float32Array { return new Float32Array(data, 4 + head + m.p, m.vertices * 3) }
  function indices(m: (typeof info.meshes)[number]): Uint32Array { return new Uint32Array(m.short ? new Uint16Array(data, 4 + head + m.index, m.triangles * 3) : new Uint32Array(data, 4 + head + m.index, m.triangles * 3)) }
  function treeOf(m: (typeof info.meshes)[number]): MeshBVH {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions(m), 3)); g.setIndex(new THREE.BufferAttribute(indices(m), 1))
    return new MeshBVH(g)
  }
  it('stands where the walls, the floors and the furniture are', () => {
    openAll()
    const all = drawn(n => !n.startsWith('door:')), random = rng(5), way = new THREE.Vector3(), near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
    const wrong: string[] = []
    let hits = 0
    for (let i = 0; i < 4000; i++) {
      const z = world.zones[i % 4]!, spots = stands().filter(s => world.zoneAt(s.at) === z.id), s = spots[Math.floor(random() * spots.length)]!
      way.set(random() * 2 - 1, random() * 1.2 - 0.6, random() * 2 - 1).normalize()
      const hit = world.ray(s.at.clone().setY(s.at.y + 1.5), way, 40); if (!hit || hit.surface === 'water') continue
      hits++
      if (!all.some(b => b.closestPointToPoint(hit.point, near, 0, 0.22))) wrong.push(`${hit.surface} ${hit.point.toArray().map(v => v.toFixed(2)).join(' ')}`)
    }
    expect(hits).toBeGreaterThan(3000)
    // Netting, coal and sacks bulge more than their boxes do.
    expect(wrong.length / hits, wrong.slice(0, 12).join(' | ')).toBeLessThan(0.02)
  })
  it('leaves the ways free: nobody walks through a thing that looks solid', () => {
    openAll()
    const all = drawn(n => !n.startsWith('door:') && n !== 'glass'), box = new THREE.Box3(), still = new THREE.Matrix4(), ids = stands(), wrong = new Set<string>()
    for (const a of ids) for (const b of ids.slice(0, 12)) for (const p of world.path(a.at, b.at)) {
      box.min.set(p.x - 0.12, p.y + 0.45, p.z - 0.12); box.max.set(p.x + 0.12, p.y + 1.65, p.z + 0.12)
      if (all.some(m => m.intersectsBox(box, still))) wrong.add(p.toArray().map(v => v.toFixed(2)).join(' '))
    }
    expect([...wrong]).toEqual([])
  })
  it('puts nothing in the way that does not stop anybody: what stands free has a box, or lies flat', () => {
    // Between shin and eye: what is lower one steps over. What hangs on a wall may stand out from it by a hand's breadth, for no body comes closer than that.
    const stops = SOLIDS.map(q => {
      const ends = q.tube ? [q.tube.from, q.tube.to] : q.corners ?? [], r = q.tube?.r ?? 0, low = (i: 0 | 1 | 2) => Math.min(...ends.map(c => c[i])) - r, high = (i: 0 | 1 | 2) => Math.max(...ends.map(c => c[i])) + r
      return { x0: low(0), x1: high(0), y0: low(1), y1: high(1), z0: low(2), z1: high(2) }
    }).filter(q => q.y1 > 0.06 && q.y0 < 1.9)
    const known: [what: string, zone: string, x0: number, x1: number, z0: number, z1: number, low: number, high: number][] = [
      ['pipes with valves before the south wall', 'boiler', 5.2, 5.6, 16.6, 17.4, 0, 1.9], ['the same', 'boiler', 11.6, 12, 16.6, 17.4, 0, 1.9], ['the same', 'boiler', 20.2, 20.6, 16.6, 17.4, 0, 1.9],
      ['a hose on the wall', 'packing', -22, -21.6, -10.9, -10.1, 1.2, 1.7], ['a hose on the wall', 'packing', 1.6, 2, -6, -5.2, 1.2, 1.7], ['the clock for the cards', 'packing', -10.5, -9.8, 0.6, 1, 1.1, 1.75],
      ['a net on the wall', 'slipway', 11.8, 12.4, 4.5, 5, 1.2, 1.7], ['what hangs over the cases', 'boiler', -3.6, -3.2, 8.5, 9.2, 1.2, 1.6], ['fish over the edge of a table', 'packing', -17.3, -7.3, -13.4, -4.4, 0.85, 1.05],
      ['floats on the wall', 'slipway', 2.4, 3, -12.6, -10.4, 1.8, 1.9], ['the ladder to the gantry', 'slipway', 2.4, 3, 3, 3.5, 0, 1.9],
      ['the slip, its rails, its chain and the bollards', 'slipway', 4.6, 15.5, -17, -7.4, 0, 1.9], ['the cable of the winch', 'slipway', 8.5, 11.5, -5.5, -1.5, 0, 0.4],
    ]
    const seen = new Set<string>(), wrong: string[] = [], at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    for (const m of info.meshes.filter(q => /^(packing|cold|boiler|slipway)$/.test(q.name))) {
      const p = positions(m), t = indices(m)
      for (let i = 0; i < t.length; i += 3) {
        a.fromArray(p, t[i]! * 3); b.fromArray(p, t[i + 1]! * 3); c.fromArray(p, t[i + 2]! * 3)
        for (const [u, v] of [[1, 0], [0, 1], [0, 0], [1 / 3, 1 / 3]] as const) {
          at.copy(c).multiplyScalar(1 - u - v).addScaledVector(a, u).addScaledVector(b, v)
          if (at.y < 0.2 || at.y > 1.9) continue
          const cell = `${m.name} ${at.x.toFixed(1)} ${at.z.toFixed(1)}`; if (seen.has(cell) || known.some(([, zone, x0, x1, z0, z1, low, high]) => zone === m.name && at.x > x0 && at.x < x1 && at.z > z0 && at.z < z1 && at.y > low && at.y < high)) continue
          if (!stops.some(q => at.x > q.x0 - 0.25 && at.x < q.x1 + 0.25 && at.z > q.z0 - 0.25 && at.z < q.z1 + 0.25)) { seen.add(cell); wrong.push(`${cell} at ${at.y.toFixed(2)}`) }
        }
      }
    }
    expect(wrong).toEqual([])
  })
  it('keeps the ways free round the tables of the packing hall, and the view over them', () => {
    // What lies on a table stays over it, and low enough to see who comes. A rag and a fish may hang over the edge by a hand's breadth. The clothes hang over the last table and nowhere else, clear of what lies there.
    const tables = PROPS.filter(q => q.look === 'table' && q.x1 < 2), clothes = tables.findIndex(q => q.x0 > -10 && q.z0 < -8), m = info.meshes.find(q => q.name === 'packing' && !q.props)!, scans = info.meshes.find(q => q.name === 'packing' && q.props)!
    expect(tables.length).toBe(4)
    const wrong: string[] = [], lies = [0, 0, 0, 0]; let hangs = 0
    for (const q of [m, scans]) {
      const p = positions(q)
      for (let i = 0; i < q.vertices; i++) {
        const x = p[i * 3]!, y = p[i * 3 + 1]!, z = p[i * 3 + 2]!, where = `${q.props ? 'a scan' : 'something'} at ${[x, y, z].map(v => v.toFixed(2))}`
        tables.forEach(({ x0, x1, y1, z0, z1 }, n) => {
          if (x < x0 - 0.45 || x > x1 + 0.45 || z < z0 - 0.45 || z > z1 + 0.45 || y < y1 + 0.025 || y > 2.6) return
          const out = Math.max(x0 - x, x - x1, z0 - z, z - z1), hung = n === clothes && y > y1 + 0.34
          if (hung) hangs++; else lies[n]!++
          if (out > (hung ? 0 : 0.12)) wrong.push(`${where} is ${out.toFixed(2)} outside table ${n}`); else if (!hung && y > y1 + 0.46) wrong.push(`${where} is too high over table ${n}`)
        })
      }
    }
    expect(wrong.slice(0, 12)).toEqual([]); for (const n of lies) expect(n).toBeGreaterThan(1000); expect(hangs).toBeGreaterThan(5000)
  })
  it('has splinters of glass in the frame of every low window, with a bright rim and dirt, and clear panes in the high ones', () => {
    const glass = info.meshes.filter(m => m.name === 'glass') as ((typeof info.meshes)[number] & { t: number })[]; expect(glass.length).toBe(1)
    const m = glass[0]!, p = positions(m), tint = new Uint8Array(data, 4 + head + m.t, m.vertices * 4), low = new Map(WINDOWS.filter(w => !w.open).map(w => [w.id, { n: 0, rim: 0, dirt: 0 }])); let high = 0
    for (let i = 0; i < m.vertices; i++) {
      const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!], rim = tint[i * 4]!, dirt = tint[i * 4 + 1]!; if (y > 2.6) { high++; if (rim || dirt) expect.fail(`a high pane has a rim or dirt at ${[x, y, z]}`); continue }
      const w = WINDOWS.find(w => !w.open && Math.hypot(w.at[0] - x, w.at[2] - z) < 1.2), where = `${[x, y, z].map(v => v.toFixed(2))}`; if (!w) expect.fail(`a splinter outside a window at ${where}`)
      const along = w.yaw % Math.PI ? z - w.at[2] : x - w.at[0]; expect(Math.abs(along), where).toBeLessThan(WINDOW.width / 2 + 0.02); expect(y, where).toBeGreaterThan(WINDOW.sill - 0.02); expect(y, where).toBeLessThan(WINDOW.top + 0.02)
      const q = low.get(w.id)!; q.n++; q.rim = Math.max(q.rim, rim); q.dirt = Math.max(q.dirt, dirt)
    }
    expect(high).toBeGreaterThan(100); for (const [id, q] of low) { expect(q.n, id).toBeGreaterThan(60); expect(q.rim, id).toBeGreaterThan(100); expect(q.dirt, id).toBeGreaterThan(200) }
  })
  it('has a light probe within reach of every place', () => {
    for (const s of stands()) {
      const zone = world.zoneAt(s.at), b = info.probes.boxes.find(q => q.zone === zone)!
      ;[s.at.x, s.at.y + 1, s.at.z].forEach((v, i) => { expect(v, s.id).toBeGreaterThan(b.low[i]! - 0.5); expect(v, s.id).toBeLessThan(b.low[i]! + b.step[i]! * b.count[i]! + 0.5) })
    }
  })
  /** How bright it is at a place, moon and lamps together, as the probes have it: the mean of all six ways. */
  const light = (zone: string, ...at: [number, number, number]) => lit(ASIDE, zone, ...at)
  const lit = (tide: number, zone: string, ...at: [number, number, number]) => {
    const { width, height, moon, lamps, boxes } = info.probes, b = boxes.find(q => q.zone === zone)!
    const [x, y, z] = at.map((v, i) => Math.max(0, Math.min(b.count[i]! - 1, Math.floor((v - b.low[i]!) / b.step[i]!)))) as [number, number, number], i = x + width * (z + height * (y + b.first))
    const of = (o: number) => { const v = new Uint16Array(data, 4 + head + o + i * 8, 3); return 0.2126 * THREE.DataUtils.fromHalfFloat(v[0]!) + 0.7152 * THREE.DataUtils.fromHalfFloat(v[1]!) + 0.0722 * THREE.DataUtils.fromHalfFloat(v[2]!) }
    // The lamps that move, at the least they give: what is left of them reaches a place in the last three numbers behind the two sets.
    const half = (width * height * info.probes.depth) / 2, f = (o: number, n: number) => THREE.DataUtils.fromHalfFloat(new Uint16Array(data, 4 + head + o + (i + half) * 8 + n * 2, 1)[0]!), lum = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
    const live = zone === 'packing' ? f(moon, 2) * tide * lum(SIGNALS.tide.color) : zone === 'slipway' ? 0.1 * (f(moon, 2) * lum(SIGNALS.red.color) + f(moon, 3) * lum(SIGNALS.green.color)) : 0
    return of(moon) + of(lamps) + live
  }
  it('packs the four probe slabs into one 3D texture within the WebGL 2 minimum size limit', () => {
    const { width, height, depth, moon, lamps, boxes } = info.probes
    expect(lamps - moon).toBe(width * height * depth * 4 * Uint16Array.BYTES_PER_ELEMENT)
    expect(Math.max(width, height, depth * 2)).toBeLessThanOrEqual(256)
    expect(depth % 2).toBe(0)
    for (const b of boxes) expect(b.first + b.count[1]!).toBeLessThanOrEqual(depth / 2)
  })
  it('lights every place well enough to see somebody there', () => {
    const { width, height, depth, moon, lamps } = info.probes
    for (const o of [moon, lamps]) { const all = new Uint16Array(data, 4 + head + o, width * height * depth * 4); expect(all.every(v => Number.isFinite(THREE.DataUtils.fromHalfFloat(v)))).toBe(true) }
    for (const s of stands()) expect(light(world.zoneAt(s.at)!, s.at.x, s.at.y + 1.2, s.at.z), s.id).toBeGreaterThan(0.004)
  })
  it('shows every door from both sides', () => {
    // 0.03 is the dock shutter in slack water, when the red lamp over it only glows: one still reads what is on it. While a tide runs its beam comes by every four seconds. Two sides had 0.02 once, and nobody found them.
    const dark = world.doors.flatMap(d => [1, -1].map(k => {
      const p = d.position.clone().add(new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw)).multiplyScalar(1.2 * k)), zone = world.zoneAt(p)!
      return { name: `${d.id} from ${zone}`, bright: lit(REST, zone, p.x, p.y + 1.6, p.z) }
    })).filter(q => q.bright < 0.03)
    expect(dark).toEqual([])
  })
  it('leaves the racks of the cold store in the dark, and somebody between them still to be seen', () => {
    // At the height of the eye over the whole room. With 0.59 for the brightest tenth you saw every corner from every corner.
    const all: number[] = []
    for (let x = -21.5; x < -4; x += 0.8) for (let z = 2; z < 17; z += 0.8) all.push(light('cold', x, 1.6, z))
    all.sort((a, b) => a - b)
    expect(all[Math.floor(all.length * 0.9)]!).toBeLessThan(0.45); expect(all[Math.floor(all.length * 0.1)]!).toBeGreaterThan(0.012)
  })
  it('has nothing one sees through, and no way for a look out of the rooms but through a window or the gate', () => {
    // From everywhere a body can stand, in every direction, all doors shut. The back of a surface is not drawn: what shows it first is a hole.
    const col = createCollider(), points = createNav(col).points().filter(p => p.z > -16.5), random = rng(11), ray = new THREE.Ray(), meshes = info.meshes.map((m, i) => ({ name: m.name, bvh: drawn(n => n === m.name)[info.meshes.slice(0, i).filter(q => q.name === m.name).length]! }))
    // These are open or made of many small parts: one looks into a tin, between the boards of a crate, at the end of a bolt. Seen one by one, none was wider than a hand.
    const open = PROPS.filter(p => ['tins', 'winch', 'things', 'boat', 'boiler', 'tank', 'table', 'fish-crates'].includes(p.look))
    const into = (p: THREE.Vector3) => open.some(q => p.x > q.x0 - 0.03 && p.x < q.x1 + 0.03 && p.z > q.z0 - 0.03 && p.z < q.z1 + 0.03 && p.y > q.y0 - 0.03 && p.y < q.y1 + 0.03) // the wall behind it, whose back is 0.4 m further, is not part of it
    const holes: string[] = [], small: string[] = [], out: string[] = [], roofs: string[] = [], looks = 40000, e = new THREE.Vector3()
    const opening = (x: number, y: number, z: number, room = 0.35) => (Math.abs(x - 10) < SLIP.x1 - 10 + room && z < -16 && y < SLIP.mouth + room)
      || HIGH.some(h => Math.abs((h.axis === 'x' ? x : z) - h.at) < h.w / 2 + room && Math.abs((h.axis === 'x' ? z : x) - h.wall) < 0.5 && y > h.y0 - room && y < h.y1 + room)
      || world.windows.some(w => Math.abs(x - w.position.x) < (Math.abs(Math.sin(w.yaw)) > 0.5 ? 0.5 : WINDOW.width / 2 + room) && Math.abs(z - w.position.z) < (Math.abs(Math.sin(w.yaw)) > 0.5 ? WINDOW.width / 2 + room : 0.5) && y > WINDOW.sill - room && y < WINDOW.top + room)
    for (let i = 0; i < looks; i++) {
      const p = points[Math.floor(random() * points.length)]!, u = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - u * u)
      ray.origin.set(p.x, p.y + (random() < 0.8 ? 1.65 : 1), p.z); ray.direction.set(r * Math.cos(a), u, r * Math.sin(a))
      let near = Infinity, name = '', back = false
      for (const m of meshes) { const h = m.bvh.raycastFirst(ray, THREE.DoubleSide, 0, near); if (h && h.distance < near) { near = h.distance; name = m.name; back = h.face!.normal.dot(ray.direction) > 0 } }
      const place = `${name} ${ray.at(Math.min(near, 99), e).toArray().map(v => v.toFixed(2))} from ${ray.origin.toArray().map(v => v.toFixed(2))}`
      if (name === 'above') roofs.push(place) // it is only drawn for an eye outside
      if (near === Infinity || name === 'outside') { // where the look meets the inside of the outer walls
        const d = ray.direction, o = ray.origin, t = Math.min(d.x < 0 ? (-22.1 - o.x) / d.x : (22.5 - o.x) / d.x, d.z < 0 ? (-17.1 - o.z) / d.z : (17.5 - o.z) / d.z, d.y > 0 ? (7.6 - o.y) / d.y : Infinity)
        ray.at(t, e); if (!opening(e.x, e.y, e.z)) out.push(`${e.toArray().map(v => v.toFixed(2))} from ${o.toArray().map(v => v.toFixed(2))}`)
      } else if (back && !meshes.some(m => { const h = m.bvh.raycastFirst(ray, THREE.FrontSide, 0, near + 0.03); return !!h })) (into(e) ? small : holes).push(place) // a thin sheet has its front right behind its back
    }
    expect(holes.length / looks, holes.slice(0, 12).join(' | ')).toBeLessThan(0.0002)
    expect(small.length / looks, small.slice(0, 12).join(' | ')).toBeLessThan(0.0004)
    expect(out.length / looks, out.slice(0, 12).join(' | ')).toBeLessThan(0.0003)
    expect(roofs).toEqual([])
  })
  it('hangs every sign on a wall, with nothing before the writing', () => {
    const meshes = drawn(() => true), ray = new THREE.Ray(), wide = 24, high = 12
    for (const s of SIGNS) {
      const x = Math.sin(s.yaw), z = Math.cos(s.yaw); let hidden = 0, loose = 0
      ray.direction.set(x, 0, z)
      for (let i = 0; i < wide; i++) for (let j = 0; j < high; j++) {
        const k = ((i + 0.5) / wide - 0.5) * s.w; ray.origin.set(s.at[0] + k * z - 0.6 * x, s.at[1] + ((j + 0.5) / high - 0.5) * s.w * 0.5 * (s.tall ?? 1), s.at[2] - k * x - 0.6 * z)
        let d = Infinity; for (const m of meshes) d = Math.min(d, m.raycastFirst(ray, THREE.DoubleSide)?.distance ?? Infinity)
        if (d < 0.595) hidden++; else if (d > 0.72) loose++
      }
      expect(hidden / wide / high, `something stands before the sign at ${s.at}`).toBeLessThan(0.025); expect(loose, `no wall behind the sign at ${s.at}`).toBe(0)
    }
  })
  it('leaves out no room that is in the picture or in a puddle, and takes away those behind the eye', () => {
    // Doors open, and every other time shut. What a look meets first has to belong to a room that would be drawn, in the part that would be.
    const points = createNav(createCollider()).points(), random = rng(5), ray = new THREE.Ray(), rooms = info.meshes.filter(m => !/door|glass/.test(m.name)).map(m => ({ name: m.name, bvh: treeOf(m) })), leaves = info.meshes.filter(m => m.name.startsWith('door:')).map(m => ({ name: m.name, bvh: treeOf(m) }))
    const shut = (id: string, from: string) => id === 'net-gate' || DOORS.find(d => d.id === id)!.zone !== from // as in look.ts, with nothing paid for
    /** The rooms one could ever see from here with the doors shut. */
    const beyond = (from: string) => { const all = new Set([from, 'outside']); for (let n = 0; n < 3; n++) for (const d of DOORS) for (const [a, b] of [d.joins, [d.joins[1], d.joins[0]]] as const) if (all.has(a) && shut(d.id, a)) all.add(b); return all }
    let meshes = rooms
    const eye = new THREE.PerspectiveCamera(78, 1.6, 0.05, 200), below = new THREE.PerspectiveCamera(), place = new THREE.Matrix4(), sight = createSight(), p = new THREE.Vector3(), missed: string[] = []
    const first = () => { let near = Infinity, name = ''; for (const m of meshes) { const h = m.bvh.raycastFirst(ray, THREE.FrontSide, 0, near); if (h && h.distance < near) { near = h.distance; name = m.name } } return { near, name } }
    const on = new THREE.Vector3(), holds = (part: Part | undefined, from: THREE.Camera, at: THREE.Vector3) => { if (!part) return false; on.copy(at).project(from); return on.x > part[0] - 0.04 && on.x < part[2] + 0.04 && on.y > part[1] - 0.04 && on.y < part[3] + 0.04 }
    let drawnRooms = 0, pictures = 0, behind = 0, kept = 0; const seen: string[] = []
    for (let i = 0; i < 2000; i++) {
      const at = points[Math.floor(random() * points.length)]!
      eye.position.set(at.x, at.y + 1.65, at.z); eye.rotation.set((random() - 0.6) * 1.2, random() * 6.3, 0, 'YXZ')
      if (i >= 1500) { // a camera on its own, from a hand above the floor to under the roof
        const zone = ZONES.find(z => z.id === world.zoneAt(eye.position)); if (!zone) continue
        eye.position.y = at.y > 1 ? at.y + 0.1 + random() * 2 : 0.1 + random() * (zone.ceiling - 0.4); eye.rotation.x = (random() - 0.5) * 2.4; eye.fov = 30 + random() * 60; eye.updateProjectionMatrix()
      }
      eye.updateMatrixWorld(); mirrored(eye, below, place)
      const through = i % 2 ? shut : () => true; meshes = i % 2 ? [...rooms, ...leaves] : rooms
      sight.look(below, through, true); const puddle = new Map([...sight.parts].map(([k, v]) => [k, [...v] as Part]))
      sight.look(eye, through)
      if (!(i % 2)) { pictures++; drawnRooms += [...sight.parts.keys()].filter(k => k !== 'outside').length } else {
        const here = world.zoneAt(eye.position); if (here && eye.position.z > -17) { const may = beyond(here); for (const k of [...puddle.keys(), ...sight.parts.keys()]) if (!may.has(k)) seen.push(`${k} from ${here}`); if (may.size < 5) kept++ }
      }
      for (let k = 0; k < 40; k++) {
        ray.origin.copy(eye.position); ray.direction.copy(p.set(random() * 2 - 1, random() * 2 - 1, 0.5).unproject(eye).sub(eye.position).normalize())
        const { near, name } = first(); if (!name) continue
        if (name.startsWith('door:')) { behind++; continue }
        if (!holds(sight.parts.get(name), eye, ray.at(near, p))) missed.push(`${name} from ${eye.position.toArray().map(v => v.toFixed(2))} to ${ray.at(near, p).toArray().map(v => v.toFixed(2))}`)
        ray.at(near, p); if (Math.abs(p.y) > 0.01 || ray.direction.y > 0) continue
        ray.origin.copy(p).addScaledVector(ray.direction, -0.02); ray.direction.y *= -1; const up = first() // a little before the floor, or at the foot of a wall it starts behind it
        if (up.name && !up.name.startsWith('door:') && !holds(puddle.get(up.name), below, ray.at(up.near, p))) missed.push(`in a puddle ${up.name} from ${eye.position.toArray().map(v => v.toFixed(2))}, ${p.toArray().map(v => v.toFixed(2))}`)
      }
    }
    expect(missed.length, missed.slice(0, 10).join(' | ')).toBe(0)
    expect(behind).toBeGreaterThan(500) // looks that a shut door stopped
    expect(kept).toBeGreaterThan(200); expect(seen).toEqual([]) // and no room behind it was drawn
    expect(drawnRooms / pictures).toBeLessThan(2.2) // it was all four before, with the doors open
  })
  it('shows an eye outside the building whatever is behind its windows and in the mouth of the slip, and no other room', () => {
    const random = rng(21), ray = new THREE.Ray(), meshes = info.meshes.filter(m => !/glass/.test(m.name)).map(m => ({ name: m.name, bvh: treeOf(m) }))
    const eye = new THREE.PerspectiveCamera(60, 1.6, 0.05, 200), sight = createSight(), p = new THREE.Vector3(), on = new THREE.Vector3(), missed: string[] = [], shut = (id: string, from: string) => id === 'net-gate' || DOORS.find(d => d.id === id)!.zone !== from
    let rooms = 0, pictures = 0, inside = 0, above = 0
    for (let i = 0; i < 900; i++) {
      const a = random() * Math.PI * 2, far = random() ** 2 * 26; let x = Math.cos(a) * 60, z = Math.sin(a) * 60 // round the outline, from an arm's length away to far out
      x = Math.max(BUILDING.x0 - 0.5 - far, Math.min(BUILDING.x1 + 0.5 + far, x)); z = Math.max(BUILDING.z0 - 0.5 - far, Math.min(BUILDING.z1 + 0.5 + far, z))
      eye.position.set(x, 0.2 + random() * 5, z); eye.lookAt((random() - 0.5) * 40, 1 + random() * 8, (random() - 0.5) * 30); eye.fov = 25 + random() * 60; eye.updateProjectionMatrix(); eye.updateMatrixWorld()
      sight.look(eye, shut); pictures++; rooms += sight.parts.size - 2; expect(sight.parts.has('outside') && sight.parts.has('above')).toBe(true)
      for (let k = 0; k < 60; k++) {
        ray.origin.copy(eye.position); ray.direction.copy(p.set(random() * 2 - 1, random() * 2 - 1, 0.5).unproject(eye).sub(eye.position).normalize())
        let near = Infinity, name = ''; for (const m of meshes) { const h = m.bvh.raycastFirst(ray, /outside|above/.test(m.name) ? THREE.DoubleSide : THREE.FrontSide, 0, near); if (h && h.distance < near) { near = h.distance; name = m.name } }
        if (!name || name.startsWith('door:')) continue
        if (name === 'above') above++; else if (name !== 'outside') inside++
        const part = sight.parts.get(name); on.copy(ray.at(near, p)).project(eye)
        if (!part || on.x < part[0] - 0.02 || on.x > part[2] + 0.02 || on.y < part[1] - 0.02 || on.y > part[3] + 0.02) missed.push(`${name} from ${eye.position.toArray().map(v => v.toFixed(2))} to ${p.toArray().map(v => v.toFixed(2))}`)
      }
    }
    expect(missed.length, missed.slice(0, 10).join(' | ')).toBe(0)
    expect(inside).toBeGreaterThan(1500); expect(above).toBeGreaterThan(1500); expect(rooms / pictures).toBeLessThan(2)
  })
  it('keeps the wreck and everything else out there out of the way of whoever climbs in', () => {
    const above = drawn(n => /outside|above/.test(n)), still = new THREE.Matrix4(), box = new THREE.Box3(), at = new THREE.Vector3()
    expect(above.length).toBeGreaterThan(0)
    for (const w of world.windows) for (let k = 0; k <= 1; k += 0.02) {
      at.lerpVectors(w.outside, w.position, k); if (Math.hypot(at.x - w.position.x, at.z - w.position.z) < 1.1) break // from here on it is in the opening
      at.y = w.open ? Math.max(at.y, world.windows.at(-1)!.outside.y) : outsideGround(at.x, at.z)
      box.min.set(at.x - 0.45, at.y + 0.5, at.z - 0.45); box.max.set(at.x + 0.45, at.y + 1.8, at.z + 0.45)
      expect(above.some(m => m.intersectsBox(box, still)), `${w.id} at ${at.toArray().map(v => v.toFixed(1))}`).toBe(false)
    }
  })
  it('has three ways for the camera, free on all sides, that show nothing unfinished and end in the eyes of the player', () => {
    const shots = world.shots!, col = createCollider(), meshes = info.meshes.map((m, i) => ({ name: m.name, bvh: drawn(n => n === m.name)[info.meshes.slice(0, i).filter(q => q.name === m.name).length]! }))
    expect(shots.map(s => s.id)).toEqual(['sea', 'windows', 'floor'])
    const last = shots[2]!, start = world.start, ahead = last.look.clone().sub(last.to)
    expect(last.to.distanceTo(start.position.clone().setY(start.position.y + 1.65))).toBeLessThan(1e-6) // eyeTall in src/player/tune.ts
    expect(ahead.normalize().distanceTo(facing(start.yaw))).toBeLessThan(1e-6)
    const at = new THREE.Vector3(), near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, eye = new THREE.PerspectiveCamera(60, 1.6, 0.05, 200), ray = new THREE.Ray(), p = new THREE.Vector3(), bad: string[] = []
    const NEAR = 0.5, lineTo = (x: number, y0: number, y1: number, z: number) => Math.hypot(at.x - x, at.z - z, at.y - Math.max(y0, Math.min(y1, at.y)))
    for (const s of shots) for (let k = 0; k <= 1.0001; k += 0.02) {
      at.lerpVectors(s.from, s.to, k); const say = (what: string) => bad.push(`${s.id} ${k.toFixed(2)}: ${what}`)
      for (const m of meshes) if (m.bvh.closestPointToPoint(at, near, 0, NEAR)) say(`${m.name} ${near.point.toArray().map(v => v.toFixed(2))}`)
      for (const l of LAMPS) if (at.distanceTo(p.set(...l.at)) < NEAR + 0.3) say(l.id)
      for (const [, x, y, z, long] of CHAINS) if (lineTo(x, y - long, y, z) < NEAR + 0.1) say(`chain ${x} ${z}`)
      if (col.overlap(at.x, at.y - NEAR, at.z, NEAR, NEAR * 2) > 0) say('a wall of ray')
      if (at.y < WATER.high + 1) say('the sea') // as high as a wave
      if (s.id === 'floor') continue
      // What a look meets is the front of something, or the sea, or the sky.
      eye.position.copy(at); eye.fov = s.fov; eye.lookAt(s.look); eye.updateProjectionMatrix(); eye.updateMatrixWorld()
      for (let i = 0; i < 24; i++) for (let j = 0; j < 15; j++) {
        ray.origin.copy(at); ray.direction.copy(p.set((i + 0.5) / 12 - 1, (j + 0.5) / 7.5 - 1, 0.5).unproject(eye).sub(at).normalize())
        let far = Infinity, back = '', name = ''; for (const m of meshes) { const h = m.bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); if (h && h.distance < far) { far = h.distance; name = m.name; back = !/outside|above/.test(m.name) && h.face!.normal.dot(ray.direction) > 0 ? m.name : '' } }
        if (back && back !== 'glass' && !meshes.some(m => m.bvh.raycastFirst(ray, THREE.FrontSide, 0, far + 0.03))) say(`the back of ${back} at ${ray.at(far, p).toArray().map(v => v.toFixed(2))}`)
        if (name === 'outside' && ray.at(far, p).y < WATER.calm - 1 && ray.direction.y > -0.02) say(`under the sea at ${p.toArray().map(v => v.toFixed(2))}`)
      }
    }
    expect(bad.slice(0, 12)).toEqual([])
  })
  it('has light in every window that is one, and smoke where the stacks end', () => {
    const above = drawn(n => n === 'above'), outer = drawn(n => n === 'outside'), ray = new THREE.Ray(), near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
    expect(LIT.length).toBe(world.windows.length + HIGH.length) // the mouth of the slip is the window that is open
    for (const o of LIT) { // free in the middle, and the wall a little beside it
      const hit = (along: number, up: number) => { ray.origin.set(o.at[0] + o.out[0] * 0.3 - o.out[1] * along, o.at[1] + up, o.at[2] + o.out[1] * 0.3 + o.out[0] * along); ray.direction.set(-o.out[0], 0, -o.out[1]); return Math.min(...outer.map(m => m.raycastFirst(ray, THREE.DoubleSide)?.distance ?? Infinity)) }
      expect(world.zoneAt(new THREE.Vector3(o.at[0] - o.out[0], 1, o.at[2] - o.out[1])), `${o.at}`).toBe(o.zone)
      expect(Math.min(hit(-o.w - 0.35, 0), hit(o.w + 0.35, 0)), `the wall beside ${o.at}`).toBeLessThan(0.45)
      expect(Math.min(hit(-o.w * 0.3, 0.05), hit(o.w * 0.3, 0.05)), `the opening at ${o.at}`).toBeGreaterThan(0.5)
    }
    for (const [x, y, z] of STACKS) {
      expect(above.some(m => m.closestPointToPoint(new THREE.Vector3(x, y, z), near, 0, 0.6)), `stack ${x}`).toBe(true)
      expect(above.some(m => m.closestPointToPoint(new THREE.Vector3(x, y + 1.5, z), near, 0, 0.6)), `over stack ${x}`).toBe(false)
    }
    expect(SHORE.flat).toBeGreaterThan(1.6 - 1e-9) // what falls out of a window lies on the flat of it
  })
  it('draws every triangle that is in view, and few that are not', () => {
    const points = createNav(createCollider()).points(), random = rng(9), eye = new THREE.PerspectiveCamera(78, 1.6, 0.05, 200), sight = createSight(), range: [number, number] = [0, 0], m = new THREE.Matrix4(), p = new THREE.Vector4()
    const lists = info.meshes.filter(q => !/door|glass/.test(q.name)).flatMap(q => ([0, 2] as const).map(axis => {
      const at = positions(q), old = indices(q), list = old.slice(), slices = slice(at, list, axis), sum = (l: Uint32Array) => l.reduce((n, v) => n + v, 0)
      expect(slices.reduce((n, v) => n + v.count, 0)).toBe(old.length); expect(sum(list)).toBe(sum(old)) // none lost, none twice
      return { room: q.name, at, list, slices }
    }))
    let left = 0, all = 0; const missed: string[] = []
    for (let i = 0; i < 300; i++) {
      const at = points[Math.floor(random() * points.length)]!
      eye.position.set(at.x, at.y + 1.65, at.z); eye.rotation.set((random() - 0.6) * 1.2, random() * 6.3, 0, 'YXZ'); eye.updateMatrixWorld(); m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
      sight.look(eye, () => true)
      for (const l of lists) {
        const part = sight.parts.get(l.room); all += l.list.length; if (!part) continue
        sight.range(l.slices, part, range); left += range[1] - range[0]
        for (let t = i % 111; t < l.list.length; t += 111) {
          const v = l.list[t]! * 3; p.set(l.at[v]!, l.at[v + 1]!, l.at[v + 2]!, 1).applyMatrix4(m); if (p.w < 0.05) continue
          const x = p.x / p.w, y = p.y / p.w; if (x > part[0] && x < part[2] && y > part[1] && y < part[3] && (t < range[0] || t >= range[1])) missed.push(`${l.room} ${t}`)
        }
      }
    }
    expect(missed.length, missed.slice(0, 5).join(' | ')).toBe(0)
    expect(left / all).toBeLessThan(0.4)
  })
  it('knows how far away the nearest opening is through which one sees a room', () => {
    const eye = new THREE.PerspectiveCamera(78, 1.6, 0.05, 200), sight = createSight(), dock = DOORS.find(d => d.id === 'dock-shutter')!, [x, , z] = dock.at
    const look = (away: number) => { eye.position.set(x - away, 1.65, z); eye.lookAt(x, 1.65, z); eye.updateMatrixWorld(true); sight.look(eye, () => true); return sight.near }
    expect(look(12).get('packing')).toBe(0); expect(look(12).get('slipway')).toBeGreaterThan(11); expect(look(12).get('slipway')).toBeLessThan(12)
    expect(look(3).get('slipway')).toBeLessThan(3); expect(look(3).get('slipway')).toBeGreaterThan(2)
  })
  it('leaves nothing out that a side of a coloured lamp sees within its reach', () => {
    const eye = new THREE.PerspectiveCamera(90, 1, 0.22, 60), sight = createSight(), range: [number, number] = [0, 0], m = new THREE.Matrix4(), p = new THREE.Vector4(), v = new THREE.Vector3()
    const lists = info.meshes.filter(q => !/door|glass/.test(q.name)).flatMap(q => ([0, 2] as const).map(axis => { const at = positions(q), list = indices(q).slice(); return { room: q.name, at, list, slices: slice(at, list, axis) } }))
    let left = 0, all = 0; const missed: string[] = []
    for (const [at, reach] of [[SIGNALS.tide.at, 9], [SIGNALS.red.at, 15], [SIGNALS.green.at, 14]] as const) for (const [f, up] of SIDES) {
      eye.position.set(...at); eye.up.copy(up); eye.lookAt(v.set(...at).add(f)); eye.far = reach; eye.updateProjectionMatrix(); eye.updateMatrixWorld(true); m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
      sight.look(eye, () => true, false, reach)
      for (const l of lists) {
        const part = sight.parts.get(l.room); all += l.list.length; if (!part) continue
        sight.range(l.slices, part, range); left += range[1] - range[0]
        for (let t = 0; t < l.list.length; t += 37) {
          const c = l.list[t]! * 3; v.set(l.at[c]!, l.at[c + 1]!, l.at[c + 2]!); if (v.distanceTo(eye.position) > reach) continue
          p.set(v.x, v.y, v.z, 1).applyMatrix4(m); if (p.w < 0.22) continue
          const x = p.x / p.w, y = p.y / p.w; if (x > part[0] && x < part[2] && y > part[1] && y < part[3] && (t < range[0] || t >= range[1])) missed.push(`${l.room} ${t}`)
        }
      }
    }
    expect(missed.length, missed.slice(0, 5).join(' | ')).toBe(0)
    expect(left / all).toBeLessThan(0.3)
  })
  it('names every corner with two bytes where that is enough, and none that is not there', () => {
    expect(info.meshes.some(m => m.short) && info.meshes.some(m => !m.short)).toBe(true)
    for (const m of info.meshes) { expect(m.short, m.name).toBe(m.vertices < 65536); expect(indices(m).reduce((a, b) => Math.max(a, b), 0), m.name).toBe(m.vertices - 1) }
  })
  it('fits the budget', () => {
    // As it is sent: vite.config.ts packs what ends in .bin. The limit is the one in the table of docs/DESIGN.md.
    const at = (f: string) => new URL('../../public/world/' + f, import.meta.url)
    const size = (readdirSync(at(''), { recursive: true }) as string[]).reduce((n, f) => {
      const s = statSync(at(f)); if (!s.isFile()) return n
      return n + (f.endsWith('.bin') ? gzipSync(readFileSync(at(f)), { level: 9 }).length : s.size)
    }, 0)
    const row = Number(/\| World[^|]*\|\s*([\d.]+)/.exec(readFileSync(new URL('../../docs/DESIGN.md', import.meta.url), 'utf8'))![1])
    expect(row).toBeLessThan(25); expect(size / 1e6).toBeLessThan(row)
    expect(info.meshes.reduce((n, m) => n + m.triangles, 0)).toBeLessThan(650000); expect(info.meshes.length).toBeLessThan(40)
  })
})
