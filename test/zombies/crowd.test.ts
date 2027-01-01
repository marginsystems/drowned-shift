import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { captured, files, stage } from './stage.ts'

/** Several tides, up to 24 at once, and a player who walks through both rooms and shoots now and then. */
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
  const mark = new Map<number, { x: number; z: number; at: number; mode: string }>(),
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
    const up = s.sim.list as Drowned[]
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
        const count = Array.from({ length: n }, (_, b) => (s.sim.list as Drowned[]).filter(z => z.body === b).length)
        expect(Math.max(...count) - Math.min(...count)).toBeLessThanOrEqual(1)
      }
      first.add((s.sim.list as Drowned[])[0].body)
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
