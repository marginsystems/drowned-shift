// The elbow is a hinge: both bones of an arm lie about their own length as the joint wants it, and never spin.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { AXIS, ELBOW, Elbows } from '../../src/zombies/elbow.ts'
import { B, Pose, sample, solve } from '../../src/zombies/motion.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, files, stage } from './stage.ts'

type Bones = ArrayLike<number>
const V = THREE.Vector3,
  Q = THREE.Quaternion,
  ARMS = [B.armL, B.armR],
  line = (p: Bones, b: number) =>
    new V(p[b * 3 + 3] - p[b * 3], p[b * 3 + 4] - p[b * 3 + 1], p[b * 3 + 5] - p[b * 3 + 2]).normalize(),
  of = (q: Bones, b: number) => new Q(q[b * 4], q[b * 4 + 1], q[b * 4 + 2], q[b * 4 + 3])
/** Measured anew: how far a bone of an arm is turned about itself from where the joint wants it, or null for an arm that is nearly straight. In degrees. */
function wrung(q: Bones, p: Bones, arm: number, part: number) {
  const n = line(p, arm).cross(line(p, arm + 1))
  if (n.length() < 0.42) return null
  const side = arm === B.armL ? 1 : -1,
    [x, y, z] = AXIS[part],
    d = line(p, arm + part)
  return THREE.MathUtils.radToDeg(
    new V(x, y * side, z * side)
      .applyQuaternion(of(q, arm + part))
      .projectOnPlane(d)
      .angleTo(n.projectOnPlane(d)),
  )
}
/** How far a bone turned about itself since the step before, beyond what its swing did. */
function spun(q: Bones, p: Bones, q0: Bones, p0: Bones, b: number) {
  const d = line(p, b),
    r = of(q, b).multiply(new Q().setFromUnitVectors(line(p0, b), d).multiply(of(q0, b)).invert()),
    a = 2 * Math.atan2(r.x * d.x + r.y * d.y + r.z * d.z, r.w)
  return Math.abs(a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI)
}
const share = (v: number[], over: number) => v.filter(a => a > over).length / v.length

describe('the elbow', () => {
  it.each(captured ? [false, true] : [false])('has its axis where the clips have it (captured: %s)', own => {
    const { rig, clips } = files(false, own),
      pose = new Pose(),
      q = new Float32Array(43 * 4),
      p = new Float32Array(43 * 3)
    for (const arm of ARMS)
      for (const part of [0, 1]) {
        const off: number[] = []
        for (const c of clips.values())
          for (let t = 0; t < c.seconds; t += 1 / 30) {
            sample(c, t, pose)
            solve(rig, rig.bodies[0], pose, null, 0, 0, 1, q, p)
            const a = wrung(q, p, arm, part)
            if (a !== null) off.push(a)
          }
        off.sort((a, b) => a - b)
        expect(off.length).toBeGreaterThan(500)
        expect(off[off.length >> 1], `${arm} ${part}, half: well within what is left alone`).toBeLessThan(
          THREE.MathUtils.radToDeg(ELBOW.free[part]) * 0.75,
        )
        expect(off[Math.floor(off.length * 0.9)], `${arm} ${part}, 90 %`).toBeLessThan(40)
      }
  })
  it('turns back an arm that is wrung, step by step, and moves nothing else', () => {
    const { rig, clips } = files(),
      pose = new Pose(),
      q = new Float32Array(43 * 4),
      p = new Float32Array(43 * 3),
      c = [...clips.values()].find(c => {
        sample(c, 0.3, pose)
        solve(rig, rig.bodies[0], pose, null, 0, 0, 1, q, p)
        return ARMS.every(a => wrung(q, p, a, 0) !== null)
      })!
    expect(c).toBeTruthy()
    for (const arm of ARMS)
      for (const part of [0, 1])
        for (const turn of [3, -3, 1.5]) {
          const e = new Elbows(),
            b = arm + part,
            bad = q.slice(),
            was = p.slice()
          new Q()
            .setFromAxisAngle(line(p, b), turn)
            .multiply(of(q, b))
            .toArray(bad, b * 4)
          for (const a of ARMS)
            for (const k of [0, 1]) {
              const v = (a === B.armL ? 0 : 6) + k * 3,
                side = a === B.armL ? 1 : -1,
                [x, y, z] = AXIS[k],
                d = line(p, a + k)
              d.toArray(e.to, v)
              new V(x, y * side, z * side)
                .applyQuaternion(of(bad, a + k))
                .projectOnPlane(d)
                .normalize()
                .toArray(e.axis, v)
            }
          e.known = true // how it lay a step ago
          let last = bad
          for (let i = 0; i < 20; i++) {
            const now = bad.slice()
            e.step(now, p, false)
            expect(spun(now, p, last, p, b)).toBeLessThan(ELBOW.most + 0.01)
            for (let k = 0; k < now.length; k++)
              if (k < arm * 4 || k >= arm * 4 + 8)
                if (k < B.armL * 4 || k >= B.armR * 4 + 8) expect(now[k]).toBe(bad[k])
            last = now
          }
          expect(wrung(last, p, arm, part), `${b} ${turn}`).toBeLessThan(THREE.MathUtils.radToDeg(ELBOW.free[part]) + 1)
          expect(p).toEqual(was)
        }
  })
  it.each(captured ? [false, true] : [false])(
    'is not wrung in those that come, strike, fall, lie and get up again, and no sleeve spins (captured: %s)',
    own => {
      const off: Record<string, number[]> = {}
      let most = 0,
        steps = 0
      for (let seed = 1; seed <= 6; seed++) {
        const s = stage({ seed, captured: own, boards: seed % 2 ? 0 : 4 }),
          was = new Map<number, [Float32Array, Float32Array]>()
        s.player.health = 1e9
        let n = 0
        s.run(30, () => {
          n++
          if (n % 60 === 1 && s.sim.list.length < 12)
            s.spawn(
              ((n / 60) | 0) % 2 ? 'w1' : s.world.windows[s.world.windows.length - 1].id,
              (['walk', 'run', 'sprint', 'crawl'] as Gait[])[((n / 60) | 0) % 4],
              1e6,
            )
          if (n % 90 === 0) {
            const z = (s.sim.list as Drowned[]).find(z => z.state === 'chase')
            if (z) {
              const dir = new V(z.position.x - s.player.position.x, 0, z.position.z - s.player.position.z).normalize()
              s.sim.damage(
                {
                  id: z.id,
                  part: 'torso',
                  point: new V().fromArray(z.wp, 9),
                  normal: dir.clone().negate(),
                  distance: 3,
                },
                n % 180 ? 1e7 : 1,
                { weapon: 'x', dir, push: 2.4, by: 'gun' },
              )
            }
          }
          for (const z of s.sim.list as Drowned[]) {
            const w = was.get(z.id),
              there = w && Math.hypot(z.wp[0] - w[1][0], z.wp[2] - w[1][2]) < 1 // and not put back into the sea, to come in somewhere else
            if (w && there)
              for (const arm of ARMS)
                for (const part of [0, 1]) {
                  steps++
                  most = Math.max(most, spun(z.wq, z.wp, w[0], w[1], arm + part))
                  const a = wrung(z.wq, z.wp, arm, part)
                  if (a !== null) (off[z.fall.on ? (z.alive ? 'down' : 'dead') : z.state] ??= []).push(a)
                }
            if (w) {
              w[0].set(z.wq)
              w[1].set(z.wp)
            } else was.set(z.id, [z.wq.slice(), z.wp.slice()])
          }
        })
      }
      expect(steps).toBeGreaterThan(50000)
      expect(off.dead.length).toBeGreaterThan(2000)
      expect(off.down.length).toBeGreaterThan(300)
      for (const [k, v] of Object.entries(off)) if (v.length > 500) expect(share(v, 60), k).toBeLessThan(0.02)
      expect(most, 'turned about itself in one step').toBeLessThan(ELBOW.most + 0.05)
    },
    60000,
  )
})
