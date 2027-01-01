import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { STEP, type ZombieHit } from '../../src/contract.ts'
import { B, BONES, place, Pose, rotate, sample, solve, type Body } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { readSwings, Swings, SWINGS } from '../../src/zombies/swing.ts'
import { files, stage } from './stage.ts'

const { rig, clips } = files(),
  named = (n: string) => rig.bodies.find(b => b.name === n)!
/** A body that stands, in the pose of a clip, bowed about its hips and turned as asked. */
function stand(body: Body, o: { x?: number; z?: number; yaw?: number; bow?: number; thigh?: number; y?: number } = {}) {
  const wq = new Float32Array(BONES * 4),
    wp = new Float32Array(BONES * 3),
    p = new Pose(),
    layer = new Float32Array(69)
  p.p[1] = body.rest[1] / body.hip
  layer[B.spine1 * 3] = o.bow ?? 0
  layer[B.thighL * 3] = -(o.thigh ?? 0)
  solve(rig, body, p, layer, 0.4, 0.4, 1, wq, wp)
  place(wq, wp, o.x ?? 0, o.y ?? 0, o.z ?? 0, o.yaw ?? 0)
  return { wq, wp }
}
/** Where the end of what hangs there points, in the world. */
const points = (s: Swings, body: Body, k: number) => {
  const o = new Float32Array(3),
    d = body.swings[k].dir
  rotate(s.wq, k * 4, d[0], d[1], d[2], o, 0)
  return o
}
const root = (s: Swings, at: { wq: Float32Array; wp: Float32Array }, body: Body, k: number, size = 1): number[] => {
  const h = body.swings[k],
    up = h.on - BONES,
    b = h.on * 3,
    o = new Float32Array(3),
    from = up < 0 ? body.rest.subarray(b, b + 3) : body.swings[up].at,
    p = up < 0 ? at.wp.subarray(b, b + 3) : root(s, at, body, up, size)
  rotate(
    up < 0 ? at.wq : s.wq,
    (up < 0 ? h.on : up) * 4,
    (h.at[0] - from[0]) * size,
    (h.at[1] - from[1]) * size,
    (h.at[2] - from[2]) * size,
    o,
    0,
  )
  return [o[0] + p[0], o[1] + p[1], o[2] + p[2]]
}
const which = (body: Body, name: string) => {
  const k = body.swings.findIndex(h => h.name === name)
  expect(k, `${body.name} has ${name}`).toBeGreaterThanOrEqual(0)
  return k
}

describe('what swings', () => {
  it('is known for every body: hair, hems, ropes and weed, each hanging down from a bone', () => {
    for (const b of rig.bodies) {
      expect(b.swings.length).toBeGreaterThan(4)
      expect(b.swings.length).toBeLessThanOrEqual(SWINGS)
      for (const [k, h] of b.swings.entries()) {
        expect(h.on, 'a bone, or one before it').toBeLessThan(BONES + k)
        expect(h.dir[1]).toBeLessThan(-0.5)
        expect(Math.hypot(...h.out)).toBeCloseTo(1, 5)
      }
    }
    which(named('gutter'), 'beard')
    for (const [n, h] of [
      ['gutter', 'rope'],
      ['stoker', 'rope'],
      ['diver', 'hose'],
    ]) {
      const b = named(n),
        k = which(b, h),
        l = b.swings[which(b, `${h}2`)]
      expect(l.on).toBe(BONES + k)
      expect(l.back).toBe(b.swings[k].back)
    }
    which(named('packer'), 'hemF')
    which(named('packer'), 'hemB')
    which(named('diver'), 'hose')
    which(named('stoker'), 'scarf')
    which(named('clerk'), 'hairB')
  })
  it('a file from before has none, and a name that nobody knows is an error', () => {
    const rest = new Float32Array(BONES * 3)
    expect(readSwings(undefined, rest)).toEqual([])
    expect(() => readSwings([{ name: 'tail', on: 0, at: [0, 1, 0], tip: [0, 0, 0] }], rest)).toThrow('tail')
  })
  it.each(['bodies', 'close'])(
    '%s.glb: the weights of every corner add up, and hang on joints that this body has',
    name => {
      const file = readFileSync(`public/zombies/${name}.glb`),
        n = file.readUInt32LE(12),
        g = JSON.parse(file.toString('utf8', 20, 20 + n)) as {
          meshes: { name: string; primitives: { attributes: Record<string, number> }[] }[]
          accessors: { bufferView: number; count: number }[]
          bufferViews: { byteOffset?: number }[]
        }
      const bytes = (k: number) => {
        const a = g.accessors[k],
          at = 28 + n + (g.bufferViews[a.bufferView].byteOffset ?? 0)
        return file.subarray(at, at + a.count * 4)
      }
      for (const m of g.meshes) {
        const b = Number(/\d/.exec(m.name)![0]),
          all = BONES + rig.bodies[b].swings.length,
          J = bytes(m.primitives[0].attributes.JOINTS_0),
          W = bytes(m.primitives[0].attributes.WEIGHTS_0),
          used = new Set<number>()
        let wrong = 0
        for (let i = 0; i < J.length; i += 4) {
          let sum = 0
          for (let k = i; k < i + 4; k++) {
            sum += W[k]
            if (W[k]) {
              if (J[k] >= all) wrong++
              used.add(J[k])
            }
          }
          if (sum !== 255) wrong++
        }
        expect(wrong, m.name).toBe(0)
        if (name === 'bodies')
          for (let k = BONES; k < all; k++)
            expect(used.has(k), `${m.name}: something hangs on ${rig.bodies[b].swings[k - BONES].name}`).toBe(true)
      }
    },
  )
})

describe('how it swings', () => {
  it('comes to rest under one that stands still, and costs nothing from then on', () => {
    for (const body of rig.bodies) {
      const s = new Swings(),
        at = stand(body)
      for (let i = 0; i < 60 * 12 && !s.rests; i++) s.step(body, 1, at.wq, at.wp, 0, STEP, true)
      expect(s.rests, body.name).toBe(true)
      const was = s.wq.slice()
      at.wq.fill(NaN)
      s.step(body, 1, at.wq, at.wp, 0, STEP, true)
      expect(s.wq).toEqual(was)
      expect(s.pq).toEqual(was)
    }
  })
  it('hangs down when the body bows: in front off the chest, behind on the back', () => {
    const body = named('deckhand'),
      s = new Swings(),
      at = stand(body, { bow: 0.9 })
    for (let i = 0; i < 400; i++) s.step(body, 1, at.wq, at.wp, 0, STEP)
    const front = which(body, 'weed0'),
      behind = which(body, 'weed1'),
      out = new Float32Array(3)
    expect(points(s, body, front)[1]).toBeLessThan(-0.93)
    const h = body.swings[behind],
      r = root(s, at, body, behind),
      d = points(s, body, behind)
    rotate(at.wq, h.back * 4, h.out[0], h.out[1], h.out[2], out, 0)
    // The line along the back, which it lies on: not in it, nowhere on its way, though it slides to the side.
    const along = h.under.map(m => {
        const e = new Float32Array(3)
        rotate(at.wq, m.bone * 4, m.at[0], m.at[1], m.at[2], e, 0)
        return [0, 1, 2].map(k => e[k] + at.wp[m.bone * 3 + k] - r[k])
      }),
      l = along.map(a => Math.hypot(...a)),
      dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    expect(l[2]).toBeGreaterThan(0.3)
    const e = along[2],
      n = [0, 1, 2].map(k => out[k] - (e[k] * dot(out, e)) / l[2] ** 2),
      w = Math.hypot(...n),
      clear = (v: ArrayLike<number>) => dot(v, n) / w
    expect(clear(along[0]) / l[0], 'the back is round').toBeGreaterThan(0.05)
    for (let k = 0; k < 3; k++) expect(clear(d), `point ${k}`).toBeGreaterThan(clear(along[k]) / l[k] - 1e-3)
    expect(dot(d, e) / l[2]).toBeGreaterThan(0.7)
  })
  it('stays behind when it starts to run, and goes on when it stops', () => {
    const body = named('deckhand'),
      s = new Swings(),
      k = which(body, 'rope')
    let z = 0,
      v = 0,
      last = 0,
      ahead = 0
    const step = (to: number) => {
      v += Math.max(-9 * STEP, Math.min(9 * STEP, to - v))
      z += v * STEP
      const at = stand(body, { z })
      s.step(body, 1, at.wq, at.wp, 0, STEP)
      return points(s, body, k)[2]
    }
    for (let i = 0; i < 120; i++) step(0)
    const rest = step(0)
    for (let i = 0; i < 25; i++) last = Math.min(last || 9, step(4))
    for (let i = 0; i < 120; i++) step(4)
    for (let i = 0; i < 40; i++) ahead = Math.max(ahead, step(0))
    expect(last).toBeLessThanOrEqual(rest + 0.01)
    expect(ahead).toBeGreaterThan(rest + 0.3)
    // The same behind: weed on the back leaves it when the body runs.
    const w = which(body, 'weed1'),
      t = new Swings()
    z = v = 0
    let off = 0
    const back = (to: number) => {
      v += Math.max(-9 * STEP, Math.min(9 * STEP, to - v))
      z += v * STEP
      const at = stand(body, { z })
      t.step(body, 1, at.wq, at.wp, 0, STEP)
      return points(t, body, w)[2]
    }
    for (let i = 0; i < 120; i++) back(0)
    const flat = back(0)
    for (let i = 0; i < 25; i++) off = Math.min(off, back(4))
    expect(off).toBeLessThan(flat - 0.3)
  })
  it('a thigh that comes forward takes the hem along, and only the one before it', () => {
    const body = named('packer'),
      s = new Swings(),
      still = stand(body),
      at = stand(body, { thigh: 0.8 })
    for (let i = 0; i < 200; i++) s.step(body, 1, still.wq, still.wp, 0, STEP)
    const front = which(body, 'hemF'),
      behind = which(body, 'hemB'),
      a = points(s, body, front)[2],
      b = points(s, body, behind)[2]
    for (let i = 0; i < 200; i++) s.step(body, 1, at.wq, at.wp, 0, STEP)
    expect(points(s, body, front)[2]).toBeGreaterThan(a + 0.4)
    expect(Math.abs(points(s, body, behind)[2] - b)).toBeLessThan(0.08)
  })
  it('a rope and weed about the hips lie over a lifted thigh and hang down beside it, not in it and not like a stick above it', () => {
    let over = 0
    for (const body of rig.bodies)
      for (const thigh of [0, 0.7, 1.5])
        for (const bow of [0, 0.6]) {
          const s = new Swings(),
            at = stand(body, { thigh, bow })
          for (let i = 0; i < 400; i++) s.step(body, 1, at.wq, at.wp, 0, STEP)
          body.swings.forEach((h, k) => {
            if (!h.round.length) return
            const r = root(s, at, body, k),
              d = points(s, body, k)
            let gap = 9
            for (const c of h.round)
              for (const share of [0.4, 0.7, 1]) {
                // How far that place is from the middle of a thigh, the hips or the trunk.
                const a = c.from * 3,
                  b = c.to * 3,
                  p = [0, 1, 2].map(i => r[i] + d[i] * h.long * share - at.wp[a + i]),
                  u = [0, 1, 2].map(i => at.wp[b + i] - at.wp[a + i]),
                  t = Math.min(
                    1,
                    Math.max(0, (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2)),
                  )
                gap = Math.min(gap, Math.hypot(p[0] - u[0] * t, p[1] - u[1] * t, p[2] - u[2] * t) - c.r)
              }
            const name = `${body.name} ${h.name}, thigh ${thigh}, bow ${bow}`
            expect(gap, name).toBeGreaterThan(-0.04)
            if (d[1] > -0.9) {
              over++
              expect(gap, `${name}: it lies on something`).toBeLessThan(0.03)
            }
          })
        }
    expect(over).toBeGreaterThan(3)
  })
  it('what a fall throws up collapses at once, and does not stand there like a stick', () => {
    const thrown = (name: string, what: string, limp: boolean) => {
      // How many steps until it is down, from almost straight up.
      const body = {
          ...named(name),
          swings: named(name).swings.map(h => ({ ...h, most: 3, limp: limp ? h.limp : 0 })),
        },
        k = which(body, what),
        s = new Swings(),
        at = stand(body),
        q = s as unknown as { x: Float32Array; o: Float32Array; root: Float32Array }
      let n = 0
      for (let i = 0; i < 200; i++) s.step(body, 1, at.wq, at.wp, 0, STEP)
      const h = body.swings[k],
        out = new Float32Array(3)
      rotate(at.wq, h.back * 4, h.out[0], h.out[1], h.out[2], out, 0)
      for (let i = 0; i < 3; i++)
        q.x[k * 3 + i] = q.o[k * 3 + i] = q.root[k * 3 + i] + (i === 1 ? 0.97 : 0.24 * out[i]) * h.long
      for (; n < 200; n++) {
        s.step(body, 1, at.wq, at.wp, 0, STEP)
        if (points(s, body, k)[1] < 0.1) break
      }
      return n
    }
    for (const [n, w] of [
      ['deckhand', 'weed0'],
      ['deckhand', 'weed1'],
      ['stoker', 'weed1'],
      ['clerk', 'weed1'],
    ]) {
      const steps = thrown(n, w, true)
      expect(steps, `${n} ${w}`).toBeLessThan(15)
      expect(steps).toBeLessThan(thrown(n, w, false))
    }
  })
  it('on the dead nothing stands up', () => {
    let seen = 0,
      early = 0
    for (let seed = 0; seed < 6; seed++) {
      const s = stage({ seed, boards: 0, walk: true })
      s.player.health = 1e9
      for (const w of s.world.windows.slice(0, 6)) s.spawn(w.id, 'run', 300)
      s.run(9)
      s.sim.list.forEach((z, k) => {
        const a = k * 1.7 + seed,
          dir = s.player.position.clone().set(Math.sin(a), -0.1, Math.cos(a)).normalize()
        s.sim.damage(
          {
            id: z.id,
            part: 'torso',
            point: dir.clone().set(z.wp[9], z.wp[10], z.wp[11]),
            normal: dir,
            distance: 3,
          } as ZombieHit,
          5000,
          { dir, push: 4, weapon: 'sidearm', by: 'gun' },
        )
      })
      const up = (z: Drowned, k: number) => points(z.swings, rig.bodies[z.body], k)[1]
      s.run(2.5)
      for (const z of s.sim.list as Drowned[])
        if (!z.alive)
          rig.bodies[z.body].swings.forEach((_, k) => {
            if (up(z, k) >= 0.8) early++
          })
      s.run(3)
      for (const z of s.sim.list)
        if (!z.alive)
          rig.bodies[z.body].swings.forEach((h, k) => {
            seen++
            expect(
              points(z.swings, rig.bodies[z.body], k)[1],
              `${seed}: ${rig.bodies[z.body].name} ${h.name}`,
            ).toBeLessThan(0.8)
          })
    }
    expect(seen).toBeGreaterThan(150)
    expect(early, 'strands that a fall threw up and that have yet to tip over').toBeLessThan(2)
  })
  it('on those that lie everything lies on them, or falls off, and does not stand in the air', () => {
    // From joint to joint, how thick: what a strand can lie on.
    const flesh: [number, number, number][] = [
      [P.pelvis, P.chest, 0.12],
      [P.armL, P.armR, 0.09],
      [P.thighL, P.thighR, 0.1],
      [P.neck, P.top, 0.085],
      [P.armL, P.foreL, 0.055],
      [P.foreL, P.handL, 0.045],
      [P.armR, P.foreR, 0.055],
      [P.foreR, P.handR, 0.045],
      [P.thighL, P.calfL, 0.08],
      [P.calfL, P.footL, 0.055],
      [P.thighR, P.calfR, 0.08],
      [P.calfR, P.footR, 0.055],
    ]
    let seen = 0,
      stiff = 0,
      slept = 0,
      rested = 0,
      late = 0
    const l = new THREE.Line3(),
      c = new THREE.Vector3(),
      end = new THREE.Vector3()
    for (let seed = 1; seed <= 12; seed++) {
      const s = stage({ seed, boards: 0 }),
        since = new Map<number, number>(),
        done = new Set<number>()
      let n = 0
      s.run(20, () => {
        const p = s.player.position,
          all = s.sim.list as Drowned[]
        n++
        if (n % 45 === 1) s.spawn('w1', 'run', 100)
        if (n % 20 === 0)
          for (const z of all)
            if (z.alive && Math.hypot(z.wp[0] - p.x, z.wp[2] - p.z) < 2.6) {
              const dir = new THREE.Vector3(z.wp[0] - p.x, 0, z.wp[2] - p.z).normalize()
              s.sim.damage(
                {
                  id: z.id,
                  part: 'torso',
                  point: new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11]),
                  normal: dir.clone().negate(),
                  distance: 1,
                } as ZombieHit,
                5000,
                { dir, push: 2.4, weapon: 'x', by: 'gun' },
              )
              break
            }
        for (const z of all)
          if (!z.alive && z.fade === 0 && !done.has(z.id)) {
            if (!z.fall.asleep) {
              since.delete(z.id)
              continue
            }
            if (!since.has(z.id)) {
              since.set(z.id, s.ctx.now)
              slept++
            }
            if (!z.swings.rests) continue
            done.add(z.id)
            rested++
            if (s.ctx.now - since.get(z.id)! > 2.5) late++
            const body = rig.bodies[z.body]
            body.swings.forEach((h, k) => {
              const d = points(z.swings, body, k),
                r = root(z.swings, z, body, k, z.size),
                floor = z.fall.floor[0]
              end.set(r[0] + d[0] * h.long * z.size, r[1] + d[1] * h.long * z.size, r[2] + d[2] * h.long * z.size)
              let gap = end.y - floor
              if (r[1] > floor + 0.02) expect(gap, `${body.name} ${h.name} under the floor`).toBeGreaterThan(-0.01)
              for (const o of all)
                if (!o.alive && o.fade < 0.3)
                  for (const [a, b, w] of flesh) {
                    l.start.fromArray(o.fall.x, a * 3)
                    l.end.fromArray(o.fall.x, b * 3)
                    gap = Math.min(gap, l.closestPointToPoint(end, true, c).distanceTo(end) - w * o.size)
                  }
              seen++
              if (gap > 0.08 && d[1] > -0.7) stiff++
            })
          }
      })
    }
    expect(seen).toBeGreaterThan(300)
    expect(stiff / seen, `${stiff} of ${seen} stand in the air`).toBeLessThan(0.02)
    expect(rested / slept, 'come to rest while they lie').toBeGreaterThan(0.7)
    expect(late / rested).toBeLessThan(0.15)
  }, 90000)
  it('goes over from one that stands to one that lies, and back, and nothing jumps', () => {
    for (const body of rig.bodies)
      for (const thigh of [0, 0.9]) {
        const s = new Swings(),
          at = stand(body, { thigh }),
          was = body.swings.map(() => new Float32Array(3))
        let most = 0
        const go = (n: number, down: boolean, count = true) => {
          for (let i = 0; i < n; i++) {
            s.step(body, 1, at.wq, at.wp, 0, STEP, false, down)
            body.swings.forEach((h, k) => {
              const d = points(s, body, k),
                w = was[k]
              if (count) most = Math.max(most, Math.hypot(d[0] - w[0], d[1] - w[1], d[2] - w[2]) * h.long)
              w.set(d)
            })
          }
        }
        go(400, false, false)
        go(1, true)
        const first = most
        go(120, true)
        go(1, false)
        go(120, false)
        expect(first, `${body.name}: the first step`).toBeLessThan(0.006)
        expect(most, body.name).toBeLessThan(0.035)
      }
    // What is asked about while one stands is asked about at once, and just as thick.
    for (const body of rig.bodies)
      for (const h of body.swings)
        for (const c of h.round)
          expect(h.lies.find(l => l.from === c.from && l.to === c.to)?.stood, `${body.name} ${h.name}`).toBe(c.r)
  })
  it('whatever is done to the body, nothing breaks off, turns over or goes through the floor', () => {
    for (const body of rig.bodies) {
      const s = new Swings(),
        clip = clips.get('run') ?? [...clips.values()][0],
        p = new Pose(),
        wq = new Float32Array(BONES * 4),
        wp = new Float32Array(BONES * 3),
        layer = new Float32Array(69)
      let x = 0,
        y = 0,
        yaw = 0,
        worst = 0,
        under = 0,
        off = 0
      for (let i = 0; i < 1500; i++) {
        const r = (k: number) => {
          const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
          return q - Math.floor(q) - 0.5
        }
        if (i % 97 === 0) {
          x = r(1) * 30
          y = r(2) * 6
        }
        if (i % 31 === 0) yaw += r(3) * 6
        x += r(4) * 0.3
        yaw += r(5) * 0.7
        layer[B.spine1 * 3] = Math.sin(i * 0.05) * 1.6
        layer[B.pelvis * 3 + 2] = Math.sin(i * 0.031) * 2.5
        layer[B.head * 3 + 1] = r(6)
        sample(clip, i * STEP, p)
        solve(rig, body, p, layer, 0.4, 0.4, 1.1, wq, wp)
        place(wq, wp, x, y, 0, yaw)
        s.step(body, 1.1, wq, wp, y, STEP)
        body.swings.forEach((h, k) => {
          const q = s.wq.subarray(k * 4, k * 4 + 4),
            l = Math.hypot(...q)
          off = Math.max(off, Math.abs(l - 1))
          const o = new Float32Array(3),
            up = h.on - BONES
          rotate(up < 0 ? wq : s.wq, (up < 0 ? h.on : up) * 4, h.dir[0], h.dir[1], h.dir[2], o, 0)
          const d = points(s, body, k)
          worst = Math.max(worst, Math.acos(Math.min(1, d[0] * o[0] + d[1] * o[1] + d[2] * o[2])) - h.most)
          const high = root(s, { wq, wp }, body, k, 1.1)[1] - y
          if (high > 0) under = Math.max(under, -(high + d[1] * h.long * 1.1))
        })
      }
      expect(off, body.name).toBeLessThan(1e-3)
      expect(under, body.name).toBeLessThan(0.02)
      expect(worst, body.name).toBeLessThan(1.8)
      expect([...s.wq].every(Number.isFinite)).toBe(true)
    }
  })
  it('somewhere else it hangs there at once, and does not fly there', () => {
    const body = named('stoker'),
      s = new Swings(),
      a = stand(body),
      b = stand(body, { x: 40, y: 3, yaw: 2 })
    for (let i = 0; i < 100; i++) s.step(body, 1, a.wq, a.wp, 0, STEP)
    s.reset()
    s.step(body, 1, b.wq, b.wp, 3, STEP)
    expect(s.pq).toEqual(s.wq)
    body.swings.forEach((_, k) => expect(points(s, body, k)[1]).toBeLessThan(-0.8))
    expect(root(s, b, body, 0)[0]).toBeGreaterThan(39)
  })
  it('is only for the eye: with and without it a run is the same', () => {
    const run = () => {
      const s = stage({ seed: 12, boards: 0, walk: true })
      s.player.health = 1e9
      for (const [i, w] of s.world.windows.slice(0, 4).entries())
        s.spawn(w.id, (['walk', 'run', 'sprint', 'walk'] as const)[i], 300)
      const all: number[] = []
      s.run(20, () => {
        for (const z of s.sim.list) all.push(z.position.x, z.position.z, ...z.wp.subarray(0, 45))
      })
      return { all, log: s.log, turns: s.sim.list.map(z => [...z.swings.wq]) }
    }
    const a = run(),
      stop = vi.spyOn(Swings.prototype, 'step').mockImplementation(() => {}),
      b = run()
    stop.mockRestore()
    expect(a.all.length).toBeGreaterThan(9000)
    expect(a.all).toEqual(b.all)
    expect(a.log).toEqual(b.log)
    expect(a.turns).not.toEqual(b.turns)
    expect(run().turns).toEqual(a.turns)
  })
})
describe('loose arms', () => {
  it('stay behind when it turns, and come to rest again', () => {
    const s = stage({ seed: 4, boards: 0 })
    s.player.health = 1e9
    const id = s.spawn(s.world.windows[0].id, 'walk', 300)!,
      z = s.sim.list.find(a => a.id === id)!,
      far = () => Math.hypot(z.spring[B.armL * 3], z.spring[B.armL * 3 + 2])
    for (let i = 0; i < 1500 && z.state !== 'chase'; i++) s.step()
    s.run(2)
    let most = 0
    z.stared = true
    s.player.position.set(z.position.x * 2 - s.player.position.x, 0, z.position.z * 2 - s.player.position.z)
    s.run(1.5, () => {
      most = Math.max(most, far())
    })
    expect(most).toBeGreaterThan(0.05)
    expect(most).toBeLessThan(0.7)
  })
})
