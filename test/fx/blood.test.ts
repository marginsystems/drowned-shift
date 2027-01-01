import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type Hit, type HitPart } from '../../src/contract.ts'
import { createDice } from '../../src/core/random.ts'
import { MARK, TILE } from '../../src/fx/atlas.ts'
import { createBlood, SPILL, WAYS } from '../../src/fx/blood.ts'
import type { Marks } from '../../src/fx/marks.ts'
import type { Grain, Particles } from '../../src/fx/particles.ts'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  WALL = -7
/** A room with a floor at 0 and a wall 7 m ahead. */
function ray(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null {
  const down = d.y < 0 ? o.y / -d.y : Infinity,
    on = d.z < 0 ? (WALL - o.z) / d.z : Infinity,
    far = Math.min(down, on)
  return far >= 0 && far <= max
    ? {
        point: o.clone().addScaledVector(d, far),
        normal: down < on ? v(0, 1, 0) : v(0, 0, 1),
        distance: far,
        surface: 'concrete',
      }
    : null
}
type Flying = Grain & { at: THREE.Vector3; v: THREE.Vector3 }
type Mark = { at: THREE.Vector3; wall: boolean; size: number; tile: number; r: number; g: number; wait: number }
function set({ gore = true, quality = 'high', seed = 1 } = {}) {
  const air: Flying[] = [],
    marks: Mark[] = [],
    ctx = {
      now: 0,
      quality,
      settings: { gore },
      world: { ray },
      player: { position: v(0, 0, 0), eye: (o: THREE.Vector3) => o.set(0, 1.65, 0) },
    }
  const dice = createDice(seed),
    blood = createBlood(
      ctx as unknown as Ctx,
      {
        add(x: number, y: number, z: number, a: number, b: number, c: number, g: Grain) {
          air.push({ ...g, at: v(x, y, z), v: v(a, b, c) })
        },
      } as unknown as Particles,
      {
        add(
          at: THREE.Vector3,
          n: THREE.Vector3,
          size: number,
          _a: number,
          tile: number,
          r: number,
          g: number,
          _b: number,
          _l: number,
          _s: number,
          wait = 0,
        ) {
          marks.push({ at: at.clone(), wall: n.y < 0.5, size, tile, r, g, wait })
        },
      } as unknown as Marks,
      dice.random,
    )
  const kill = (part: HitPart = 'head', { weapon = 'lever', z = -5, gibbed = part === 'head', id = 1 } = {}) => {
    const e = { id, part, point: v(0, part === 'head' ? 1.6 : 1.1, z), dir: v(0, 0, -1), weapon: weapon as 'lever' }
    blood.hit({ ...e, damage: 100, lethal: true })
    blood.die({ ...e, by: 'gun', gibbed })
  }
  return {
    ctx,
    air,
    marks,
    blood,
    kill,
    mist: () => air.filter(g => g.tile === TILE.mist),
    red: () => air.filter(g => g.g < g.r * 0.5),
  }
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length

describe('blood', () => {
  it('is drops of many sizes that fly along the shot, with some back out of the hole, and hardly any mist', () => {
    const s = set()
    s.kill()
    const drops = s.air.filter(g => g.stretch > 0),
      back = s.red().filter(g => g.stretch > 0 && g.v.z > 0).length
    expect(back, 'on the side that one sees').toBeGreaterThan(8)
    expect(back).toBeLessThan(s.red().length / 2)
    expect(s.mist()).toHaveLength(WAYS.head.mist + WAYS.back.mist)
    for (const g of s.mist()) {
      expect(g.life).toBeLessThan(0.4)
      expect(g.grow).toBeLessThan(0.3)
    }
    expect(Math.max(...drops.map(g => g.size)) / Math.min(...drops.map(g => g.size))).toBeGreaterThan(3)
    expect(mean(drops.filter(g => g.tile === TILE.blood).map(g => g.v.z))).toBeLessThan(-1.5)
  })
  it('has a limit for each step, however many are hit, and the next step has a new one', () => {
    const s = set()
    for (let id = 0; id < 20; id++) s.kill('head', { id })
    const drops = () => s.air.filter(g => g.stretch > 0).length,
      marks = () => s.marks.filter(m => m.wait > 0).length,
      first = drops()
    expect(s.mist()).toHaveLength(SPILL.mist)
    expect(first).toBeLessThanOrEqual(SPILL.drops + SPILL.marks)
    expect(marks()).toBeLessThanOrEqual(SPILL.marks)
    const hit = set(),
      body = {
        part: 'torso' as const,
        point: v(0, 1.1, -5),
        dir: v(0, 0, -1),
        damage: 30,
        weapon: 'pump' as const,
        lethal: false,
      }
    for (let id = 0; id < 20; id++) hit.blood.hit({ id, ...body })
    expect(hit.air.filter(g => g.stretch > 0).length, 'what comes back counts too').toBe(SPILL.drops)
    s.ctx.now += STEP
    s.kill()
    expect(s.mist()).toHaveLength(SPILL.mist + WAYS.head.mist + WAYS.back.mist)
    expect(drops()).toBeGreaterThan(first)
  })
  it('leaves room in the pool: for a blast into eight bodies, and for a gun that hits fourteen times a second', () => {
    const all = set()
    for (let id = 0; id < 8; id++) all.kill('head', { id, weapon: 'pump', z: -1.5 })
    expect(all.air.length).toBeLessThan(300)
    const s = set(),
      e = {
        id: 1,
        part: 'head' as const,
        point: v(0, 1.6, -5),
        dir: v(0, 0, -1),
        damage: 30,
        weapon: 'smg' as const,
        lethal: false,
      }
    for (let i = 0; i < 60; i++) {
      s.ctx.now = i / 14
      s.blood.hit(e)
    }
    const sum = s.air.reduce((n, g) => n + g.life, 0) / (60 / 14)
    expect(sum, 'in the air at a time, of 1400').toBeLessThan(350)
    const one = set()
    one.blood.hit(e)
    const dead = set()
    dead.blood.hit({ ...e, lethal: true })
    expect(dead.air.length).toBeGreaterThan(one.air.length * 1.5)
  })
  it('leaves marks where heavy drops come down, at the time they get there', () => {
    let floor = 0,
      wall = 0
    for (let seed = 1; seed < 30; seed++) {
      const s = set({ seed })
      s.kill('head', { gibbed: false, z: seed % 2 ? -6 : -2 })
      const heavy = s.air.filter(g => g.stretch > 0).slice(-WAYS.head.heavy)
      for (const m of s.marks.filter(m => m.wait > 0)) {
        if (m.wall) {
          wall++
          expect(m.at.z).toBeCloseTo(WALL, 5)
        } else {
          floor++
          expect(m.at.y).toBeCloseTo(0, 5)
        }
        // One of the drops is there then. Its way is followed in three straight pieces, so there are some centimetres between them.
        const near = Math.min(
          ...heavy.map(g => {
            const k = g.drag,
              e = (1 - Math.exp(-k * m.wait)) / k
            return v(
              g.at.x + g.v.x * e,
              g.at.y + (g.v.y + g.fall / k) * e - (g.fall / k) * m.wait,
              g.at.z + g.v.z * e,
            ).distanceTo(m.at)
          }),
        )
        expect(near, `${seed}`).toBeLessThan(0.3)
      }
    }
    expect(floor).toBeGreaterThan(20)
    expect(wall).toBeGreaterThan(20)
    expect(floor + wall, 'and hardly one is lost').toBeGreaterThan(29 * WAYS.head.heavy * 0.9)
  })
  it("is another thing for a head, a chest and a shotgun at arm's length", () => {
    const of = (part: HitPart, o = {}) => {
      const s = set()
      for (let i = 0; i < 12; i++) {
        s.kill(part, { gibbed: false, ...o })
        s.ctx.now += STEP
      }
      const d = s.air.filter(g => g.stretch > 0)
      return {
        n: d.length,
        up: mean(d.map(g => g.v.y)),
        wide: mean(d.map(g => Math.abs(g.v.x))),
        water: d.filter(g => g.tile === TILE.drop).length / d.length,
      }
    }
    const head = of('head'),
      chest = of('torso'),
      near = of('torso', { weapon: 'pump', z: -1.5 }),
      far = of('torso', { weapon: 'pump' })
    expect(head.up).toBeGreaterThan(chest.up)
    expect(chest.water).toBeGreaterThan(head.water)
    expect(near.n).toBeGreaterThan(chest.n * 1.4)
    expect(near.wide).toBeGreaterThan(chest.wide * 1.5)
    expect(far).toEqual(chest)
  })
  it('is only sea water without gore, and less on low quality', () => {
    for (const part of ['head', 'torso'] as const) {
      const s = set({ gore: false })
      s.kill(part, { weapon: 'pump', z: -1.5, gibbed: true })
      expect(s.air.length).toBeGreaterThan(10)
      expect(s.red()).toEqual([])
      expect(s.mist()).toEqual([])
      for (const m of s.marks) expect(m.g).toBeGreaterThan(m.r)
    }
    const s = set(),
      low = set({ quality: 'low' })
    s.kill()
    low.kill()
    expect(low.air.length).toBeLessThan(s.air.length * 0.65)
    expect(s.marks.some(m => m.tile >= MARK.blood)).toBe(true)
  })
})
