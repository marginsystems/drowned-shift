// No joint leaves its place in one picture: a jump is a step that is much longer than the one before and the one after it.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Gait } from '../../src/contract.ts'
import { B, BODY } from '../../src/zombies/motion.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, mulberry, stage } from './stage.ts'

/** The whole life of a few of them, three at a time, shot at every second and a half: head, chest, thigh and arm in turn. */
function lives(s: ReturnType<typeof stage>, gait: Gait, seconds: number, each: (z: Drowned) => void) {
  const eye = new THREE.Vector3()
  for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id, gait, 160)
  for (let i = 0; i < 60 * seconds; i++) {
    s.player.health = 100
    if (i % 97 === 50) {
      const z = s.sim.list.filter(z => z.alive)[((i / 97) | 0) % 3],
        b = [5, 3, 15, 8][((i / 97) | 0) % 4] * 3
      if (z) {
        s.player.eye(eye)
        const d = new THREE.Vector3(z.wp[b], z.wp[b + 1], z.wp[b + 2]).sub(eye).normalize(),
          hit = s.sim.ray(eye, d, 40)[0]
        if (hit) s.sim.damage(hit, 34, { dir: d, push: 3, weapon: 'sidearm', by: 'gun' })
      }
    }
    s.step()
    if (s.sim.list.filter(z => z.alive).length < 2) s.spawn(s.world.windows[i % 3].id, gait, 160)
    for (const z of s.sim.list as Drowned[]) each(z)
  }
}
function jumps(own: boolean, gait: Gait, seed: number, seconds: number) {
  const paths = new Map<number, Float32Array[]>(),
    out: { by: number; what: string }[] = []
  let steps = 0
  lives(stage({ seed, captured: own, walk: seed % 2 === 0, boards: 2 }), gait, seconds, z => {
    let p = paths.get(z.id)
    if (!p) paths.set(z.id, (p = []))
    p.push(Float32Array.from(z.wp.subarray(0, BODY * 3)))
    if (p.length > 4) p.shift()
    if (p.length < 4) return
    const far = (n: number, k: number) =>
      Math.hypot(p[n + 1][k] - p[n][k], p[n + 1][k + 1] - p[n][k + 1], p[n + 1][k + 2] - p[n][k + 2])
    steps++
    let by = 0,
      bone = 0
    for (let k = 0; k < BODY; k++) {
      const j = far(1, k * 3) - Math.max(far(0, k * 3), far(2, k * 3))
      if (j > by) {
        by = j
        bone = k
      }
    }
    if (by > 0.15) out.push({ by, what: `${by.toFixed(2)} m, bone ${bone}, ${z.state} ${z.clip.name}, seed ${seed}` })
  })
  return { out, steps }
}

describe.each([
  ['free', false],
  ['captured', true],
] as const)('with the %s motion', (_, own) => {
  it.skipIf(own && !captured).each(['walk', 'run', 'sprint', 'crawl'] as const)(
    'no joint jumps, from the sea to the grave: %s',
    gait => {
      let steps = 0
      const all = [1, 2, 3, 4]
        .flatMap(seed => {
          const j = jumps(own, gait, seed, 30)
          steps += j.steps
          return j.out
        })
        .sort((a, b) => b.by - a.by)
      expect(steps).toBeGreaterThan(8000)
      expect(all[0]?.by ?? 0, all[0]?.what).toBeLessThan(0.32)
      expect(all.length / steps, all.map(a => a.what).join('\n')).toBeLessThan(0.0006)
    },
  )
  it.skipIf(own && !captured)('one that starts to run gathers speed, and one that stops slows down first', () => {
    let starts = 0,
      stops = 0,
      faster = 0,
      slower = 0
    for (let seed = 1; seed <= 8; seed++) {
      const s = stage({ seed, captured: own, boards: 0 }),
        was = new Map<number, { x: number; z: number; v: number; clip: string; state: string }>()
      for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id, 'run', 1e6)
      for (let i = 0; i < 60 * 25; i++) {
        s.player.health = 100
        if (i % 240 === 0) s.player.position.set(i % 480 ? 8 : -3, 0, i % 480 ? 2.5 : 1)
        s.step()
        for (const z of s.sim.list as Drowned[]) {
          // Shoves by others do not count, nor that the root is put under the hips after the climb and after getting up.
          const w = was.get(z.id),
            v = w ? Math.hypot(z.position.x - w.x - z.pushX / 60, z.position.z - w.z - z.pushZ / 60) * 60 : 0
          if (
            w &&
            w.state !== 'stagger' &&
            ['chase', 'attack', 'stare'].includes(z.state) &&
            z.clip.name !== w.clip &&
            v < 20 &&
            w.v < 20
          ) {
            if (v > w.v) {
              starts++
              faster = Math.max(faster, v - w.v)
            } else {
              stops++
              slower = Math.max(slower, w.v - v)
            }
          }
          was.set(z.id, { x: z.position.x, z: z.position.z, v, clip: z.clip.name, state: z.state })
        }
      }
    }
    expect(starts).toBeGreaterThan(20)
    expect(stops).toBeGreaterThan(20)
    expect(faster).toBeLessThan(1.5)
    expect(slower).toBeLessThan(1.5)
  })
  it.skipIf(own && !captured).each(['walk', 'sprint'] as const)(
    'after a restart the same seed gives the same run, joint for joint: %s',
    gait => {
      const first: Float32Array[] = [],
        s = stage({ seed: 9, captured: own, boards: 2 })
      let i = 0,
        worst = 0
      lives(stage({ seed: 3, captured: own, boards: 2 }), gait, 20, z => {
        first.push(Float32Array.from(z.wp))
      })
      lives(s, gait === 'walk' ? 'sprint' : 'walk', 40, () => {})
      s.sim.reset()
      s.ctx.now = 0
      s.ctx.random = mulberry(3)
      for (const w of s.boards.keys()) s.boards.set(w, 2)
      lives(s, gait, 20, z => {
        const a = first[i++]
        for (let k = 0; k < a.length; k++) worst = Math.max(worst, Math.abs(a[k] - z.wp[k]))
      })
      expect(i).toBe(first.length)
      expect(i).toBeGreaterThan(2000)
      expect(worst).toBe(0)
    },
  )
  it.skipIf(own && !captured)(
    'one without legs takes hold of the sill, and puts neither hands nor head through the wall under it',
    () => {
      let near = 0,
        through = 0
      for (let seed = 1; seed <= 4; seed++) {
        const s = stage({ seed, captured: own, boards: 1 }),
          windows = s.world.windows.filter(w => w.sill > 0.3).slice(0, 2)
        for (const w of windows) s.spawn(w.id, 'crawl', 160)
        for (let i = 0; i < 60 * 40; i++) {
          s.player.health = 100
          s.step()
          for (const z of s.sim.list as Drowned[]) {
            const w =
              z.state === 'window' && z.since < z.until * 0.5
                ? windows.find(w => w.position.distanceTo(z.position) < 1.7)
                : undefined
            if (!w) continue
            const ix = w.inside.x - w.position.x,
              iz = w.inside.z - w.position.z,
              l = Math.hypot(ix, iz)
            near++
            if (
              [B.handL, B.handR, B.foreL, B.foreR, B.head].some(
                b =>
                  ((z.wp[b * 3] - w.position.x) * ix + (z.wp[b * 3 + 2] - w.position.z) * iz) / l > 0.12 &&
                  z.wp[b * 3 + 1] < w.position.y + w.sill - 0.06,
              )
            )
              through++
          }
        }
      }
      expect(near).toBeGreaterThan(1000)
      expect(through).toBe(0)
    },
  )
})
