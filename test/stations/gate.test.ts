// The roller gate: its numbers fit together at every moment, nothing runs into anything, and nobody gets through before there is room.
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { STEP, type DoorLeaf } from '../../src/contract.ts'
import { DOORS, freeAt, travel } from '../../src/stations/doors.ts'
import { fits, HUB, letters, piece, slat as plate } from '../../src/stations/gate.ts'
import { createStations } from '../../src/stations/index.ts'
import {
  DRIVE,
  FILM,
  GATE,
  HEARD,
  hinges,
  HINGES,
  lifted,
  LOOSE,
  moment,
  OPEN,
  radius,
  RATIO,
  roller,
  SHUT,
  STILL,
  when,
  wheel,
  type Moment,
} from '../../src/stations/machine.ts'
import { DOORS as MAP, SIGNALS } from '../../src/world/layout.ts'
import { createFake } from './fake.ts'

const { slat, drum, bar, chain, teeth, opening } = GATE,
  now: Moment = { drum: 0, motor: 0, lift: 0, lag: 0, slack: 0, brake: 0, contact: 0, strain: 0 }
const TIMES = Array.from({ length: 1201 }, (_, i) => i / 200)

describe('the numbers of the gate', () => {
  it('has gears whose speeds fit', () => {
    const { motor, drum: turns, curtain } = FILM.speeds,
      rpm = (motor * 60) / (2 * Math.PI)
    // Four poles at 50 Hz turn at 1500 less a little slip.
    expect(rpm).toBeGreaterThan(1350)
    expect(rpm).toBeLessThan(1500)
    expect(motor / turns).toBeCloseTo(RATIO.all, 0)
    expect(RATIO.all).toBeCloseTo(
      ((((teeth.box[0][1] / teeth.box[0][0]) * teeth.box[1][1]) / teeth.box[1][0]) * teeth.big) / teeth.small,
    )
    // Over the whole way the curtain has moved as much as the drum has wound.
    moment(STILL + 1, now)
    let wound = 0
    const z = new Float64Array(HINGES),
      y = new Float64Array(HINGES)
    hinges({ drum: now.drum, lift: now.lift }, z, y)
    wound = now.drum * radius(SHUT + now.drum / 2)
    expect(now.lift + LOOSE).toBeGreaterThan(wound * 0.93)
    expect(now.lift + LOOSE).toBeLessThan(wound * 1.07)
    expect(curtain).toBeGreaterThan(0.7)
    expect(curtain).toBeLessThan(1.2)
  })
  it('keeps every slat as long as it is', () => {
    const z = new Float64Array(HINGES),
      y = new Float64Array(HINGES)
    let least = 9,
      most = 0
    for (const t of TIMES) {
      moment(t, now)
      hinges(now, z, y)
      for (let i = 1; i < HINGES; i++) {
        const l = Math.hypot(z[i] - z[i - 1], y[i] - y[i - 1])
        least = Math.min(least, l)
        most = Math.max(most, l)
      }
      expect(y[HINGES - 1]).toBeCloseTo(now.lift + bar.h)
    }
    expect(least).toBeGreaterThan(slat.pitch - slat.play - 1e-4)
    expect(most).toBeLessThan(slat.pitch + 1e-5)
  })
  it('moves every slat on without a jump', () => {
    const z = new Float64Array(HINGES),
      y = new Float64Array(HINGES),
      a = new Float64Array(HINGES),
      b = new Float64Array(HINGES)
    let far = 0
    moment(0, now)
    hinges(now, a, b)
    for (let t = 1 / 240; t < 5; t += 1 / 240) {
      moment(t, now)
      hinges(now, z, y)
      for (let i = 0; i < HINGES; i++) {
        far = Math.max(far, Math.hypot(z[i] - a[i], y[i] - b[i]))
        a[i] = z[i]
        b[i] = y[i]
      }
    }
    // The fastest is the moment when the slat jumps out: 2.5 m/s.
    expect(far * 240).toBeLessThan(2.8)
  })
  it('winds without running into the wall, the lintel, the lamp or itself', () => {
    const z = new Float64Array(HINGES),
      y = new Float64Array(HINGES),
      thick = Math.max(slat.hook, slat.sag + slat.sheet),
      lamp = SIGNALS.tide
    let gap = 9,
      layers = 9
    for (const t of TIMES) {
      moment(t, now)
      const on = hinges(now, z, y)
      for (let i = 0; i < on; i++) {
        gap = Math.min(gap, z[i] - thick)
        // The frame round the opening stands out by 45 mm up to 2.92 m. The lamp hangs over the middle, and gets deeper from 3.05 m up.
        if (y[i] < 2.92) gap = Math.min(gap, z[i] - 0.045 - thick)
        else gap = Math.min(gap, Math.hypot(z[i] - 0.045, y[i] - 2.92) - thick)
        for (const [up, deep] of [
          [0.2, 0.05],
          [0.15, 0.12],
          [0.1, 0.16],
        ])
          gap = Math.min(gap, Math.hypot(Math.max(0, z[i] - deep), Math.max(0, lamp.at[1] - up - y[i])) - thick)
      }
      const outer = radius(SHUT + now.drum)
      layers = Math.min(layers, radius(2 * Math.PI) - radius(0) - 2 * slat.hook)
      expect(outer + thick).toBeLessThan(0.18)
    }
    // The wheels at its ends: beside the slats, inside of the cheeks, clear of the frame, and never lower than the roll.
    expect(HUB.x - HUB.thick / 2).toBeGreaterThan(slat.w / 2 + 0.015)
    expect(HUB.x + HUB.thick / 2).toBeLessThan(1.54)
    expect(Math.hypot(drum.z - 0.045, drum.y - 2.92) - HUB.r).toBeGreaterThan(0.008)
    moment(STILL + 1, now)
    expect(radius(SHUT + now.drum) + thick).toBeLessThan(HUB.r)
    expect(gap).toBeGreaterThan(0.003)
    expect(layers).toBeGreaterThan(0)
    // The tube is inside of the first turn.
    expect(drum.first - drum.r).toBeGreaterThan(slat.hook)
  })
  it('has a chain that is as long as its way, at any slack', () => {
    const a = { y: 0, z: 0 },
      b = { y: 0, z: 0 }
    for (const slack of [0, 0.01, 0.02, chain.slack])
      for (const from of [0, 0.37, 0.8]) {
        let long = 0
        for (let i = 0; i < chain.links; i++) {
          roller(from + i, slack, a)
          roller(from + i + 1, slack, b)
          const l = Math.hypot(a.y - b.y, a.z - b.z)
          long += l
          expect(Math.abs(l - chain.pitch)).toBeLessThan(chain.pitch * 0.05)
        }
        expect(Math.abs(long - chain.links * chain.pitch)).toBeLessThan(0.012)
      }
    expect(DRIVE.c).toBeGreaterThan(wheel(teeth.big) + wheel(teeth.small) + 0.1)
    expect(chain.links % 2).toBe(0)
  })
  it('takes about four seconds, and does everything once and in order', () => {
    expect(HEARD.map(h => h.what)).toEqual(['contactor', 'motor', 'chain', 'free', 'slat', 'off', 'stop'])
    for (let i = 1; i < HEARD.length; i++) expect(HEARD[i].t).toBeGreaterThan(HEARD[i - 1].t + 0.03)
    expect(when('stop')).toBeGreaterThan(3.2)
    expect(when('stop')).toBeLessThan(4)
    expect(STILL).toBeGreaterThan(when('stop') + 0.3)
    expect(STILL).toBeLessThan(5)
    // First the slack goes, then the bar still stands on the floor for a moment, and it hangs still for good in the end.
    moment(when('chain') + 0.01, now)
    expect(now.lift).toBe(0)
    expect(now.drum).toBeLessThan(0.1)
    // It takes the motor half a second to tear the bar off, from its left end to its right one, which stays on the floor until the last moment.
    const free = when('free')
    expect(free - when('chain')).toBeGreaterThan(0.35)
    expect(free - when('chain')).toBeLessThan(0.7)
    for (let t = 0, was = 0; t < free; t += 0.005) {
      moment(t, now)
      expect(now.lift).toBeGreaterThanOrEqual(was)
      expect(now.lift - now.lag / 2).toBeGreaterThan(-0.002)
      expect(now.lift - now.lag / 2).toBeLessThan(0.004)
      was = now.lift
    }
    expect(now.strain).toBeCloseTo(1)
    expect(lifted(free)).toBeLessThan(0.02)
    expect(lifted(free + 0.3)).toBeGreaterThan(0.1)
    moment(free + 0.05, now)
    expect(now.strain).toBe(0)
    let least = 9
    for (let t = when('slat') - 0.25; t < when('slat'); t += 0.01)
      least = Math.min(least, (lifted(t + 0.01) - lifted(t)) / 0.01)
    expect(least).toBeLessThan(0.45 * FILM.speeds.curtain)
    for (let t = STILL; t < 9; t += 0.05) expect(Math.abs(lifted(t) - OPEN)).toBeLessThan(0.003)
    expect(OPEN).toBeGreaterThan(2.55)
  })
  it('shows the outside of what is made here, and not the inside', () => {
    const p = [0, 1, 2].map(() => new THREE.Vector3()),
      n = new THREE.Vector3(),
      sheet = { u0: 0, v0: 0, u1: 1, v1: 1 }
    for (const [name, g] of [
      ['wheel', piece(HUB.rim, HUB.r, HUB.thick, 0.3, 0.9, 4)],
      ['slat', plate(24, true)],
      ['front', letters(24, 1, true, sheet)],
      ['back', letters(24, -1, true, sheet)],
      ['front, low', letters(24, 1, false, sheet)],
      ['back, low', letters(24, -1, false, sheet)],
    ] as const) {
      let wrong = 0,
        all = 0
      for (let i = 0; i < g.i.length; i += 3) {
        p.forEach((v, k) => v.fromArray(g.p, g.i[i + k] * 3))
        n.set(0, 0, 0)
        for (let k = 0; k < 3; k++)
          for (let c = 0; c < 3; c++) n.setComponent(c, n.getComponent(c) + g.n[g.i[i + k] * 3 + c])
        const out = p[1].sub(p[0]).cross(p[2].sub(p[0])),
          area = out.length()
        all += area
        if (out.dot(n) < 0) wrong += area
      }
      // A fold of a third of a millimetre, where the curl of a slat meets its sheet, may look inwards.
      expect(all, name).toBeGreaterThan(0)
      expect(wrong / all, name).toBeLessThan(0.02)
    }
  })
  it('belongs to the dock shutter of the map', () => {
    const { ctx } = createFake(),
      all = MAP.map(d => ({ ...d, size: { w: d.w, h: d.h } })) as unknown as Parameters<typeof fits>[1][]
    expect(all.filter(d => fits(ctx, d)).map(d => d.id)).toEqual(['dock-shutter'])
    expect(opening).toEqual({ w: 2.8, h: 2.8 })
  })
})

function start() {
  const fake = createFake(),
    door = fake.ctx.world.doors.find(d => d.id === 'shutter')!
  Object.assign(door, { id: 'dock-shutter', label: 'Dock shutter', size: { w: 2.8, h: 2.8 } })
  let leaf: DoorLeaf | null = null
  fake.ctx.world.leaf = (id, l) => {
    expect(id).toBe('dock-shutter')
    leaf = l
  }
  const stations = createStations(fake.ctx),
    said: { what: string; at: THREE.Vector3; t: number; seconds?: number | undefined }[] = []
  let from = 0
  fake.ctx.stations = stations
  fake.clear()
  stations.reset()
  fake.ctx.bus.on('door:machine', e =>
    said.push({ what: e.what, at: new THREE.Vector3().copy(e.at), t: fake.ctx.now - from, seconds: e.seconds }),
  )
  return {
    fake,
    stations,
    said,
    door,
    leaf: () => leaf!,
    open() {
      from = fake.ctx.now
      fake.open('dock-shutter')
    },
    run: (s: number, each?: () => void) => {
      for (let i = Math.round(s / STEP); i--;) {
        fake.run(stations, STEP)
        each?.()
      }
    },
    root: fake.ctx.scene.getObjectByName('door:dock-shutter')!,
  }
}

describe('the gate in the game', () => {
  it('lets nobody through before two metres are free, and then everybody', () => {
    const { fake, open, run, leaf } = start()
    open()
    let free = 0
    run(5, () => {
      if (!fake.doorCalls.length) free = leaf().free
    })
    expect(fake.doorCalls.map(c => c.id)).toEqual(['dock-shutter'])
    expect(free).toBeLessThan(DOORS.head)
    expect(free).toBeGreaterThan(DOORS.head - 0.05)
    let t = 0
    while (t < 8 && !freeAt('gate', travel.gate(t), opening)) t += 0.005
    expect(t).toBeGreaterThan(2.4)
    expect(t).toBeLessThan(3.3)
    // Once the way is free it stays so, however the curtain swings.
    for (; t < 8; t += 0.005) expect(freeAt('gate', travel.gate(t), opening)).toBe(true)
  })
  it('tells what its machine does, only after it was bought, and again in the next run', () => {
    const { fake, stations, said, open, run } = start()
    run(1)
    expect(said).toEqual([])
    for (let round = 0; round < 2; round++) {
      open()
      run(5)
      expect(said.map(s => s.what)).toEqual(HEARD.map(h => h.what))
      for (const [i, s] of said.entries()) {
        expect(Math.abs(s.t - HEARD[i].t)).toBeLessThan(2.1 * STEP)
        expect(s.at.length()).toBeGreaterThan(1)
        expect(s.seconds === undefined).toBe(s.what !== 'motor')
      }
      expect(said[1].seconds).toBeCloseTo(when('off') - when('motor'))
      fake.clear()
      stations.reset()
      said.length = 0
      run(1)
      expect(said).toEqual([])
    }
    expect(stations.machine!('freezer')).toBeNull()
    const m = stations.machine!('dock-shutter')!
    expect(m.seconds).toBe(STILL)
    expect(stations.machine!('dock-shutter')).toBe(m)
  })
  it('stays the closed door of the world until the way is free, where the world does not ask for the leaf', () => {
    const fake = createFake(),
      door = fake.ctx.world.doors.find(d => d.id === 'shutter')!
    Object.assign(door, { id: 'dock-shutter', size: { w: 2.8, h: 2.8 } })
    expect(fake.ctx.world.leaf).toBeUndefined()
    const stations = createStations(fake.ctx)
    fake.ctx.stations = stations
    fake.clear()
    stations.reset()
    fake.doorCalls.length = 0
    const from = fake.ctx.now
    fake.open('dock-shutter')
    for (let i = Math.round(5 / STEP); i--;) fake.run(stations, STEP)
    expect(fake.doorCalls.map(c => [c.id, c.open])).toEqual([['dock-shutter', true]])
    const t = fake.doorCalls[0].now - from
    expect(lifted(t)).toBeGreaterThan(DOORS.head - 0.05)
    expect(t).toBeGreaterThan(2.4)
  })
  it('offers the world a leaf that stops a shot where a slat hangs, and nowhere else', () => {
    const { fake, stations, open, run, leaf, door } = start(),
      f = new THREE.Vector3(-Math.sin(door.yaw), 0, -Math.cos(door.yaw)),
      to = f.clone().negate()
    const shot = (y: number, dir = to, from = 3) =>
      leaf().ray(door.position.clone().addScaledVector(dir, -from).setY(y), dir, 20)
    expect(leaf().free).toBe(0)
    for (const y of [0.05, 1, 2.5]) {
      const h = shot(y)!
      expect(h.surface).toBe('metal')
      expect(h.normal.dot(to)).toBeCloseTo(-1)
      expect(h.distance).toBeGreaterThan(2.6)
      expect(h.distance).toBeLessThan(3)
      expect(h.point.y).toBeCloseTo(y)
    }
    expect(shot(1, f)!.normal.dot(f)).toBeCloseTo(-1)
    open()
    run(1.7)
    const free = leaf().free
    expect(free).toBeGreaterThan(0.6)
    expect(shot(free - 0.05)).toBeNull()
    expect(shot(free + 0.05)).not.toBeNull()
    // From above it may hit the roll, which has a round face.
    const roll = shot(2.98)!
    expect(roll.normal.y).toBeGreaterThan(0.05)
    expect(roll.distance).toBeLessThan(shot(2.5)!.distance)
    // Beside the opening it is the wall that counts, and that is not the business of the gate.
    expect(
      leaf().ray(
        door.position
          .clone()
          .addScaledVector(f, 3)
          .add(new THREE.Vector3(2, 1, 0)),
        to,
        20,
      ),
    ).toBeNull()
    expect(leaf().ray(door.position.clone().addScaledVector(f, 3).setY(2), to, 1)).toBeNull()
    run(4)
    expect(shot(2)).toBeNull()
    expect(shot(leaf().free + 0.05)).not.toBeNull()
    fake.clear()
    stations.reset()
    expect(leaf().free).toBe(0)
    expect(shot(0.3)).not.toBeNull()
  })
  it('looks the same after the same time in every run, and shut after a reset', () => {
    const { fake, stations, open, run, root } = start(),
      pose = () => {
        root.updateMatrixWorld()
        const out: number[] = []
        root.traverse(o => {
          if (/^(gate|shutter)-/.test(o.name)) out.push(...o.matrixWorld.elements.map(x => Math.round(x * 1e5)))
        })
        return out.join()
      }
    const shut = pose(),
      seen: string[] = []
    for (let i = 0; i < 2; i++) {
      open()
      run(1.7)
      seen.push(pose())
      run(1.6)
      seen.push(pose())
      fake.clear()
      stations.reset()
      stations.frame(0, 1)
      expect(pose()).toBe(shut)
    }
    expect(seen[0]).toBe(seen[2])
    expect(seen[1]).toBe(seen[3])
    expect(seen[0]).not.toBe(shut)
  })
  it('costs no draw call of its own, and makes nothing new while it runs', () => {
    const { stations, root, open, run } = start()
    let own = 0
    root.getObjectByName('gate')!.traverse(o => {
      if ((o as THREE.Mesh).isMesh) own++
    })
    expect(own).toBe(0)
    const names = new Map<string, number>()
    for (const p of stations.look.solid.placed) names.set(p.o.name, (names.get(p.o.name) ?? 0) + 1)
    expect(names.get('gate-slat')).toBe(slat.count)
    expect(names.get('gate-link')).toBe(chain.links)
    const made = vi.spyOn(THREE.Vector3.prototype, 'clone')
    open()
    run(0.5)
    made.mockClear()
    run(3)
    expect(made).not.toHaveBeenCalled()
    made.mockRestore()
  })
})
