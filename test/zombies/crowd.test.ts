import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import { Mode } from '../../src/zombies/sim/drowned.ts'
import { overlaps } from './overlap.ts'
import { captured, files, stage } from './stage.ts'

interface Mark {
  x: number
  z: number
  at: number
  mode: string
}

function tides(seed: number, total: number, o: { walk: boolean; kill: number; captured?: boolean }) {
  const s = stage({ seed, ...(o.captured !== undefined && { captured: o.captured }), walk: o.walk, boards: 6 }),
    ids = s.world.windows.map(w => w.id),
    gaits: Gait[] = ['walk', 'walk', 'run', 'sprint', 'run']
  let sent = 0,
    dead = 0,
    worst = 0,
    wall = 0,
    door = 0,
    close = 0,
    pairs = 0,
    still = 0,
    moved = 0,
    read = 0,
    t = 0
  const mark = new Map<number, Mark>(),
    max = { up: 0 },
    bad: string[] = []
  while (dead < total && t < 1500) {
    if (sent < total && s.sim.alive < 24 && Math.floor(t * 60) % 24 === 0) {
      s.rules.tide = 1 + Math.floor(sent / 40)
      s.spawn(ids[Math.floor(s.ctx.random() * ids.length)], gaits[Math.min(4, Math.floor(sent / 40))], 100)
      sent++
    }
    if (Math.floor(t * 60) % Math.round(o.kill * 60) === 0) {
      const z = s.sim.list.filter(
        a =>
          a.alive &&
          a.mode === Mode.Chase &&
          Math.hypot(a.position.x - s.player.position.x, a.position.z - s.player.position.z) < 4,
      )[0]
      if (z) {
        const e = s.player.eye(new THREE.Vector3()),
          d = new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11]).sub(e).normalize(),
          h = s.sim.ray(e, d, 30)[0]
        if (h) s.sim.damage(h, 200, { weapon: 'pump', dir: d, push: 3, by: 'gun' })
      }
    }
    if (s.boards.size && Math.floor(t * 60) % 600 === 0)
      for (const [k, n] of s.boards) s.boards.set(k, Math.min(6, n + 1))
    s.step()
    t += 1 / 60
    for (; read < s.log.length; read++) if (s.log[read].name === 'zombie:die') dead++
    max.up = Math.max(max.up, s.sim.alive)
    const up = s.sim.list
    for (const z of up) {
      if (!z.alive) {
        mark.delete(z.id)
        continue
      }
      const p = z.position
      if (z.mode >= Mode.Chase) {
        for (const b of s.boxes)
          if (
            b.kind !== 'floor' &&
            b.y1 > p.y + 0.35 &&
            b.y0 < p.y + 1.2 &&
            p.x > b.x0 + 0.02 &&
            p.x < b.x1 - 0.02 &&
            p.z > b.z0 + 0.02 &&
            p.z < b.z1 - 0.02
          ) {
            wall++
            bad.push(`${z.id} in ${b.kind} at ${p.x.toFixed(2)} ${p.z.toFixed(2)} mode ${z.mode}`)
          }
        if (p.x < -4.7 && p.z > 0.1) door++
        for (const y of up)
          if (y.id > z.id && y.alive && y.mode >= Mode.Chase) {
            const x = p.x - y.position.x,
              w = p.z - y.position.z,
              d = x * x + w * w
            if (d < 2.25) pairs++
            if (d < 0.09) close++
          }
      }
      const near = Math.hypot(p.x - s.player.position.x, p.z - s.player.position.z) < 2.2,
        m = mark.get(z.id)
      if (!m || near || z.mode !== Mode.Chase || Math.hypot(p.x - m.x, p.z - m.z) > 0.5)
        mark.set(z.id, { x: p.x, z: p.z, at: s.ctx.now, mode: '' })
      else {
        const w = s.ctx.now - m.at
        worst = Math.max(worst, w)
        if (w > 2) still++
      }
      if (z.mode === Mode.Chase) moved++
    }
  }
  return { s, sent, dead, worst, wall, door, close, pairs, still, moved, max: max.up, t, bad }
}

describe('crowds', () => {
  it('200 over five tides: none stuck, none through a wall or the closed door, all of them reached', () => {
    const r = tides(7, 200, { walk: true, kill: 1.1 })
    expect(r.bad.slice(0, 3)).toEqual([])
    expect(r.door).toBe(0)
    expect(r.dead).toBe(200)
    expect(r.max).toBeLessThanOrEqual(24)
    expect(r.worst).toBeLessThan(6.5)
    expect(r.close / Math.max(1, r.pairs)).toBeLessThan(0.02)
  }, 60000)
  it.skipIf(!captured)(
    '100 with the captured motion: none stuck, none through a wall',
    () => {
      const r = tides(8, 100, { walk: true, kill: 1.1, captured: true })
      expect(r.bad.slice(0, 3)).toEqual([])
      expect(r.door).toBe(0)
      expect(r.dead).toBe(100)
      expect(r.worst).toBeLessThan(6.5)
      expect(r.close / Math.max(1, r.pairs)).toBeLessThan(0.02)
    },
    60000,
  )
  it('a crowd in front of a player who stands still keeps apart and goes on striking', () => {
    const r = tides(3, 40, { walk: false, kill: 3 })
    expect(r.dead).toBe(40)
    expect(r.bad.slice(0, 3)).toEqual([])
    expect(r.s.stats.hurt).toBeGreaterThan(20)
    expect(r.close / Math.max(1, r.pairs)).toBeLessThan(0.03)
  }, 60000)
  it('no figure comes twice while another is not there at all, and not always the same one first', () => {
    const first = new Set<number>()
    for (let seed = 1; seed <= 12; seed++) {
      const s = stage({ seed }),
        n = files().rig.bodies.length
      for (let i = 0; i < 24; i++) {
        expect(s.spawn(s.world.windows[i % s.world.windows.length].id, 'walk', 100)).not.toBeNull()
        const count = Array.from({ length: n }, (_, b) => s.sim.list.filter(z => z.body === b).length)
        expect(Math.max(...count) - Math.min(...count)).toBeLessThanOrEqual(1)
      }
      first.add(s.sim.list[0].body)
    }
    expect(first.size).toBeGreaterThan(2)
  })
  it('the same seed gives the same run, another seed another one', () => {
    const one = (seed: number) =>
        tides(seed, 14, { walk: true, kill: 1.5 })
          .s.log.map(l => JSON.stringify(l))
          .join('\n'),
      a = one(5)
    expect(one(5)).toBe(a)
    expect(one(6)).not.toBe(a)
  }, 60000)
})

const rig = files().rig,
  GAITS: Gait[] = ['walk', 'run', 'walk', 'sprint', 'run', 'run']

const rest = () =>
  new Promise(r => {
    setTimeout(r)
  })

function crowd(own: boolean, x: number, z: number, seed = 3) {
  const s = stage({ seed, captured: own, boards: 0 }),
    ids = s.world.windows.map(w => w.id),
    p = s.player.position
  p.set(x, 0, z)
  let sent = 0,
    n = 0
  return {
    ...s,
    p,
    list: s.sim.list,
    step() {
      if (n++ % 12 === 0 && s.sim.alive < 24) {
        s.spawn(ids[sent % ids.length], GAITS[sent % GAITS.length], 1e6)
        sent++
      }
      s.player.health = 1e9
      s.step()
    },
  }
}

describe.each([['free', false], ...(captured ? [['captured', true] as [string, boolean]] : [])] as [string, boolean][])(
  '24 of them with the %s motion',
  (_n, own) => {
    it.each([
      ['in the middle', 3, 2.2],
      ['in a corner', -6.4, -4.4],
    ])('are not in each other, nor in the player, nor in a wall: %s', async (_where, x, z) => {
      const s = crowd(own, x, z),
        o = overlaps()
      let moved = 0
      for (let i = 0; i < 60 * 25; i++) {
        if (i % 120 === 0) await rest()
        const a = s.p.x,
          b = s.p.z
        s.step()
        moved = Math.max(moved, Math.abs(s.p.x - a), Math.abs(s.p.z - b))
        if (i > 300) o.step(s.list, rig, s.player, s.world)
      }

      for (const t of [o.trunk, o.arm, o.you]) expect(t.n, t.toString()).toBeGreaterThan(3000)
      expect(o.trunk.share(), o.trunk.toString()).toBeLessThan(0.03)
      expect(o.trunk.longest, o.trunk.toString()).toBeLessThan(2)
      expect(o.arm.share(), o.arm.toString()).toBeLessThan(0.085)
      expect(o.you.share(), o.you.toString()).toBeLessThan(0.01)
      expect(o.eye.share(), o.eye.toString()).toBeLessThan(0.005)
      expect(o.wall.share(), o.wall.toString()).toBeLessThan(0.07)
      expect(moved, 'the player, who stands still').toBe(0)
    })
    it.each([
      ['the middle', 3, 2.2, 1, -0.4],
      ['the middle, the other way', 3, 2.2, -1, 0.5],
      ['a corner', -6.5, -4.5, 1, 0.9],
      ['the door', 4.3, -1, -1, -0.4],
    ])('hold the player back, but not in: %s', async (_where, x, z, dx, dz) => {
      const s = crowd(own, x, z)
      for (let i = 0; i < 1500; i++) {
        if (i % 120 === 0) await rest()
        s.step()
      }
      const near = s.list.filter(o => o.mode >= Mode.Chase && o.position.distanceTo(s.p) < 1.5).length,
        from = s.p.clone(),
        way = new THREE.Vector3(dx, 0, dz).normalize(),
        v = new THREE.Vector3()
      let half = 0,
        out = 0
      for (let i = 1; i <= 240 && !out; i++) {
        s.world.move(s.p, v.copy(way).multiplyScalar(4.2 * STEP), 0.32, 1.8)
        s.step()
        const d = s.p.distanceTo(from)
        if (i === 15) half = d
        if (d > 2.2) out = i / 60
      }
      expect(near).toBeGreaterThan(5)
      expect(half, 'a quarter of a second in').toBeLessThan(0.85)
      expect(out, 'seconds until he is 2.2 m away').toBeGreaterThan(0.55)
      expect(out).toBeLessThan(2.5)
    })
  },
)
