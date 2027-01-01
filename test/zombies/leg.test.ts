// Hip, knee and ankle let a leg go so far and no further. The dead lie with legs as a leg can lie, their knees bend the way knees bend, and nobody is flung about by that.
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { LEG_AXIS } from '../../src/zombies/elbow.ts'
import { LEGS, legs } from '../../src/zombies/leg.ts'
import { B, Pose, sample, solve } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, files, stage } from './stage.ts'

type Bones = ArrayLike<number>
const V = THREE.Vector3,
  Q = THREE.Quaternion,
  THIGHS = [B.thighL, B.thighR],
  at = (p: Bones, b: number) => new V(p[b * 3], p[b * 3 + 1], p[b * 3 + 2]),
  of = (q: Bones, b: number) => new Q(q[b * 4], q[b * 4 + 1], q[b * 4 + 2], q[b * 4 + 3])
const flat = (v: THREE.Vector3, d: THREE.Vector3) => v.clone().projectOnPlane(d).normalize(),
  share = (v: number[], over: number) => v.filter(a => Math.abs(a) > over).length / v.length,
  half = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]
/** Measured anew, on the bones that are drawn and in degrees. swing: the thigh against where the hips hang it. turn: how far it is turned about itself for its knee to bend as it does. skin: how far the knee of
 *  the skin bends beside that. toes: how far they point beside the front of the shin. null where the knee is nearly straight, or the foot points along the shin. */
function leg(q: Bones, p: Bones, i: number) {
  const t = THIGHS[i],
    side = i ? -1 : 1,
    h = at(p, t + 1)
      .sub(at(p, t))
      .normalize(),
    g = at(p, t + 2)
      .sub(at(p, t + 1))
      .normalize(),
    f = at(p, t + 3)
      .sub(at(p, t + 2))
      .normalize(),
    n = h.clone().cross(g),
    hips = of(q, B.pelvis),
    hang = new V(0, -1, 0).applyQuaternion(hips)
  const about = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) =>
      THREE.MathUtils.radToDeg(Math.atan2(a.clone().cross(b).dot(d), a.dot(b))) * -side,
    bends = n.length() > 0.4,
    across = flat(new V(1, 0, 0).applyQuaternion(hips).applyQuaternion(new Q().setFromUnitVectors(hang, h)), h)
  n.normalize()
  const [x, y, z] = LEG_AXIS[1],
    axis = flat(new V(x, y * side, z * side).applyQuaternion(of(q, t + 1)), g),
    front = g.clone().cross(axis)
  return {
    swing: THREE.MathUtils.radToDeg(hang.angleTo(h)),
    turn: bends ? about(across, flat(n, h), h) : null,
    skin: bends ? about(axis, flat(n, g), g) : null,
    toes: flat(f, g).dot(f) > 0.3 ? about(front, flat(f, g), g) : null,
  }
}
/** One that stands with its hips at the origin and looks along z, as the points that fall. */
function standing() {
  const x = new Float32Array(18 * 3),
    set = (i: number, ...v: number[]) => x.set(v, i * 3)
  set(P.pelvis, 0, 1, 0)
  for (const [i, s] of [
    [P.thighL, 1],
    [P.thighR, -1],
  ]) {
    set(i, 0.1 * s, 0.95, 0)
    set(i + 1, 0.1 * s, 0.53, 0.1)
    set(i + 2, 0.1 * s, 0.1, 0)
    set(i + 3, 0.1 * s, 0.03, 0.13)
  }
  return x
}
const HIPS = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
  REST = new Float32Array([0, -1, 0, 1, 0, 0, 0, -1, 0, 1, 0, 0]),
  AXES = new Float32Array(12).fill(0).map((_, i) => (i % 3 ? 0 : 1))
/** So many rounds of the limits alone, as in a fall that lasts long enough for all that it began with to be over. */
function rounds(x: Float32Array, stands = 0, n = 400) {
  const o = x.slice(),
    strain = new Float32Array(8)
  for (let i = 0; i < n; i++) legs(x, o, HIPS, REST, AXES, strain, stands, true, 1)
  return { x, o }
}
const point = (x: Bones, i: number) => at(x, i),
  turned = (x: Float32Array, from: number, to: number, axis: THREE.Vector3, by: number) => {
    const c = point(x, from)
    for (let i = from + 1; i <= to; i++)
      point(x, i)
        .sub(c)
        .applyAxisAngle(axis, by)
        .add(c)
        .toArray(x, i * 3)
    return x
  }
/** The toes beside the front of the shin, of points alone: its axis is x. */
const beside = (x: Float32Array, thigh: number) => {
  const g = point(x, thigh + 2)
    .sub(point(x, thigh + 1))
    .normalize()
  return flat(point(x, thigh + 3).sub(point(x, thigh + 2)), g).angleTo(
    g
      .clone()
      .cross(new V(1, 0, 0))
      .normalize(),
  )
}

describe('the leg', () => {
  afterEach(
    () =>
      new Promise(r => {
        setTimeout(r)
      }),
  )
  it('of one that stands is left alone, to the last bit', () => {
    const x = standing(),
      was = x.slice(),
      { o } = rounds(x, 0, 5)
    expect(x).toEqual(was)
    expect(o).toEqual(was)
  })
  it('comes back from too far to the front, to the back and to either side, and takes knee, foot and toes along', () => {
    for (const thigh of [P.thighL, P.thighR])
      for (const [axis, by] of [
        [new V(1, 0, 0), -2.6],
        [new V(1, 0, 0), 1.1],
        [new V(0, 0, 1), 1.3],
        [new V(0, 0, 1), -1.3],
      ] as const) {
        const x = turned(standing(), thigh, thigh + 3, axis, by)
        rounds(x, 0, 60)
        const u = point(x, thigh + 1)
            .sub(point(x, thigh))
            .normalize(),
          fore = Math.atan2(u.z, -u.y),
          out = u.x * (thigh === P.thighL ? 1 : -1)
        expect(fore, `${thigh} ${by}`).toBeLessThan(LEGS.front + 0.1)
        expect(fore).toBeGreaterThan(LEGS.behind - 0.1)
        expect(out).toBeLessThan(LEGS.out + 0.05)
        expect(out).toBeGreaterThan(LEGS.across - 0.05)
      }
  })
  it('turns toes that point back to the front, the ankle under those that kneel on them, and the knee over a sole that stands', () => {
    for (const thigh of [P.thighL, P.thighR])
      for (const by of [2.8, -2.8, 1.2]) {
        const bad = () => {
            const x = standing(),
              g = point(x, thigh + 2)
                .sub(point(x, thigh + 1))
                .normalize()
            return turned(x, thigh + 2, thigh + 3, g, by)
          },
          ankle = (thigh + 2) * 3,
          toes = ankle + 3,
          i = thigh === P.thighL ? 1 : 2
        expect(beside(bad(), thigh)).toBeGreaterThan(1.1)
        const free = rounds(bad()).x,
          kneels = rounds(bad(), i << 2, 40).x,
          stands = rounds(bad(), i, 40).x,
          was = bad()
        expect(beside(free, thigh), `${by}`).toBeLessThan(LEGS.toes + 0.05)
        expect(point(free, thigh + 3).distanceTo(point(free, thigh + 2)), 'as long as it was').toBeCloseTo(
          point(was, thigh + 3).distanceTo(point(was, thigh + 2)),
          1,
        )
        expect([...free.subarray(ankle, ankle + 3)]).toEqual([...was.subarray(ankle, ankle + 3)])
        expect([...kneels.subarray(toes, toes + 3)], 'toes that are held').toEqual([...was.subarray(toes, toes + 3)])
        expect(point(kneels, thigh + 2).distanceTo(point(was, thigh + 2)), 'the ankle gives way').toBeGreaterThan(0.02)
        for (const p of [thigh + 2, thigh + 3])
          expect(
            point(stands, p).distanceTo(point(was, p)),
            'a sole that is held stays, but for what hold() puts back',
          ).toBeLessThan(0.005)
        expect(point(stands, thigh + 1).distanceTo(point(was, thigh + 1)), 'the knee gives way').toBeGreaterThan(0.02)
      }
  })
  it('takes back what a fall began with little by little, and that is no speed', () => {
    const x = turned(standing(), P.thighL, P.toeL, new V(1, 0, 0), -2.6),
      o = x.slice(),
      strain = new Float32Array(8).fill(2 * Math.PI),
      k = P.calfL * 3,
      was = point(x, P.calfL)
    legs(x, o, HIPS, REST, AXES, strain, 0, true, LEGS.close / 60)
    expect(point(x, P.calfL).distanceTo(was), 'at first it is let be').toBeLessThan(1e-6)
    let most = 0
    for (let i = 0; i < 60; i++) {
      const before = point(x, P.calfL)
      for (let n = 0; n < 7; n++) legs(x, o, HIPS, REST, AXES, strain, 0, n === 0, LEGS.close / 60)
      most = Math.max(most, point(x, P.calfL).distanceTo(before))
    }
    const moved = point(x, P.calfL).distanceTo(was),
      speed = Math.hypot(x[k] - o[k], x[k + 1] - o[k + 1], x[k + 2] - o[k + 2])
    expect(moved).toBeGreaterThan(0.2)
    expect(most, 'in one step').toBeLessThan(LEGS.step * 7 * 0.45)
    expect(speed, 'what of that would be speed').toBeLessThan(moved * (1 - LEGS.calm) * 1.1)
  })
  it.each(captured ? [false, true] : [false])(
    'bends in the skin about the axis the clips have, with the toes to the front (captured: %s)',
    own => {
      const { rig, clips } = files(false, own),
        pose = new Pose(),
        q = new Float32Array(43 * 4),
        p = new Float32Array(43 * 3),
        skin: number[] = [],
        toes: number[] = []
      for (const c of clips.values())
        for (let t = 0; t < c.seconds; t += 1 / 15) {
          sample(c, t, pose)
          solve(rig, rig.bodies[0], pose, null, 0, 0, 1, q, p)
          for (const i of [0, 1]) {
            const l = leg(q, p, i)
            if (l.skin !== null) skin.push(Math.abs(l.skin))
            if (l.toes !== null) toes.push(l.toes)
          }
        }
      expect(skin.length).toBeGreaterThan(500)
      expect(half(skin)).toBeLessThan(10)
      expect(share(skin, 25)).toBeLessThan(0.1)
      expect(Math.abs(half(toes))).toBeLessThan(20)
      expect(share(toes, 70)).toBeLessThan(0.05)
    },
  )
  it.each(captured ? [false, true] : [false])(
    'of the dead lies as a leg can lie, and its knee never bends to the side (captured: %s)',
    async own => {
      const fall = { skin: [] as number[], toes: [] as number[], turn: [] as number[] },
        rest = { skin: [] as number[], toes: [] as number[], turn: [] as number[], swing: [] as number[] }
      for (let seed = 1; seed <= 48; seed++) {
        await new Promise(r => {
          setTimeout(r)
        })
        const s = stage({ seed, captured: own, boards: 0 })
        s.player.position.set(0, 0, 0)
        s.spawn(s.world.windows[0].id, (['walk', 'run', 'sprint'] as Gait[])[seed % 3], 100)
        let done = false
        for (let i = 0; i < 1500 && !done; i++) {
          s.step()
          s.player.health = 1e9
          const z = s.sim.list[0] as Drowned | undefined,
            o = s.player.position
          if (!z) break
          if (z.alive && z.state === 'chase' && Math.hypot(z.wp[0] - o.x, z.wp[2] - o.z) < 2.4) {
            const dir = new V(z.wp[0] - o.x, 0, z.wp[2] - o.z).normalize()
            s.sim.damage(
              { id: z.id, part: 'torso', point: at(z.wp, B.spine3), normal: dir.clone().negate(), distance: 1 },
              5000,
              { weapon: 'x', dir, push: 2.4, by: 'gun' },
            )
            continue
          }
          if (z.alive || !z.fall.on) continue
          done = z.fall.asleep
          for (const k of [0, 1]) {
            const l = leg(z.wq, z.wp, k),
              to = done ? rest : fall
            if (l.skin !== null) to.skin.push(l.skin)
            if (l.toes !== null) to.toes.push(l.toes)
            if (l.turn !== null) to.turn.push(l.turn)
            if (done) rest.swing.push(l.swing)
          }
        }
      }
      expect(fall.skin.length).toBeGreaterThan(3000)
      expect(rest.swing.length).toBeGreaterThan(70)
      expect(rest.toes.length).toBeGreaterThan(20)
      expect(share(fall.skin, 40), 'knees that bend to the side, on the way down').toBeLessThan(0.02)
      expect(share(rest.skin, 30), 'and at rest').toBeLessThan(0.02)
      expect(share(rest.turn, 75), 'thighs that are wrung').toBeLessThan(0.02)
      expect(share(rest.swing, 125), 'thighs beside the head').toBeLessThan(0.02)
      expect(share(rest.toes, 75), 'toes that point back').toBeLessThan(0.12)
      expect(share(fall.toes, 90), 'and on the way down').toBeLessThan(0.2)
    },
    120000,
  )
})
