import { CRANE, crateWay, flap, hookWay } from '../../src/stations/crane.ts'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { MAX_BOARDS, STEP, type DoorSpot, type PerkId, type PickupId } from '../../src/contract.ts'
import { BOARDS } from '../../src/stations/boards.ts'
import { freeAt, kindOf, PLATE } from '../../src/stations/doors.ts'
import { HAMMER, swing } from '../../src/stations/hands.ts'
import { EAT } from '../../src/stations/lockers.ts'
import { createStations } from '../../src/stations/index.ts'
import { HIGH, Sheet, type Rect } from '../../src/stations/materials.ts'
import { crust } from '../../src/stations/rime.ts'
import { readShapes } from '../../src/stations/sculpt.ts'
import { order, TOOLS } from '../../src/stations/tools.ts'
import { WALL } from '../../src/stations/wall.ts'
import { createFake, HALL, type Fake } from './fake.ts'

function build(o?: Parameters<typeof createFake>[0]) { const fake = createFake(o), stations = createStations(fake.ctx); fake.ctx.stations = stations; return { fake, stations } }
let hall: ReturnType<typeof build> | null = null
/** A new run. Modelling the hall takes longer than most tests, so they share one, as all runs of the game do: whatever reset leaves behind shows up in the next test. */
function start(o?: Parameters<typeof createFake>[0]) {
  const { fake, stations } = o ? build(o) : hall ??= build()
  fake.clear(); stations.reset(); fake.doorCalls.length = fake.busy.length = 0
  return { fake, stations, run: (s: number) => fake.run(stations, s), quick: (s: number) => fake.run(stations, s, 5) }
}
/** A small generator of its own, so that a failing order can be played again. */
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
/** Counts the planks in the mesh itself: those whose points are all on the wall over the opening, or no more than 15 cm off it. The lowest one may hang down from a single nail. */
function hanging(fake: ReturnType<typeof createFake>, id: string) {
  const root = fake.ctx.scene.getObjectByName(`boards:${id}`)!, mesh = root.children[0] as THREE.Mesh, p = mesh.geometry.getAttribute('position'), w = fake.ctx.world.windows.find(x => x.id === id)!, each = p.count / MAX_BOARDS
  let n = 0
  for (let k = 0; k < MAX_BOARDS; k++) { let near = 0; for (let i = k * each; i < (k + 1) * each; i++) if (p.getY(i) > w.sill - 0.3 && p.getZ(i) > 0.1 && p.getZ(i) < 0.3) near++; if (near === each) n++ }
  return n
}

describe('boards', () => {
  it('hang as many as rules says after any order of events, in the mesh too', () => {
    const { fake, stations, quick: run } = start()
    for (let seed = 1; seed <= 12; seed++) {
      const roll = dice(seed); if (seed % 2) stations.reset()
      for (let i = 0; i < 60; i++) {
        const id = ['w1', 'w2', 'w3'][Math.floor(roll() * 3)], what = roll()
        if (what < 0.5) { if (fake.rules.boards.get(id)! > 0) fake.tear(id, roll() < 0.5) } else if (what < 0.8) fake.fix(id)
        // Rules may change its numbers without a word, and may be reset in the middle of anything.
        else if (what < 0.9) fake.rules.boards.set(id, Math.floor(roll() * 7)); else if (what < 0.93) stations.reset()
        else { fake.rules.prompt = { id, kind: 'board', label: '', cost: 0, can: true, hold: 1 }; fake.rules.progress = roll() }
        run(roll() * 0.3)
      }
      fake.rules.prompt = null; fake.rules.progress = 0; run(3)
      for (const [id, n] of fake.rules.boards) { expect(stations.boards.nailed(id), `seed ${seed} ${id}`).toBe(n); expect(hanging(fake, id), `mesh, seed ${seed} ${id}`).toBe(n) }
    }
  })
  it('agree at once after reset', () => {
    const { fake, stations } = start()
    for (let i = 0; i < 4; i++) fake.tear('w1')
    stations.step(STEP); fake.rules.boards.set('w1', MAX_BOARDS); stations.reset()
    expect(hanging(fake, 'w1')).toBe(MAX_BOARDS)
  })
  it('show which plank goes next: one end of it comes off the wall, never into it, and goes back when nobody pulls any more', () => {
    const { fake, run } = start(); run(STEP)
    const mesh = fake.ctx.scene.getObjectByName('boards:w2')!.children[0] as THREE.Mesh, at = mesh.geometry.getAttribute('position'), each = at.count / MAX_BOARDS, w = fake.ctx.world.windows.find(x => x.id === 'w2')!
    const copy = () => Float32Array.from(at.array), still = copy()
    /** How far the points of plank k are from where they hang at rest: the most, and the most towards the wall. */
    const off = (k: number) => { let far = 0, back = 0; for (let i = k * each; i < (k + 1) * each; i++) { const x = at.getX(i) - still[i * 3], y = at.getY(i) - still[i * 3 + 1], z = at.getZ(i) - still[i * 3 + 2]; far = Math.max(far, Math.hypot(x, y, z)); back = Math.min(back, z) } return { far, back } }
    fake.list.push({ id: 1, position: w.outside.clone(), yaw: 0, gait: 'walk', state: 'window', health: 100 })
    let most = 0, early = 0
    for (let i = 0; i < 130; i++) {
      run(STEP); const next = off(MAX_BOARDS - 1); most = Math.max(most, next.far); if (i < 30) early = most
      expect(next.back, 'into the wall').toBeGreaterThan(-0.02); for (let k = 0; k < MAX_BOARDS - 1; k++) expect(off(k).far, `plank ${k}`).toBeLessThan(0.015)
    }
    expect(early).toBeLessThan(0.09); expect(most).toBeGreaterThan(0.2); expect(most).toBeLessThan(0.45)
    fake.list.length = 0; run(2); for (let k = 0; k < MAX_BOARDS; k++) expect(off(k).far).toBeLessThan(1e-3)
    expect(hanging(fake, 'w2')).toBe(MAX_BOARDS)
  })
  it('never jump: not when the one who pulls is gone in the middle of a pull, and not when the next plank is seized', () => {
    for (const gone of [1.3, 1.36, 1.42, 1.5]) {
      const { fake, run } = start(); run(STEP)
      const mesh = fake.ctx.scene.getObjectByName('boards:w2')!.children[0] as THREE.Mesh, at = mesh.geometry.getAttribute('position'), each = at.count / MAX_BOARDS, w = fake.ctx.world.windows.find(x => x.id === 'w2')!, still = Float32Array.from(at.array)
      const off = (k: number) => { let far = 0; for (let i = k * each; i < (k + 1) * each; i++) far = Math.max(far, Math.hypot(at.getX(i) - still[i * 3], at.getY(i) - still[i * 3 + 1], at.getZ(i) - still[i * 3 + 2])); return far }
      fake.list.push({ id: 1, position: w.outside.clone(), yaw: 0, gait: 'walk', state: 'window', health: 100 })
      run(gone); let was = off(MAX_BOARDS - 1); expect(was, `after ${gone} s`).toBeGreaterThan(0.05)
      const one = fake.list.pop()!
      for (let i = 0; i < 40; i++) { run(STEP); const now = off(MAX_BOARDS - 1); expect(now, `after ${gone} s, step ${i}`).toBeLessThan(was + 1e-3); expect(was - now, `after ${gone} s, step ${i}`).toBeLessThan(0.25 * was + 2e-3); was = now }
      fake.list.push(one); run(1.4); fake.tear('w2'); was = 0
      for (let i = 0; i < 20; i++) { run(STEP); const now = off(MAX_BOARDS - 2); expect(Math.abs(now - was), `the next one, step ${i}`).toBeLessThan(0.012); was = now }
      // The player nails a plank up while the one below it is pulled: the hands take hold of the new one, and the other sinks back.
      run(1.1); was = off(MAX_BOARDS - 2); expect(was, `after ${gone} s`).toBeGreaterThan(0.05); fake.fix('w2'); let seen = false, before = 0
      for (let i = 0; i < 150; i++) {
        run(STEP); const now = off(MAX_BOARDS - 2); expect(Math.abs(now - was), `the one let go, step ${i}`).toBeLessThan(0.25 * was + 0.012); was = now
        if (!seen && hanging(fake, 'w2') < MAX_BOARDS) continue
        // It is held askew and stands off the wall until the hammer has driven it home. From then on it is pulled, from rest.
        const top = off(MAX_BOARDS - 1); if (seen) expect(Math.abs(top - before), `the new one, step ${i}`).toBeLessThan(before < 0.004 ? 0.015 : 0.075); else expect(top, 'the new one at first').toBeLessThan(0.2); seen = true; before = top
      }
      expect(seen).toBe(true); expect(was, 'only trembles with the window').toBeLessThan(0.008); expect(before).toBeGreaterThan(0.03)
    }
  })
  it('are pulled off to the last one by somebody who then climbs in, and are put back while the next one comes', () => {
    const { fake, stations, run } = start(), w = fake.ctx.world.windows.find(x => x.id === 'w2')!; run(STEP)
    fake.list.push({ id: 1, position: w.outside.clone(), yaw: 0, gait: 'run', state: 'window', health: 100 })
    for (let k = MAX_BOARDS - 1; k >= 0; k--) { run(1.9); fake.tear('w2'); run(STEP); expect(stations.boards.nailed('w2')).toBe(k) }
    run(2); expect(hanging(fake, 'w2')).toBe(0)
    fake.fix('w2'); run(1); expect(stations.boards.nailed('w2')).toBe(1); fake.tear('w2'); run(1.5); fake.list.length = 0; run(1); expect(stations.boards.nailed('w2')).toBe(0)
  })
  it('nail a plank up while use is held, and drop it when use is let go', () => {
    const { fake, stations, run } = start()
    fake.tear('w2'); run(2); fake.ctx.player.position.set(-6.4, 0, -5.4)
    const hold = (p: number) => { fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 1 }; fake.rules.progress = p; run(STEP) }
    for (let p = 0.02; p < 0.7; p += 0.02) hold(p)
    expect(stations.boards.work).not.toBeNull(); expect(stations.boards.nailed('w2')).toBe(5)
    fake.rules.prompt = null; fake.rules.progress = 0; run(2.5)
    expect(stations.boards.work).toBeNull(); expect(hanging(fake, 'w2')).toBe(5)
    for (let p = 0.02; p < 1; p += 0.02) hold(p)
    fake.rules.progress = 0; fake.rules.prompt = null; fake.fix('w2'); run(0.3)
    expect(hanging(fake, 'w2')).toBe(6)
  })
})

describe('doors', () => {
  const kinds = ['shutter', 'freezer', 'net']
  /** Metres that are free: beside the freezer door, whose leaf laps 12 cm over each side, or under the others. */
  const free = (id: string, k: number, size: { w: number; h: number }) => id === 'freezer' ? k * (size.w + 0.14) - 0.12 : k * (size.h - 0.06)
  /**
   * What must be free, to the millimetre, from the moment the way is cleared. The rule of freeAt: the whole width beside a
   * freezer door, 2 m for a standing person under the others. An opening that is itself lower than that can never give
   * 2 m, and must not stay shut for ever: it is free when its door is all the way up, and not before.
   */
  const clear = (id: string, size: { w: number; h: number }) => (id === 'freezer' ? size.w : Math.min(2, size.h - 0.06)) - 0.001
  it('are free by the same rule for every size of opening, and one that is lower than a person only when all the way up', () => {
    /** The first moment at which the way counts as free. Stops at the end of the movement, also when it never does. */
    const first = (kind: 'freezer' | 'net' | 'shutter', size: { w: number; h: number }) => {
      let k = 0; while (k < 1 && !freeAt(kind, k, size)) k = Math.min(1, k + 0.0005)
      expect(freeAt(kind, k, size), kind).toBe(true); return k
    }
    for (const w of [1, 2.2, 4]) { const size = { w, h: 2.4 }; expect(free('freezer', first('freezer', size), size)).toBeGreaterThan(clear('freezer', size)) }
    for (const h of [1.8, 2.3, 3]) for (const kind of ['net', 'shutter'] as const) { const size = { w: 2, h }, k = first(kind, size); expect(free(kind, k, size)).toBeGreaterThan(clear(kind, size)); if (h < 2) expect(k).toBe(1) }
  })
  it('are what the world calls them', () => {
    const say = (id: string, label: string, joins: [string, string]) => kindOf({ id, label, joins } as unknown as DoorSpot)
    expect([say('freezer-door', 'Freezer door', ['packing', 'cold']), say('dock-shutter', 'Dock shutter', ['packing', 'slipway']), say('boiler-shutter', 'Boiler house shutter', ['cold', 'boiler']), say('net-gate', 'Net gate', ['boiler', 'slipway'])]).toEqual(['freezer', 'shutter', 'shutter', 'net'])
  })
  it('clear the way once, and only when a standing person fits', () => {
    // No door here is lower than a person, so for all of them that means 2 m.
    for (const d of start().fake.ctx.world.doors) if (d.id !== 'freezer') expect(clear(d.id, d.size)).toBeCloseTo(1.999, 9)
    for (const id of kinds) {
      const { fake, stations, run } = start(), size = fake.ctx.world.doors.find(d => d.id === id)!.size
      fake.open(id)
      for (let i = 0; i < 240; i++) {
        run(STEP); const k = stations.doors.openness(id), call = fake.doorCalls.filter(c => c.id === id)
        if (call.length) expect(free(id, k, size), id).toBeGreaterThan(clear(id, size))
      }
      expect(fake.doorCalls, id).toEqual([{ id, open: true, now: expect.any(Number) }]); expect(stations.doors.openness(id)).toBe(1)
    }
  })
  it('never move back over anybody while a run goes on', () => {
    for (const id of kinds) {
      const { fake, stations, run } = start(), size = fake.ctx.world.doors.find(d => d.id === id)!.size; let last = 0
      fake.open(id)
      for (let i = 0; i < 400; i++) {
        run(STEP); const k = stations.doors.openness(id)
        // The curtain may shiver by a finger's breadth on its way up, but once the way is clear it stays clear.
        expect(k).toBeGreaterThan(last - 0.02); last = Math.max(last, k)
        if (fake.doorCalls.length) expect(free(id, k, size), id).toBeGreaterThan(clear(id, size))
        if (i === 200) fake.ctx.bus.emit('door:open', { door: id, at: new THREE.Vector3() })
      }
      expect(fake.doorCalls.filter(c => !c.open)).toEqual([])
    }
  })
  it('carry their price on both sides until they are paid for: then it falls, stays above the floor and lies flat', () => {
    const { fake, stations, run } = start(), at = new THREE.Vector3()
    for (const id of kinds) {
      const spot = fake.ctx.world.doors.find(d => d.id === id)!, plates: THREE.Object3D[] = [], floor = spot.position.y
      fake.ctx.scene.getObjectByName(`door:${id}`)!.traverse(o => { if (o.name === 'door-plate') plates.push(o) }); expect(plates.length, id).toBe(2)
      const box = (o: THREE.Object3D) => { const b = new THREE.Box3(); o.updateWorldMatrix(true, false); for (const x of [-0.5, 0.5]) for (const y of [0, 1]) for (const z of [0, 0.022]) b.expandByPoint(o.localToWorld(at.set(x * PLATE.w, y * PLATE.h, z))); return b }
      const hangs = () => { for (const o of plates) { const b = box(o); expect(b.min.y - floor, id).toBeGreaterThan(1); expect(b.max.y - floor, id).toBeLessThan(spot.size.h); expect(b.max.y - b.min.y, id).toBeCloseTo(PLATE.h, 2) } }
      hangs(); run(1); hangs()
      // They hang in the middle of the opening, 0.4 m and more from the wall on either side, one before the other and with the door between them.
      expect(plates.map(o => o.position.x), id).toEqual([0, 0]); expect((spot.size.w - PLATE.w) / 2, id).toBeGreaterThan(0.4); expect(plates[0].position.z - plates[1].position.z, id).toBeGreaterThan(0.06)
      // One looks into the room in front, the other into the room behind.
      const [front, rear] = plates.map(o => o.getWorldDirection(new THREE.Vector3())); expect(front.dot(rear), id).toBeCloseTo(-1, 5)
      fake.open(id)
      for (let i = 0; i < 120; i++) { run(STEP); for (const o of plates) expect(box(o).min.y - floor, id).toBeGreaterThan(-0.001) }
      for (const o of plates) expect(box(o).max.y - floor, id).toBeLessThan(0.05)
      fake.rules.openDoors.clear(); stations.reset(); hangs()
    }
  })
  it('line the opening from one face of the wall to the other, and leave the way free', () => {
    const { fake, stations } = start(), p = new THREE.Vector3(), all = stations.look.solid.placed.filter(q => q.o.name === 'door-lining'); expect(all.length).toBe(kinds.length)
    for (const { o, forms } of all) {
      o.updateWorldMatrix(true, false); const id = o.parent!.name.split(':')[1], { position: at, size } = fake.ctx.world.doors.find(d => d.id === id)!, points = forms[0].getAttribute('position'), all = new THREE.Box3(), floor = new THREE.Box3()
      for (let i = 0; i < points.count; i++) {
        o.localToWorld(p.fromBufferAttribute(points, i)).sub(at); all.expandByPoint(p); if (p.y < 0.005) floor.expandByPoint(p)
        expect(Math.abs(p.x) > size.w / 2 - 0.005 || p.y < 0.02 || p.y > size.h - 0.005, `${id}: ${p.toArray()}`).toBe(true)
      }
      for (const b of [all, floor]) { expect(b.max.x, id).toBeCloseTo(size.w / 2, 3); expect(b.min.x, id).toBeCloseTo(-size.w / 2, 3); expect(b.min.z, id).toBeLessThan(-HALL.t / 2 + 0.001); expect(b.max.z, id).toBeGreaterThan(HALL.t / 2 - 0.001) }
      expect(all.min.y, id).toBeGreaterThan(-0.001); expect(all.max.y, id).toBeCloseTo(size.h, 3)
    }
  })
  it('follow rules without an event, close only in reset, and open again in the next run', () => {
    const { fake, stations, run } = start()
    for (const id of kinds) fake.rules.openDoors.add(id)
    run(4); expect(fake.blocked.size).toBe(0)
    fake.rules.openDoors.clear(); run(1); expect(fake.blocked.size).toBe(0)
    stations.reset(); expect([...fake.blocked].sort()).toEqual([...kinds].sort())
    for (const id of kinds) expect(stations.doors.openness(id)).toBe(0)
    run(1); fake.open('net'); run(4); expect(fake.blocked.has('net')).toBe(false)
  })
  it('shed the rime of the freezer: it falls to the floor in front of the door, some stays, and a new run has it back', () => {
    const { fake, stations, run } = start(), plates: THREE.Object3D[] = [], v = new THREE.Vector3(); fake.ctx.scene.traverse(o => { if (o.name === 'freezer-rime') plates.push(o) })
    run(STEP); expect(plates.length).toBeGreaterThan(12); expect(plates.every(o => o.visible)).toBe(true)
    const door = plates[0].parent!, room = door.parent!, rest = plates.map(o => o.position.clone()), last = plates.map(o => room.worldToLocal(o.getWorldPosition(new THREE.Vector3())))
    fake.open('freezer')
    for (let i = 0; i < 180; i++) {
      run(STEP); door.updateWorldMatrix(true, true)
      plates.forEach((o, k) => {
        if (!o.visible) return
        room.worldToLocal(o.getWorldPosition(v))
        expect(v.y, 'above the floor').toBeGreaterThan(-0.02); expect(o.position.z, 'in front of the door').toBeGreaterThanOrEqual(rest[k].z)
        // Once it is off the door it goes straight down and is not dragged along.
        if (o.position.y < rest[k].y - 0.005 && last[k].y < rest[k].y) expect(Math.abs(v.x - last[k].x), 'straight down').toBeLessThan(0.002)
        last[k].copy(v)
      })
    }
    const left = plates.filter(o => o.visible).length; expect(left).toBeGreaterThan(2); expect(left).toBeLessThan(plates.length * 0.6)
    stations.reset(); run(STEP); expect(plates.every((o, k) => o.visible && o.position.distanceTo(rest[k]) < 1e-6)).toBe(true)
  })
  it('let no corner of a plate go through the floor before it shatters', () => {
    const v = new THREE.Vector3(), turn = new THREE.Euler(); let fell = 0
    for (const lead of [1, -1] as const) for (const p of crust(2.2, 2.4, lead, () => false)) {
      if (p.lands === Infinity) continue
      fell++; let low = Infinity; const all = p.lands - p.loose; expect(all).toBeGreaterThan(0)
      for (let k = 0; k <= 40; k++) { const f = all * k / 40; turn.set(p.spin[0] * f, p.spin[1] * f, p.spin[2] * f); for (let i = 0; i < p.geo.p.length; i += 3) low = Math.min(low, v.fromArray(p.geo.p, i).applyEuler(turn).y + p.at[1] - 4.9 * f * f) }
      expect(low, 'not through it').toBeGreaterThan(-0.06); expect(low, 'and not in the air').toBeLessThan(0.01)
    }
    expect(fell).toBeGreaterThan(20)
  })
  it('ignore an event that rules does not stand behind', () => {
    const { fake, run } = start(); fake.ctx.bus.emit('door:open', { door: 'net', at: new THREE.Vector3() }); run(4); expect(fake.doorCalls).toEqual([])
  })
})

describe('the tools on a board', () => {
  it('fit between its edge, the tag and each other, below the weapon, and in front of the wood', () => {
    const nails = [-0.57, -0.415, -0.255, 0.255, 0.415, 0.57], slack = 0.02, sizes = Object.entries(TOOLS).map(([name, make]) => { const g = make().geometry(); return { name, box: g.boundingBox! } })
    expect(sizes.length).toBe(7)
    for (const { name, box: b } of sizes) {
      const half = Math.max(-b.min.x, b.max.x); expect(b.min.z, name).toBeGreaterThan(-0.001)
      expect(0.57 + half + slack, `${name} at the edge`).toBeLessThan(WALL.w / 2); expect(0.255 - half - slack, `${name} at the tag`).toBeGreaterThan(0.14)
      expect(WALL.nails + b.min.y - slack, `${name} at the foot`).toBeGreaterThan(-WALL.h / 2); expect(WALL.nails + b.max.y + slack, `${name} at the weapon`).toBeLessThan(0)
      for (const o of sizes) if (o.name !== name) expect(half + Math.max(-o.box.min.x, o.box.max.x) + slack, `${name} beside ${o.name}`).toBeLessThan(nails[1] - nails[0] + slack)
    }
  })
  it('hang in another order on every board, any two of them either way round', () => {
    const names = Object.keys(TOOLS), boards = Array.from({ length: 60 }, (_, i) => order(i * 1.37 - 20))
    for (const b of boards) expect([...b].sort()).toEqual([...names].sort())
    for (const a of names) for (const b of names) if (a !== b) expect(boards.some(x => x.indexOf(a) < x.indexOf(b)), `${a} before ${b}`).toBe(true)
    expect(new Set(boards.map(b => b.slice(0, 6).join())).size).toBeGreaterThan(50)
  })
  it('leave the weapon at the height where it always hung', () => {
    const { fake, run } = start(); run(STEP); let n = 0
    fake.ctx.scene.traverse(o => { if (o.name === 'hung') { n++; expect(o.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(1.44) } }); expect(n).toBe(fake.ctx.world.wallWeapons.length)
  })
})

describe('the salvage crane', () => {
  it('opens the hatch before anything goes through it, and never jumps on its way', () => {
    const { hatch, crate, dip, rest, spread, hook } = CRANE; let y0 = rest, x0 = crateWay(0).x, a0 = 0
    for (let s = 0; s <= 1; s += 0.001) {
      const a = flap(s), y = hookWay(s, rest), { x, y: low } = crateWay(s), half = hatch.w / 2
      // The tips of the flaps leave room for the hook's block, and the open hatch for the crate and the bar above it.
      if (y - 0.08 < half * Math.sin(a) && s < dip) expect(half * (1 - Math.cos(a)), `hook at ${s}`).toBeGreaterThan(0.07)
      if (y < 0) expect(a, `open at ${s}`).toBeGreaterThan(Math.PI / 2)
      if (s >= dip) expect(a).toBe(1.72)
      if (low < half) expect(Math.abs(x - hatch.x) + crate.w / 2 + 0.05 < half || x - hatch.x > half + crate.w / 2 + 0.1, `crate at ${s}`).toBe(true)
      expect(Math.abs(y - y0), `hook moves at ${s}`).toBeLessThan(0.02); expect(Math.abs(x - x0)).toBeLessThan(0.02); expect(a - a0).toBeLessThan(0.03); y0 = y; x0 = x; a0 = a
    }
    // All of it is under the floor when the crate is hung on, and nothing is through the hatch when it is shut.
    expect(crateWay(dip).y + crate.h + spread + hook + 0.06).toBeLessThan(0); expect(flap(0)).toBe(0); expect(rest - 0.06).toBeGreaterThan(hatch.w / 2)
  })
  it('hangs straight while it is in the hatch, however it swung before', () => {
    const { fake, stations, run } = start(), hook = fake.ctx.scene.getObjectByName('hook')!, { hatch } = CRANE; let far = 0, seen = 0
    for (const [stage, seconds] of [['lift', 2.4], ['roll', 3.2], ['taken', 3.4], ['lift', 1.2], ['sunk', 2.6]] as const) {
      fake.crate(stage, { seconds }); for (let t = 0; t < seconds; t += STEP) { run(STEP); if (hook.position.y < 0.5) { seen++; far = Math.max(far, Math.abs(hook.position.x - hatch.x)) } }
    }
    expect(stations.crane!.crate).toBe(0); expect(seen).toBeGreaterThan(60); expect(far).toBeLessThan(0.12)
  })
  it('lands the crate in the time rules gives, opens it and leaves one weapon', () => {
    const { fake, stations, run } = start(), crane = stations.crane!
    fake.crate('lift', { seconds: 3 }); run(3); expect(crane.crate).toBe(1); expect(crane.lid).toBe(0)
    fake.crate('roll', { weapon: 'lever', seconds: 3 }); run(3); expect(crane.lid).toBe(1)
    fake.crate('offer', { weapon: 'lever', seconds: 8 }); run(1); expect(crane.shown).toBe('lever'); expect(crane.drowned).toBe(false)
    fake.crate('taken', { weapon: 'lever' }); run(STEP); expect(crane.shown).toBeNull(); run(4); expect(crane.crate).toBe(0); expect(crane.lid).toBe(0)
  })
  it('shows somebody drowned, sinks the crate and moves to the spot rules names', () => {
    const { fake, stations, run } = start(), crane = stations.crane!, [a, b] = fake.ctx.world.crates
    expect(stations.crateAt).toBe(a)
    fake.crate('lift', { seconds: 3 }); run(3); fake.crate('roll', { seconds: 3 }); run(2); expect(crane.drowned).toBe(true); expect(crane.shown).toBeNull()
    fake.crate('sunk', { seconds: 2.5 }); run(2.5); fake.crate('move', { seconds: 5, at: b.position }); expect(stations.crateAt).toBe(b)
    run(8); expect(crane.moving).toBe(false); expect(crane.drowned).toBe(false); expect(stations.crateAt).toBe(b); expect(fake.ctx.scene.getObjectByName('crane')!.position.x).toBe(b.position.x)
  })
  it('gets to where rules is, whatever order the stages come in', () => {
    const stages = ['lift', 'roll', 'offer', 'taken', 'sunk', 'move'] as const
    const { fake, stations, quick: run } = start(), crane = stations.crane!, spots = fake.ctx.world.crates
    for (let seed = 1; seed <= 15; seed++) {
      const roll = dice(seed)
      for (let i = 0; i < 14; i++) { const stage = stages[Math.floor(roll() * 6)]; fake.crate(stage, { weapon: roll() < 0.7 ? 'smg' : undefined, seconds: 0.3 + roll() * 4, at: spots[Math.floor(roll() * 2)].position }); run(roll() * 2.5) }
      fake.crate('taken', { weapon: 'smg' }); run(9); expect([crane.crate, crane.lid, crane.shown, crane.drowned, crane.moving], `seed ${seed}`).toEqual([0, 0, null, false, false])
      fake.crate('lift', { seconds: 2 }); run(2); fake.crate('roll', { weapon: 'smg', seconds: 2 }); run(2); fake.crate('offer', { weapon: 'smg', seconds: 5 }); run(0.5)
      expect([crane.crate, crane.lid, crane.shown], `seed ${seed}`).toEqual([1, 1, 'smg'])
      const root = fake.ctx.scene.getObjectByName('crane')!; expect(root.position.x).toBe(stations.crateAt.position.x)
      stations.reset(); expect([crane.crate, crane.lid, crane.moving, stations.crateAt]).toEqual([0, 0, false, spots[0]])
    }
  })
})

describe('tins and pickups', () => {
  it('open the locker of every tin rules says is eaten, and no other', () => {
    const all: PerkId[] = ['ironbelly', 'quickhands', 'sealegs', 'secondwind']
    const { fake, stations, quick: run } = start()
    for (let seed = 1; seed <= 10; seed++) {
      const roll = dice(seed)
      for (let i = 0; i < 20; i++) { const p = all[Math.floor(roll() * 4)]; if (roll() < 0.9) fake.perk(p, roll() < 0.6); else stations.reset(); run(roll()) }
      run(3); for (const p of all) expect(stations.lockers.open(p), `${seed} ${p}`).toBe(fake.rules.perks.has(p))
      fake.rules.perks.clear(); stations.reset(); for (const p of all) expect(stations.lockers.open(p)).toBe(false)
    }
  })
  it('show on their number cards what rules asks, at every moment', () => {
    const { fake, stations, run } = start(), kinds = ['secondwind', 'sealegs', 'quickhands', 'ironbelly'] as const, prices: Record<string, number> = { secondwind: 1500, sealegs: 2000, quickhands: 2500, ironbelly: 3000 }
    const cards = (p: PerkId) => { const root = fake.ctx.scene.getObjectByName(`tin:tin-${p}`)!, out: string[] = []; for (const c of stations.look.solid.placed) { let o: THREE.Object3D | null = c.o; if (c.o.name !== 'locker-card') continue; while (o && o !== root) o = o.parent; if (o) { out.push(c.form > 9 ? ' ' : String(c.form)); expect(c.mesh!.getGeometryIdAt(c.id)).toBe(c.ids[c.form]) } } return out.join('') }
    // Nobody has named a price: the hooks are empty.
    expect(kinds.map(cards)).toEqual(['     ', '     ', '     ', '     '])
    fake.rules.prompt = { id: 'tin-sealegs', kind: 'perk', label: '', cost: 750, can: true, hold: 0 }; run(STEP); expect(kinds.map(cards)).toEqual(['     ', '  750', '     ', '     '])
    // The prompt is gone and nobody else says: better no price than an old one.
    fake.rules.prompt = null; run(STEP); expect(cards('sealegs')).toBe('     ')
    fake.rules.priceOf = p => prices[p]; run(STEP); expect(kinds.map(cards)).toEqual([' 1500', ' 2000', ' 2500', ' 3000'])
    prices.secondwind = 3000; fake.perk('secondwind'); run(STEP); expect(cards('secondwind')).toBe(' 3000')
    // It gets dearer with every purchase, and a long run goes past 9999.
    prices.secondwind = 10500; run(STEP); expect(cards('secondwind')).toBe('10500')
    prices.secondwind = 1500; fake.rules.perks.clear(); stations.reset(); expect(kinds.map(cards)).toEqual([' 1500', ' 2000', ' 2500', ' 3000'])
  })
  it('keep the gun down through the whole meal, although rules lets go of it in the step in which the tin is bought', () => {
    const { fake, stations, run } = start(), down = () => fake.busy.at(-1) ?? false, { setBusy } = fake.ctx.weapons
    // As rules does it: the gun is down while use is held, and comes up again at the end of the step that buys.
    const buy = (perk: PerkId) => { fake.rules.progress = 0.9; setBusy(true); run(STEP); fake.rules.progress = 0; fake.perk(perk); setBusy(false) }
    buy('sealegs'); expect(down()).toBe(false)
    for (let t = 0; t < EAT.total - 0.1; t += STEP) { run(STEP); expect(stations.lockers.eating).toBe(true); expect(down(), `after ${t.toFixed(2)} s`).toBe(true) }
    run(0.3); expect(stations.lockers.eating).toBe(false); expect(down()).toBe(false)
    // Something else is taken up and let go during the meal: the gun stays down.
    buy('quickhands'); run(1); setBusy(true); run(STEP); setBusy(false); run(STEP); expect(down()).toBe(true)
    // The meal ends while rules has something in hand: the gun comes up when rules lets go, not before.
    fake.rules.progress = 0.4; setBusy(true); run(2); expect(stations.lockers.eating).toBe(false); expect(down()).toBe(true)
    fake.rules.progress = 0; setBusy(false); run(STEP); expect(down()).toBe(false)
    // A new run always begins with the gun up.
    buy('ironbelly'); run(0.5); fake.rules.progress = 0.5; stations.reset(); expect(down()).toBe(false); fake.rules.progress = 0
  })
  it('keep both hands busy while a tin is eaten, and always let go', () => {
    const { fake, stations, run } = start()
    fake.perk('sealegs'); run(1); expect(fake.busy).toEqual([true]); run(2); expect(fake.busy).toEqual([true, false])
    fake.perk('ironbelly'); run(0.5); stations.reset(); expect(fake.busy.at(-1)).toBe(false); expect(stations.lockers.eating).toBe(false)
  })
  it('show what lies there until it is taken or gone', () => {
    const { fake, stations, run } = start(), kinds: PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards']
    kinds.forEach((k, i) => fake.drop(i, k, new THREE.Vector3(i, 0, 0), 10)); run(1); expect(stations.pickups.shown()).toEqual([0, 1, 2, 3])
    fake.take(1); fake.gone(2); run(STEP); expect(stations.pickups.shown()).toEqual([0, 3])
    run(9.5); expect(stations.pickups.shown()).toEqual([])
    fake.drop(9, 'boards'); stations.reset(); expect(stations.pickups.shown()).toEqual([])
    for (let i = 20; i < 40; i++) fake.drop(i, 'boards'); expect(stations.pickups.shown().length).toBe(8)
  })
})

describe('the whole part', () => {
  it('works while every other part is a stub', () => {
    const { fake, stations, run } = start({ guns: false })
    fake.open('shutter'); fake.crate('lift'); run(3); fake.crate('roll', { weapon: 'pump' }); run(3); expect(stations.crane!.crate).toBe(1)
    const bare = createFake(); Object.assign(bare.ctx.world, { windows: [], doors: [], wallWeapons: [], perks: [], crates: [] })
    const none = createStations(bare.ctx); none.reset(); bare.run(none, 1); bare.crate('lift', { at: new THREE.Vector3() }); bare.run(none, 1); expect(none.crateAt).toBe(bare.ctx.world.start)
  })
  it('stands still in a pause', () => {
    const { fake, stations, run } = start()
    fake.open('shutter'); fake.tear('w1', true); run(0.6)
    const mesh = fake.ctx.scene.getObjectByName('boards:w1')!.children[0] as THREE.Mesh, now = () => Array.from(mesh.geometry.getAttribute('position').array.slice(0, 5000)), was = now()
    for (let i = 0; i < 30; i++) stations.frame(1 / 60, 1)
    expect(now()).toEqual(was)
  })
})

describe('the budget', () => {
  /** Calls for all that is in the picture, from the middle of the hall and all the way round: the most there are. */
  function draws(fake: Fake) {
    const { camera, scene } = fake.ctx, view = new THREE.Frustum(), m4 = new THREE.Matrix4(); let most = 0
    for (let i = 0; i < 16; i++) {
      camera.position.set(0, 1.65, 0); camera.rotation.set(0, i / 8 * Math.PI, 0); camera.updateMatrixWorld(); scene.updateMatrixWorld()
      scene.onBeforeRender(null as never, scene, camera, null as never, null as never, null as never)
      most = Math.max(most, seen(scene, camera, view.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))))
    }
    return most
  }
  function seen(root: THREE.Object3D, camera: THREE.Camera, view: THREE.Frustum) {
    let n = 0
    root.traverseVisible(o => { const m = o as THREE.Mesh; if (!o.layers.test(camera.layers) || (m.isMesh && m.frustumCulled && !view.intersectsObject(m))) return; if ((m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) || (m as unknown as THREE.Sprite).isSprite) n += Array.isArray(m.material) ? m.material.length : 1; else if ((m as unknown as THREE.InstancedMesh).isInstancedMesh && (m as unknown as THREE.InstancedMesh).count) n++ })
    return n
  }
  it('is kept in a map as big as the real one, at its busiest', () => {
    const fake = createFake({ guns: false }), w = fake.ctx.world, more = <T extends { id: string }>(all: T[], to: number) => { for (let i = 0; all.length < to; i++) all.push({ ...all[i], id: `${all[i].id}+` }) }
    more(w.windows, 10); more(w.doors, 4); more(w.wallWeapons, 5); more(w.crates, 3)
    const stations = createStations(fake.ctx); fake.ctx.stations = stations; stations.reset()
    for (const d of ['shutter', 'freezer', 'net']) fake.open(d)
    for (let i = 0; i < 9; i++) fake.drop(i, (['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const)[i % 4])
    fake.tear('w1', true); fake.perk('sealegs'); fake.crate('lift', { seconds: 1 }); fake.run(stations, 1.3)
    const n = draws(fake); expect(stations.crane!.crate).toBeGreaterThan(0)
    // 80 for the part. What hangs on five tool boards and turns over in the crate belongs to the weapons, and needs its share.
    expect(n).toBeGreaterThan(20); expect(n).toBeLessThanOrEqual(50)
  })
  it('draws every piece where its object is, and none that is hidden', () => {
    const { fake, stations, run } = start(), { solid, decal, root } = stations.look, at = new THREE.Matrix4(), roll = dice(4)
    const agree = () => {
      for (const batch of [solid, decal]) for (const p of batch.placed) {
        let seen = true; for (let o: THREE.Object3D | null = p.o; o; o = o.parent) seen &&= o.visible
        expect(p.mesh!.getVisibleAt(p.id), p.o.name).toBe(seen)
        if (seen) { p.mesh!.getMatrixAt(p.id, at); p.o.updateWorldMatrix(true, false); for (let i = 0; i < 16; i++) expect(at.elements[i]).toBeCloseTo(p.o.matrixWorld.elements[i], 4) }
      }
    }
    expect(solid.placed.length).toBeGreaterThan(40); expect(root.parent).toBe(fake.ctx.scene); agree()
    const does = [() => fake.open('shutter'), () => fake.open('freezer'), () => fake.open('net'), () => fake.perk('ironbelly'), () => fake.drop(1, 'boards'), () => fake.crate('lift', { seconds: 1 }), () => fake.crate('roll', { seconds: 1 }), () => fake.crate('sunk'), () => fake.crate('move', { at: fake.ctx.world.crates[1].position }), () => stations.reset()]
    for (let i = 0; i < 25; i++) { does[Math.floor(roll() * does.length)](); run(0.1 + roll()); agree() }
  })
})

describe('the sheet of signs', () => {
  it('has room for every sign of the real map, each in its own place', () => {
    // The sizes are those that the stations really ask for. The real map has as many of each as is said here.
    const many: Record<string, number> = { box: 5, digit: 10, rime: 2, chalk: 7, tag: 14, tin: 4, locker: 4, card: 10, salvage: 1, crate: 1, spill: 1, token: 1 }, asked = new Map<string, [number, number]>()
    const spy = vi.spyOn(Sheet.prototype, 'picture').mockImplementation((key, w, h) => { asked.set(key, [w, h]); return { u0: 0, v0: 0, u1: 1, v1: 1 } })
    const { fake, stations } = build(); fake.run(stations, STEP); spy.mockRestore()
    const kinds = new Map([...asked].map(([key, size]) => [key.split(':')[0], size])); expect([...kinds.keys()].sort(), 'a sign that is new or gone changes the list above').toEqual(Object.keys(many).sort())
    const sheet = new Sheet(2048, 1, HIGH), all: Rect[] = []
    for (const [kind, [w, h]] of kinds) for (let i = 0; i < many[kind]; i++) all.push(sheet.picture(`${kind} ${i}`, w, h, () => {}))
    for (const [i, a] of all.entries()) { expect(a.u1 - a.u0, `picture ${i}`).toBeGreaterThan(0.005); for (const b of all.slice(0, i)) expect(a.u0 < b.u1 && b.u0 < a.u1 && a.v0 < b.v1 && b.v0 < a.v1, `picture ${i} on another`).toBe(false) }
  })
})

describe('the hands', () => {
  const file = readFileSync('public/stations/sculpt.bin'), bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
  it('are read from the file whole', () => {
    const shapes = readShapes(bytes); expect([...shapes.keys()]).toEqual(['grip', 'palm', 'hold', 'hug', 'pinch', 'claw', 'reach', 'forearm', 'drowned', 'glove-left', 'glove-right', 'boot'])
    for (const [name, s] of shapes) {
      const points = s.p.length / 3; expect(s.c!.length / 4, name).toBe(points); expect(s.k.length, name).toBe(points); expect(Math.max(...s.i), name).toBe(points - 1)
      for (let i = 0; i < s.n.length; i += 3) expect(Math.hypot(s.n[i], s.n[i + 1], s.n[i + 2]), name).toBeCloseTo(1, 1)
    }
  })
  it('hit the nail with each blow, and are there only while a plank is nailed', async () => {
    const { fake, stations } = start({ binary: async () => bytes }); await stations.init()
    const root = fake.ctx.scene.getObjectByName('stations:hands')!, hammer = root.getObjectByName('hammer')!, face = new THREE.Vector3(), eye = new THREE.Vector3(-6.4, 1.6, -5.6), way = new THREE.Vector3()
    fake.ctx.camera.position.copy(eye); fake.ctx.camera.rotation.set(-0.1, 0, 0); fake.ctx.camera.updateMatrixWorld(); fake.ctx.player.position.set(eye.x, 0, eye.z)
    fake.tear('w2'); fake.run(stations, 2); expect(root.visible).toBe(false)
    let hits = 0
    for (let p = 0.01, was = 0; p < 1; was = p, p += 0.01) {
      fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 1 }; fake.rules.progress = p; fake.run(stations, STEP)
      if (!BOARDS.blows.some(b => was < b && p >= b - 1e-9)) continue
      hits++; const work = stations.boards.work!; hammer.localToWorld(face.set(...HAMMER.face)).sub(eye); way.copy(work.point).sub(eye)
      expect(face.angleTo(way), `blow at ${p}`).toBeLessThan(0.09); expect(face.length()).toBeLessThan(way.length() + 0.02)
    }
    expect(hits).toBe(3)
    fake.rules.prompt = null; fake.rules.progress = 0; fake.run(stations, 1); expect(root.visible).toBe(false)
  })
  it('swing back between the blows', () => { for (const b of BOARDS.blows) expect(swing(b)).toBeCloseTo(0); expect(swing(0.65)).toBeGreaterThan(0.6) })
  it('hold a tin only for as long as it takes, and never when the player is down', () => {
    const { fake, stations, run } = start(), hand = fake.ctx.scene.getObjectByName('stations:eat')!
    fake.perk('sealegs'); run(1); expect(hand.visible).toBe(true); run(2); expect(hand.visible).toBe(false)
    fake.perk('ironbelly'); run(1); fake.ctx.player.alive = false; run(0.1); expect(hand.visible).toBe(false); expect(stations.lockers.eating).toBe(false)
  })
})
