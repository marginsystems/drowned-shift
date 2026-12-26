import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx, Hit } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createLoan } from '../../src/fx/loan.ts'
import { createMoments, createRare } from '../../src/fx/moments.ts'
import { createRunoff, createStage, RUNOFF, STAGE } from '../../src/fx/stage.ts'

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), DT = 1 / 60
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.Box3(at(x0, y0, z0), at(x1, y1, z1))
/** A door in a wall at z = 0 and a crane before the wall at x = 20, both with their front towards +z. The player stands in front, in the slack water after a tide. */
function set({ player = at(0.3, 0, 1.6), aspect = 16 / 10, walls = [] as THREE.Box3[], slack = 12, tide = 3, up = false } = {}) {
  const bus = createBus(), camera = new THREE.PerspectiveCamera(78, aspect, 0.03, 200), ray = new THREE.Ray(), p = at(0, 0, 0); let rays = 0
  const solid = [box(-50, -1, -50, 50, 0, 50), box(-50, 0, -0.3, 50, 4, 0), box(-50, 4, -50, 50, 5, 50), box(20.78 - 0.6, 0, 0, 20.78 + 0.6, 0.9, 0.33), ...walls]
  const world = { doors: [{ id: 'dock-shutter', position: at(0, 0, 0), yaw: Math.PI, size: { w: 2.6, h: 2.6 } }, { id: 'freezer-door', position: at(-9, 0, 0), yaw: 0, size: { w: 2.2, h: 2.4 } }], crates: [{ id: 'crane', position: at(20, 0, 0), yaw: Math.PI }], wallWeapons: [{ weapon: 'pump' }, { weapon: 'smg' }],
    zoneAt: (o: THREE.Vector3) => o.z > 0 ? 'packing' : 'slipway',
    ray(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null { rays++; ray.set(o, d); for (const b of solid) if (b.containsPoint(o) || (ray.intersectBox(b, p) && p.distanceTo(o) <= max)) return { distance: p.distanceTo(o) } as Hit; return null } }
  const ctx = { bus, camera, world, now: 100, settings: { cinematic: true }, player: { position: player, alive: true, health: 100, maxHealth: 100 }, zombies: { list: [{ id: 1, state: up ? 'chase' : 'dying' }] } }
  camera.position.copy(player).setY(1.65); camera.updateMatrixWorld()
  const c = ctx as unknown as Ctx, loan = createLoan(camera), rare = createRare(c), moments = createMoments(), stage = createStage(c, loan, rare, moments); rare.listen()
  const water = (n: number, seconds: number) => { bus.emit('tide:start', { tide: n } as never); bus.emit('tide:clear', { tide: n, slack: seconds }) }; water(tide, slack)
  const go = (seconds: number, press = -1) => { const out: { p: THREE.Vector3; look: THREE.Vector3; fov: number; kind: string }[] = []
    for (let i = 0; i < Math.round(seconds / DT); i++) { rays = 0; ctx.now += DT; moments.frame(DT); stage.frame(DT, i === press); expect(rays).toBeLessThanOrEqual(80)
      if (stage.shot) { stage.put(); out.push({ p: camera.position.clone(), look: camera.getWorldDirection(at(0, 0, 0)), fov: camera.fov, kind: stage.shot.kind }); loan.back() } } return out }
  const door = (id = 'dock-shutter') => stage.door({ door: id as never, at: at(0, 0, 0) }), roll = (weapon = 'harpoon') => stage.crate({ stage: 'roll', weapon: weapon as never, at: at(20, 0, 0), seconds: 3.2 })
  return { ctx, stage, go, door, roll, water, moments, rare, camera, solid }
}
const near = at(20, 0, 1.7)
/** Whether anything of somebody who stands at p is in that picture. */
const sees = (w: { p: THREE.Vector3; look: THREE.Vector3; fov: number }, p: THREE.Vector3, aspect: number) => [0, 0.9, 1.7].some(y => { const c = new THREE.PerspectiveCamera(w.fov, aspect, 0.03, 200); c.position.copy(w.p); c.lookAt(w.p.clone().add(w.look)); c.updateMatrixWorld(); const v = at(p.x, p.y + y, p.z), behind = v.clone().applyMatrix4(c.matrixWorldInverse).z > 0; v.project(c); return !behind && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 })

describe('the first door that opens', () => {
  it('is seen from the floor in front of it, for less than three seconds, once in a run', () => {
    const s = set(); s.door(); const way = s.go(5); expect(way.length * DT).toBeGreaterThan(2.6); expect(way.length * DT).toBeLessThan(3); expect(way[0]!.kind).toBe('door')
    for (const w of way) { expect(w.p.y).toBeLessThan(0.6); expect(w.p.z).toBeGreaterThan(0.8); expect(w.look.z).toBeLessThan(-0.6) }
    expect(way.at(-1)!.look.y).toBeGreaterThan(way[0]!.look.y)
    for (let n = 4; n < 20; n++) { s.water(n, 12); s.door('freezer-door'); expect(s.go(20)).toEqual([]) }
    s.stage.reset(); s.water(21, 12); s.door(); expect(s.go(5).length).toBeGreaterThan(100)
  })
  it('gets going and stops slowly, and nowhere leaps', () => {
    for (const s of [set(), set({ player: near.clone() })]) { if (s.ctx.player.position.x > 9) s.roll(); else s.door()
      const way = s.go(7), step = way.slice(1).map((w, i) => w.p.distanceTo(way[i]!.p)), most = Math.max(...step)
      expect(way.length).toBeGreaterThan(100); expect(most).toBeLessThan(0.012); expect(step[0]).toBeLessThan(most / 5); expect(step.at(-1)).toBeLessThan(most / 5) }
  })
  it('leaves none for later when it opens in a fight or shortly before one', () => {
    for (const no of [{ up: true }, { slack: 4 }]) { const s = set(no); s.door(); expect(s.go(3)).toEqual([]); s.ctx.zombies.list = []; s.water(6, 12); s.door('freezer-door'); expect(s.go(3)).toEqual([]) }
  })
})
describe('the best that the crane finds', () => {
  it('is seen as it comes up, and only what no wall sells', () => {
    const s = set({ player: near.clone() }); s.roll(); expect(s.go(3.2 * STAGE.find.from - 0.05)).toEqual([]); const way = s.go(4); expect(way.length * DT).toBeGreaterThan(2.3); expect(way.length * DT).toBeLessThan(2.5)
    for (const w of way) { expect(w.kind).toBe('find'); expect(w.p.distanceTo(at(20.78, 1.34, 0))).toBeLessThan(1.8); expect(w.look.angleTo(at(20.78, 1.34, 0).sub(w.p))).toBeLessThan(0.01) }
    const poor = set({ player: near.clone() }); poor.roll('smg'); expect(poor.go(7)).toEqual([])
    const gone = set({ player: near.clone() }); gone.roll(); gone.go(1); gone.stage.crate({ stage: 'sunk', at: at(20, 0, 0) }); expect(gone.go(5)).toEqual([])
  })
})
describe('both', () => {
  it('never have the place of the player in the picture, and go through nothing', () => {
    let shots = 0, all = 0
    for (const aspect of [16 / 9, 21 / 9, 9 / 16]) for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) for (const z of [0.7, 1.2, 1.7, 2.4]) for (const crane of [false, true]) {
      const player = at(crane ? 20 + x : x, 0, z), s = set({ player, aspect }); if (crane) s.roll(); else s.door()
      const way = s.go(7); all++; if (way.length) shots++
      for (const w of way) { expect(sees(w, player, aspect), `${aspect} ${x} ${z} ${crane}`).toBe(false); for (const b of s.solid) expect(b.distanceToPoint(w.p)).toBeGreaterThan(0.15) }
    }
    expect(shots / all).toBeGreaterThan(0.6)
  })
  it('stay in the eyes when the player walks into the picture before it begins', () => {
    const s = set(); s.door(); s.go(STAGE.door.wait - 0.04); s.ctx.player.position.set(0.1, 0, 0.6); expect(s.go(3)).toEqual([])
  })
  it('end at once with a press, when somebody comes, and when they are turned off', () => {
    const ends = (stop: (s: ReturnType<typeof set>) => void) => { const s = set(); s.door(); expect(s.go(1).length).toBeGreaterThan(30); expect(s.stage.cut()).toBe(true); expect(s.stage.cut()).toBe(false); stop(s); expect(s.go(3)).toEqual([]); expect(s.stage.cut()).toBe(true) }
    ends(s => s.stage.frame(DT, true)); ends(s => { s.ctx.zombies.list = [{ id: 2, state: 'window' }] }); ends(s => { s.ctx.settings.cinematic = false })
  })
  it('do not begin without moments, and come in one of two tides at most, twelve seconds apart', () => {
    const off = set(); off.ctx.settings.cinematic = false; off.door(); expect(off.go(3)).toEqual([])
    const s = set({ player: near.clone() }); let shots = 0; for (let n = 3; n < 23; n++) { s.water(n, 12); s.roll(); if (s.go(12).length) shots++ } expect(shots).toBe(10)
    const soon = set(); soon.moments.start('combo'); soon.door(); expect(soon.go(5)).toEqual([]); expect(soon.rare.free).toBe(true)
  })
})
describe('the water behind a door', () => {
  it('runs out over the whole sill, away from it, on the side of the player, and dries up', () => {
    const s = set(), seen: { x: number; z: number; way: number; k: number }[] = [], r = createRunoff(s.ctx as unknown as Ctx, (p, d, k) => { seen.push({ x: p.x, z: p.z, way: d.z, k }) })
    r.step(DT); expect(seen).toEqual([]); r.open('dock-shutter'); for (let i = 0; i < 60 * 4; i++) r.step(DT)
    expect(seen.length * DT).toBeCloseTo(RUNOFF.seconds, 1); expect(Math.min(...seen.map(w => w.x))).toBeLessThan(-1); expect(Math.max(...seen.map(w => w.x))).toBeGreaterThan(1); expect(Math.max(...seen.map(w => Math.abs(w.x)))).toBeLessThan(1.3)
    for (const w of seen) { expect(w.way).toBeCloseTo(1); expect(w.z).toBeGreaterThan(0) } expect(seen.at(-1)!.k).toBeLessThan(seen[0]!.k / 2)
    s.ctx.player.position.z = -2; seen.length = 0; r.open('dock-shutter'); r.step(DT); expect(seen[0]!.way).toBeCloseTo(-1); r.stop(); r.step(DT); expect(seen.length).toBe(1)
  })
})
