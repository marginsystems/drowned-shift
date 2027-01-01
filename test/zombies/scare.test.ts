// What they do to frighten: they watch you, one stops and listens, a hand comes before the body, and one was not dead.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { B } from '../../src/zombies/motion.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { CORPSE, LISTEN, QUICKER, SILL, WATCH, WINDOW } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

const eye = new THREE.Vector3(),
  v = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]
/** How far the face points past your eyes, in radians, and how far the eyes in it still do. */
function past(s: ReturnType<typeof stage>, z: Drowned) {
  s.player.eye(eye)
  const h = B.head
  q.set(z.wq[h * 4], z.wq[h * 4 + 1], z.wq[h * 4 + 2], z.wq[h * 4 + 3]).invert()
  v.set(eye.x - z.wp[h * 3], eye.y - z.wp[h * 3 + 1], eye.z - z.wp[h * 3 + 2]).applyQuaternion(q)
  v.y -= WATCH.eye[0] * z.size
  v.z -= WATCH.eye[1] * z.size
  const yaw = Math.atan2(v.x, v.z),
    up = Math.atan2(v.y, Math.hypot(v.x, v.z))
  return { face: Math.hypot(yaw, up), eyes: Math.hypot(yaw - z.gaze[0], up - z.gaze[1]) }
}

describe.each([
  ['free', false],
  ['captured', true],
] as const)('with the %s motion', (_, own) => {
  it.skipIf(own && !captured)('they watch you from afar, and the eyes find you before the head does', () => {
    const face: number[] = [],
      sight: number[] = []
    let late = 0,
      first = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = stage({ seed, captured: own, boards: 6 })
      for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id, 'walk', 1e9)
      for (let i = 0; i < 60 * 25; i++) {
        s.player.health = 100
        s.step()
        for (const z of s.sim.list as Drowned[]) {
          if ((z.state !== 'window' && z.state !== 'outside') || z.since < 1) continue
          const p = past(s, z),
            d = z.position.distanceTo(s.player.position)
          if (d > 5.5 && d < 13) {
            face.push(p.face)
            sight.push(p.eyes)
          }
          expect(Math.abs(z.gaze[0])).toBeLessThanOrEqual(WATCH.side)
          expect(Math.abs(z.gaze[1])).toBeLessThanOrEqual(WATCH.updown)
        }
      }
      // You step aside: a tenth of a second later the eyes have come nearer to you than the face has.
      const z = s.sim.list[0] as Drowned
      s.player.position.x += 1.2
      const a = past(s, z)
      for (let i = 0; i < 6; i++) s.step()
      const b = past(s, z)
      late++
      if (a.eyes - b.eyes > a.face - b.face - 0.02) first++
    }
    expect(face.length).toBeGreaterThan(5000)
    expect(middle(face)).toBeLessThan(0.38)
    expect(middle(sight)).toBeLessThan(0.05)
    expect(sight[Math.floor(sight.length * 0.9)]).toBeLessThan(0.3)
    expect(first).toBeGreaterThanOrEqual(late - 1)
  })

  it.skipIf(own && !captured)('one stops and listens, quite still, then its face is on you and it comes', () => {
    let times = 0,
      calm = 0
    for (let seed = 1; seed <= 12; seed++) {
      const s = stage({ seed, captured: own, boards: 0, walk: true }),
        was = new Map<number, { at: number; turn: number }>(),
        gone = new Map<number, THREE.Vector3>()
      const about = new Set<number>()
      let n = 0,
        over = -99
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 90 === 0 && s.sim.alive < 6) s.spawn(s.world.windows[n++ % 3].id, 'walk', 1e9)
        s.step()
        let at = 0
        for (const z of s.sim.list as Drowned[]) {
          let w = was.get(z.id)
          if (z.hark === 1 && !about.has(z.id)) {
            // It has not seen you: something is between you, or it faces away.
            about.add(z.id)
            s.player.eye(eye)
            v.set(z.wp[B.head * 3], z.wp[B.head * 3 + 1], z.wp[B.head * 3 + 2])
            const far = v.sub(eye).length(),
              wall = s.world.ray(eye, v.normalize(), far),
              x = s.player.position.x - z.position.x,
              w = s.player.position.z - z.position.z,
              ahead = -(x * Math.sin(z.yaw) + w * Math.cos(z.yaw)) / Math.hypot(x, w)
            expect(!!wall || Math.acos(ahead) > LISTEN.side - 0.05).toBe(true)
          } else if (!z.hark) about.delete(z.id)
          if (z.hark === 2) {
            at++
            if (!w) {
              was.set(z.id, (w = { at: s.ctx.now, turn: past(s, z).face }))
              expect(s.ctx.now - over).toBeGreaterThan(LISTEN.pause[0])
              expect(s.sim.alive).toBeGreaterThanOrEqual(LISTEN.up)
            }
            expect(z.state).toBe('chase')
            const g = gone.get(z.id)
            if (g && s.ctx.now - w!.at > 0.5)
              expect(Math.hypot(z.position.x - g.x, z.position.z - g.z) * 60).toBeLessThan(0.25)
            gone.set(z.id, z.position.clone())
          } else if (w) {
            // It is over: how long it took, and whether it growled before it came.
            const took = s.ctx.now - w.at
            was.delete(z.id)
            gone.delete(z.id)
            over = s.ctx.now
            times++
            expect(took).toBeLessThan(LISTEN.still[1] + LISTEN.snap + 0.1)
            if (z.state === 'chase') {
              calm++
              expect(
                s.log.some(
                  l =>
                    l.name === 'zombie:growl' &&
                    (l.e as { id: number }).id === z.id &&
                    s.ctx.now - l.t < LISTEN.snap + 0.1,
                ),
              ).toBe(true)
              expect(past(s, z).face).toBeLessThan(0.75)
            }
          }
        }
        expect(at).toBeLessThanOrEqual(1)
      }
    }
    expect(times).toBeGreaterThan(3)
    expect(times).toBeLessThan(12 * 5)
    expect(calm).toBeGreaterThan(times / 2)
  })

  it.skipIf(own && !captured)('a hand comes over the sill and lies there before the body follows', () => {
    let times = 0,
      right = 0
    for (let seed = 1; seed <= 90 && times < 12; seed++) {
      const s = stage({ seed, captured: own, boards: 0 }),
        w = s.world.windows.find(o => o.sill > 0.6)!
      s.player.position.copy(w.inside)
      s.player.position.lerp(new THREE.Vector3(0, w.inside.y, 0), 0.3)
      if (s.player.position.distanceTo(w.inside) < 2.4)
        s.player.position.copy(w.inside).addScaledVector(v.copy(w.inside).sub(w.position).setY(0).normalize(), 2.4)
      s.spawn(w.id, 'walk', 1e9)
      const z = s.sim.list[0] as Drowned,
        sill = w.position.y + w.sill,
        nx = w.inside.x - w.position.x,
        nz = w.inside.z - w.position.z,
        l = Math.hypot(nx, nz)
      let alone = 0,
        hold = 0,
        began = false
      for (let i = 0; i < 60 * 25 && z.state !== 'chase'; i++) {
        s.step()
        if (z.creep <= 0) {
          if (began) break
          continue
        }
        const deep = (b: number) => (z.wp[b * 3] - w.position.x) * nx + (z.wp[b * 3 + 2] - w.position.z) * nz
        if (!began) {
          began = true
          expect(z.palm).toBe(deep(B.armR) > deep(B.armL))
          if (z.palm) right++
        } // the arm that is nearer
        const h = (z.palm ? B.handR : B.handL) * 3,
          inside = ((z.wp[h] - w.position.x) * nx + (z.wp[h + 2] - w.position.z) * nz) / l,
          on = inside > -0.25 && inside < 0.1 && Math.abs(z.wp[h + 1] - sill) < 0.16,
          head = z.wp[B.head * 3 + 1]
        for (const b of [B.handL, B.handR, B.foreL, B.foreR, B.head])
          expect(
            z.creep > 0.45 &&
              ((z.wp[b * 3] - w.position.x) * nx + (z.wp[b * 3 + 2] - w.position.z) * nz) / l > -0.04 &&
              z.wp[b * 3 + 1] < sill - 0.07,
          ).toBe(false) // nothing comes through the wall below it
        if (on) {
          hold += 1 / 60
          if (head < sill - 0.1) alone += 1 / 60
        }
      }
      if (began) {
        times++
        expect(hold).toBeGreaterThan(0.8)
        expect(alone).toBeGreaterThan(0.6)
        for (let i = 0; i < 60 * 8 && z.state !== 'chase'; i++) s.step()
        expect(z.state).toBe('chase')
      }
    }
    expect(times).toBe(12)
    expect(right).toBeGreaterThan(0)
    expect(right).toBeLessThan(12)
  })

  it.skipIf(own && !captured)(
    'wherever you stand inside an open window, its hand comes once at most, and it comes in unless it can reach you from there',
    () => {
      for (const far of [0.9, 1.5, 1.6, 1.7, 1.8, 1.9, 2.4])
        for (let seed = 1; seed <= 6; seed++) {
          const s = stage({ seed, captured: own, boards: 0 }),
            w = s.world.windows.find(o => o.sill > 0.6)!
          v.copy(w.inside).sub(w.position).setY(0).normalize()
          s.player.position.copy(w.position).addScaledVector(v, far)
          s.spawn(w.id, 'walk', 1e9)
          const z = s.sim.list[0] as Drowned
          z.seed = ((seed / 7) * SILL.share) / 6113 // the one that sends its hand first
          let starts = 0,
            was = 0
          for (let i = 0; i < 60 * 40 && z.state !== 'chase'; i++) {
            s.player.health = 100
            s.step()
            if (z.creep > 0 && was <= 0) starts++
            was = z.creep
          }
          expect(starts, `from ${far} m`).toBeLessThanOrEqual(1)
          if (far > WINDOW.through) expect(z.state, `from ${far} m`).toBe('chase')
        }
    },
  )

  it.skipIf(own && !captured)('you at the window, a board or a shot end that, without a jump', () => {
    let times = 0,
      shot = 0
    for (let seed = 1; seed <= 90 && times < 6; seed++) {
      const s = stage({ seed, captured: own, boards: 0 }),
        w = s.world.windows.find(o => o.sill > 0.6)!
      v.copy(w.inside).sub(w.position).setY(0).normalize()
      s.player.position.copy(w.inside).addScaledVector(v, 2.4)
      s.spawn(w.id, 'walk', 1e9)
      const z = s.sim.list[0] as Drowned
      for (let i = 0; i < 60 * 25 && z.creep < 1; i++) s.step()
      if (z.creep < 1) continue
      const how = times % 3
      if (how === 0) s.player.position.copy(w.position).addScaledVector(v, 0.9)
      else if (how === 1) s.boards.set(w.id, 1)
      else {
        z.health = 1
        const h = (z.palm ? B.handR : B.handL) * 3,
          hit = s.sim
            .ray(new THREE.Vector3(z.wp[h], z.wp[h + 1] + 1, z.wp[h + 2]), new THREE.Vector3(0, -1, 0), 2)
            .find(o => o.id === z.id)
        if (!hit) continue
        shot++
        s.sim.damage(hit, 50, { weapon: 'x', dir: v.clone().negate(), push: 3, by: 'gun' })
        expect(z.alive).toBe(false)
      }
      times++
      const last = z.wp.slice()
      let jump = 0
      for (let i = 0; i < 90 && s.sim.list.includes(z); i++) {
        s.step()
        for (let b = 0; b < 23; b++)
          jump = Math.max(
            jump,
            Math.hypot(z.wp[b * 3] - last[b * 3], z.wp[b * 3 + 1] - last[b * 3 + 1], z.wp[b * 3 + 2] - last[b * 3 + 2]),
          )
        last.set(z.wp)
      }
      expect(jump).toBeLessThan(0.3)
      for (const x of z.wp) expect(Number.isFinite(x)).toBe(true)
      if (how < 2) {
        expect(z.creep).toBe(0)
        expect(z.state).toBe('window')
        expect(z.position.y).toBeGreaterThan(w.position.y - 0.02)
      }
    }
    expect(times).toBe(6)
    expect(shot).toBe(2)
  })

  /** A few of them, late enough, and one of those on its feet is thrown down and plays dead. Null when none came to be thrown. */
  function thrown(seed: number, tide = 1) {
    const s = stage({ seed, captured: own, boards: 0 })
    s.rules.tide = tide
    for (let i = 0; i < 5; i++) s.spawn(s.world.windows[i % 3].id, 'walk', 1e9)
    let z: Drowned | undefined
    for (let i = 0; i < 60 * 40 && !z; i++) {
      s.step()
      if (s.ctx.now > CORPSE.first + 0.5) z = (s.sim.list as Drowned[]).find(o => o.state === 'chase' && o.since > 0.5)
    }
    if (!z) return null
    z.seed = (0.5 / 8513) * CORPSE.share // the one that does it
    const at = new THREE.Vector3(z.wp[B.spine3 * 3], z.wp[B.spine3 * 3 + 1], z.wp[B.spine3 * 3 + 2]),
      dir = at.clone().sub(s.player.position).setY(0).normalize(),
      hit = s.sim.ray(at.clone().addScaledVector(dir, -1.5), dir, 3).find(h => h.id === z.id)
    if (!hit) return null
    s.sim.damage(hit, 30, { weapon: 'x', dir, push: 8, by: 'gun' })
    return z.feign === 1 ? { s, z } : null
  }
  /** You stand beside its nearer shoulder, on the side of the middle of the room. */
  function step(s: ReturnType<typeof stage>, z: Drowned, far: number) {
    const a = B.armL * 3,
      x = (z.wp[a] + z.wp[a + 9]) / 2,
      w = (z.wp[a + 2] + z.wp[a + 11]) / 2,
      l = Math.hypot(x, w - 1) || 1
    s.player.position.set(x - (x / l) * far, 0, w - ((w - 1) / l) * far)
  }

  it.skipIf(own && !captured)(
    'one that was thought dead growls and twitches at least 0.6 s before it takes you by the ankle, on every tide',
    () => {
      for (const tide of [1, 60]) {
        let times = 0,
          hits = 0,
          least = 9
        for (let seed = 1; seed <= 24; seed++) {
          const t = thrown(seed, tide)
          if (!t) continue
          const { s, z } = t
          if (tide > 1) expect(z.quick).toBe(QUICKER.most)
          s.player.position.set(z.position.x, 0, z.position.z + (z.position.z > 0 ? -4 : 4))
          s.run(1.6)
          if (z.feign !== 1) continue
          const old = z.wp.slice()
          let growl = -1,
            blow = -1,
            hit = false,
            moved = 0 // the pose before the step in which it growls
          for (let i = 0; i < 60 * 5 && blow < 0; i++) {
            if (z.feign === 1) {
              step(s, z, 0.6)
              old.set(z.wp)
            }
            s.log.length = 0
            s.step()
            for (const l of s.log) {
              const e = l.e as { id: number; mood?: string; hit?: boolean }
              if (e.id !== z.id) continue
              if (l.name === 'zombie:growl' && e.mood === 'attack' && growl < 0) growl = l.t
              if (l.name === 'zombie:swing') {
                blow = l.t
                hit = !!e.hit
              }
            }
            if (growl >= 0 && s.ctx.now - growl < 0.1)
              for (let b = B.thighL * 3; b < 69; b++) moved = Math.max(moved, Math.abs(z.wp[b] - old[b])) // the twitch, right with the growl: in the legs, which the lifted hand does not move
          }
          if (growl < 0) continue
          times++
          if (hit) hits++
          expect(z.alive).toBe(true)
          expect(blow).toBeGreaterThan(0)
          expect(blow - growl).toBeGreaterThanOrEqual(0.6)
          least = Math.min(least, blow - growl)
          expect(moved).toBeGreaterThan(0.03)
        }
        expect(times).toBeGreaterThanOrEqual(8)
        expect(hits).toBeGreaterThan(times / 2)
        expect(least).toBeGreaterThanOrEqual(CORPSE.wind - 0.02)
      }
    },
  )

  it.skipIf(own && !captured)('a shot from right above does not shove one that lies there', () => {
    let seen = 0
    for (let seed = 1; seed <= 24 && seen < 4; seed++) {
      const shove = (dir: THREE.Vector3) => {
        const t = thrown(seed)
        if (!t) return -1
        const { s, z } = t
        s.player.position.set(z.position.x, 0, z.position.z + (z.position.z > 0 ? -4 : 4))
        s.run(1.6)
        if (z.feign !== 1) return -1
        const hit = s.sim
          .ray(new THREE.Vector3(z.wp[9], z.wp[10] + 1, z.wp[11]), new THREE.Vector3(0, -1, 0), 2)
          .find(o => o.id === z.id)
        if (!hit) return -1
        const x = z.fall.x[0],
          q = z.fall.x[2]
        s.sim.damage(hit, 1, { weapon: 'x', dir, push: 9, by: 'gun' })
        s.run(0.15)
        return Math.hypot(z.fall.x[0] - x, z.fall.x[2] - q)
      }
      const level = shove(new THREE.Vector3(1, 0, 0)),
        steep = shove(new THREE.Vector3(0.05, -1, 0).normalize())
      if (level < 0) continue
      seen++
      expect(steep).toBeLessThan(level * 0.3)
    }
    expect(seen).toBe(4)
  })

  it.skipIf(own && !captured)(
    'you can step out of its reach, shoot it where it lies, or leave it: then it gets up by itself',
    () => {
      let away = 0,
        shot = 0,
        left = 0
      for (let seed = 1; seed <= 24; seed++) {
        const t = thrown(seed)
        if (!t) continue
        const { s, z } = t,
          alive = s.sim.alive
        s.player.position.set(z.position.x, 0, z.position.z + (z.position.z > 0 ? -4 : 4))
        if (seed % 3 === 0) {
          // left alone: it lies for a few seconds and gets up
          let lay = 0
          while (z.state === 'stagger' && z.feign && lay < 12) {
            s.step()
            lay += 1 / 60
            if (z.position.distanceTo(s.player.position) < 2)
              s.player.position.z += z.position.z > s.player.position.z ? -0.1 : 0.1
          }
          expect(lay).toBeGreaterThan(3)
          expect(lay).toBeLessThan(7.1)
          s.run(3)
          expect(z.alive).toBe(true)
          expect(z.state).not.toBe('dying')
          left++
          continue
        }
        s.run(1.6)
        if (z.feign !== 1) continue
        if (seed % 3 === 1) {
          // found out
          const health = z.health,
            h = s.sim
              .ray(new THREE.Vector3(z.wp[9], z.wp[10] + 1, z.wp[11]), new THREE.Vector3(0, -1, 0), 2)
              .find(o => o.id === z.id)
          if (!h) continue
          s.sim.damage(h, 20, { weapon: 'x', dir: new THREE.Vector3(0, -1, 0), push: 1, by: 'gun' })
          expect(z.health).toBeLessThan(health)
          expect(z.feign).toBe(0)
          expect(s.sim.alive).toBe(alive)
          shot++
          continue
        }
        step(s, z, 0.6)
        for (let i = 0; i < 60 && z.feign === 1; i++) s.step()
        if ((z.feign as number) !== 2) continue
        s.log.length = 0
        s.run(0.3)
        const p = s.player.position,
          a = (z.palm ? B.armR : B.armL) * 3,
          x = p.x - z.wp[a],
          w = p.z - z.wp[a + 2],
          l = Math.hypot(x, w) || 1
        for (let i = 0; i < 24; i++) {
          p.x += (x / l) * 0.05
          p.z += (w / l) * 0.05
          s.step()
        }
        s.run(0.5)
        expect(
          s.log.filter(
            o => o.name === 'zombie:swing' && (o.e as { id: number }).id === z.id && (o.e as { hit: boolean }).hit,
          ).length,
        ).toBe(0)
        away++
      }
      expect(away).toBeGreaterThan(1)
      expect(shot).toBeGreaterThan(1)
      expect(left).toBeGreaterThan(1)
    },
  )
})

it('of the last few, none plays dead and none waits to listen', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = stage({ seed, boards: 0 })
    for (let i = 0; i < Math.min(LISTEN.up, CORPSE.up) - 1; i++) s.spawn(s.world.windows[i % 3].id, 'walk', 1e9)
    for (let i = 0; i < 60 * 40; i++) {
      s.step()
      if (i % 200 === 199)
        for (const z of s.sim.list as Drowned[])
          if (z.state === 'chase') {
            const o = new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11] + 1),
              d = new THREE.Vector3(0, 0, -1),
              h = s.sim.ray(o, d, 3).find(h => h.id === z.id)
            if (h) s.sim.damage(h, 1, { weapon: 'x', dir: d, push: 8, by: 'gun' })
          }
      for (const z of s.sim.list as Drowned[]) {
        expect(z.feign).toBe(0)
        expect(z.hark).toBe(0)
      }
    }
  }
})
