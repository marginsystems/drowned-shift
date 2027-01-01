// A shoulder lets an arm go so far and no further. The dead lie with arms as an arm can lie, and are not flung about by that.
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { AXIS } from '../../src/zombies/elbow.ts'
import { SHOULDER } from '../../src/zombies/fall.ts'
import { B, Pose, sample, solve } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, files, stage } from './stage.ts'

type At = (i: number) => THREE.Vector3
const V = THREE.Vector3,
  Q = THREE.Quaternion,
  { rig } = files(),
  BONE: Record<number, number> = {
    [P.chest]: B.spine3,
    [P.neck]: B.neck,
    [P.armL]: B.armL,
    [P.foreL]: B.foreL,
    [P.handL]: B.handL,
    [P.armR]: B.armR,
    [P.foreR]: B.foreR,
    [P.handR]: B.handR,
  }
const of = (x: ArrayLike<number>, i: number) => new V(x[i * 3], x[i * 3 + 1], x[i * 3 + 2]),
  bones =
    (x: ArrayLike<number>): At =>
    i =>
      of(x, BONE[i]),
  points =
    (x: ArrayLike<number>): At =>
    i =>
      of(x, i)
/** The turn of the ribs: from shoulder to shoulder, and up to the neck. */
function ribs(at: At) {
  const x = at(P.armL).sub(at(P.armR)).normalize(),
    y = at(P.neck).sub(at(P.chest))
  y.addScaledVector(x, -y.dot(x)).normalize()
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
}
/** Measured anew: how far an upper arm has swung from where it hangs, and how far it has to turn about itself for its elbow to bend as it does (null: it hardly bends). */
function shoulder(at: At, rest: At, arm: number) {
  const side = arm === P.armL ? 1 : -1,
    turn = ribs(at).multiply(ribs(rest).invert()),
    hang = rest(arm + 1)
      .sub(rest(arm))
      .normalize()
      .applyQuaternion(turn),
    u = at(arm + 1)
      .sub(at(arm))
      .normalize(),
    n = u.clone().cross(
      at(arm + 2)
        .sub(at(arm + 1))
        .normalize(),
    ),
    [x, y, z] = AXIS[0]
  const axis = new V(x, y * side, z * side)
    .applyQuaternion(new Q().setFromUnitVectors(hang, u).multiply(turn))
    .projectOnPlane(u)
  return {
    swing: hang.angleTo(u),
    twist: n.length() < 0.35 ? null : Math.atan2(axis.clone().cross(n).dot(u), axis.dot(n)) * side,
  }
}
/** The limits are soft: of what is over, a part is taken back in each round. So an arm that lies against one is over it by a hair, one degree in its swing and up to five in its turn. */
const HAIR = { swing: 0.02, twist: 0.08 }
const over = (t: number) => Math.max(0, t - SHOULDER.most, SHOULDER.least - t),
  share = (v: number[], f: (a: number) => boolean) => v.filter(f).length / v.length

describe('the shoulder', () => {
  afterEach(
    () =>
      new Promise(r => {
        setTimeout(r)
      }),
  )
  it.each(captured ? [false, true] : [false])('lets an arm do what it does in the clips (captured: %s)', own => {
    const { rig, clips } = files(false, own),
      pose = new Pose(),
      q = new Float32Array(43 * 4),
      p = new Float32Array(43 * 3),
      swing: number[] = [],
      twist: number[] = []
    for (const c of clips.values())
      for (let t = 0; t < c.seconds; t += 1 / 15) {
        sample(c, t, pose)
        solve(rig, rig.bodies[0], pose, null, 0, 0, 1, q, p)
        for (const a of [P.armL, P.armR]) {
          const s = shoulder(bones(p), bones(rig.bodies[0].rest), a)
          swing.push(s.swing)
          if (s.twist !== null) twist.push(s.twist)
        }
      }
    expect(twist.length).toBeGreaterThan(300)
    expect(
      share(swing, a => a > SHOULDER.cone),
      'swing',
    ).toBeLessThan(0.05)
    expect(
      share(twist, a => over(a) > 0),
      'twist',
    ).toBeLessThan(0.1)
  })
  it.each(captured ? [false, true] : [false])(
    'holds the arms of the dead, and does not fling them (captured: %s)',
    async own => {
      const swing: number[] = [],
        twist: number[] = []
      let steps = 0,
        flung = 0
      for (let seed = 1; seed <= 8; seed++) {
        await new Promise(r => {
          setTimeout(r)
        })
        const s = stage({ seed, captured: own, boards: 0 }),
          was = new Map<number, Float32Array>(),
          lies = new Set<number>()
        let n = 0
        s.run(30, () => {
          n++
          s.player.health = 1e9
          if (n % 45 === 1 && s.sim.list.filter(z => z.alive).length < 8)
            s.spawn('w1', (['walk', 'run', 'sprint', 'crawl'] as Gait[])[((n / 45) | 0) % 4], 100)
          if (n % 25 === 0) {
            const z = (s.sim.list as Drowned[]).find(z => z.alive && z.state === 'chase')
            if (z) {
              const dir = new V(z.position.x - s.player.position.x, 0, z.position.z - s.player.position.z).normalize()
              s.sim.damage(
                { id: z.id, part: 'torso', point: of(z.wp, B.spine3), normal: dir.clone().negate(), distance: 2 },
                5000,
                { weapon: 'x', dir, push: 2.4, by: 'gun' },
              )
            }
          }
          for (const z of s.sim.list as Drowned[])
            if (!z.alive && z.fall.on && !lies.has(z.id)) {
              const x = z.fall.x,
                w = was.get(z.id)
              for (const a of [P.armL, P.armR]) {
                if (w) {
                  steps++
                  for (const i of [a, a + 1])
                    if (
                      of(x, i + 1)
                        .sub(of(x, i))
                        .angleTo(of(w, i + 1).sub(of(w, i))) > 0.7
                    )
                      flung++
                }
                if (z.fall.asleep) {
                  const t = shoulder(points(x), bones(rig.bodies[z.body].rest), a)
                  swing.push(t.swing)
                  if (t.twist !== null) twist.push(over(t.twist))
                }
              }
              if (z.fall.asleep) lies.add(z.id)
              if (w) w.set(x)
              else was.set(z.id, x.slice())
            }
        })
      }
      expect(swing.length).toBeGreaterThan(100)
      expect(twist.length).toBeGreaterThan(80)
      expect(
        share(swing, a => a > SHOULDER.cone + HAIR.swing),
        'past the neck',
      ).toBeLessThan(0.02)
      expect(
        share(twist, a => a > HAIR.twist),
        'elbows that bend the wrong way',
      ).toBeLessThan(0.02)
      expect(flung / steps, 'flung').toBeLessThan(0.003)
    },
    60000,
  )
})
