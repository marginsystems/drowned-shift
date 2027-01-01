// How the dead go down: on legs that hold for a moment, each in another way, and nothing slides, rises or stays kneeling.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { apart, choose, Way, type Case } from '../../src/zombies/death.ts'
import { faceUp } from '../../src/zombies/fall.ts'
import { B } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { APART, DOWN } from '../../src/zombies/tuning.ts'
import { captured, mulberry, stage } from './stage.ts'

type Stage = ReturnType<typeof stage>
/** One that hunts, with half a second of its way behind it, or null. */
function hunter(seed: number, gait: Gait, own: boolean, more = 0.5) {
  const s = stage({ seed, captured: own, boards: 0 })
  s.spawn('w1', gait, 500)
  const z = s.sim.list[0] as Drowned
  for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
  s.run(more)
  return z.state === 'chase' ? { s, z } : null
}
/** A deadly shot at a joint, from ahead of it or from behind. */
function kill(s: Stage, z: Drowned, bone: number, back: boolean, push: number) {
  const a = z.yaw + Math.PI,
    f = back ? -1 : 1,
    d = new THREE.Vector3(-Math.sin(a) * f, -0.03, -Math.cos(a) * f).normalize(),
    b = bone * 3,
    p = new THREE.Vector3(z.wp[b], z.wp[b + 1] + (bone === B.head ? 0.08 : 0), z.wp[b + 2]).addScaledVector(d, -1.2),
    h = s.sim.ray(p, d, 3)[0]
  if (h) s.sim.damage(h, 5000, { weapon: 'x', dir: d, push, by: 'gun' })
  return !!h
}
interface Seen {
  way: number
  rise: number
  skate: number
  slid: number
  hips: number
  lies: number
  up: number
  under: number
  rests: boolean
}
/** What a fall is like, over three and a half seconds. */
function watch(s: Stage, z: Drowned): Seen {
  const w = z.wp,
    first = w[1],
    spots = [B.footL, B.ballL, B.footR, B.ballR],
    was = spots.map(b => [w[b * 3], w[b * 3 + 2]]),
    o = { way: z.fall.way, rise: 0, skate: 0, slid: 0, hips: 0, lies: 9, up: 0, under: 0, rests: false }
  let cx = 0,
    cz = 0,
    down = false
  for (let i = 1; i <= 210; i++) {
    s.step()
    const chest = B.spine3 * 3
    o.rise = Math.max(o.rise, w[1] - first)
    if (o.lies === 9 && w[chest + 1] < 0.36) o.lies = i / 60
    if (!down && w[chest + 1] < 0.2) {
      down = true
      cx = w[chest]
      cz = w[chest + 2]
    }
    if (down) o.slid = Math.max(o.slid, Math.hypot(w[chest] - cx, w[chest + 2] - cz))
    // A sole that stands: ankle low, hips up, and no step under way. It may roll over its toes, so the one of the two that moves less counts.
    for (let f = 0; f < 2; f++) {
      const [a, t] = [0, 1].map(k => {
        const b = spots[f * 2 + k] * 3,
          l = was[f * 2 + k],
          d = Math.hypot(w[b] - l[0], w[b + 2] - l[1])
        l[0] = w[b]
        l[1] = w[b + 2]
        return d
      })
      if (w[spots[f * 2] * 3 + 1] < 0.12 && w[1] > 0.55 && !(z.fall.legs > 0 && z.fall.swing[f] >= 0))
        o.skate += Math.min(a, t)
    }
    if (i > 6) for (let b = 0; b < 23; b++) o.under = Math.min(o.under, w[b * 3 + 1]) // one that ran on all fours had its hands there before
  }
  o.hips = w[1]
  o.up = faceUp(z.fall)
  o.rests = z.fall.asleep
  return o
}
const at = (v: number[], share: number) => v.sort((a, b) => a - b)[Math.floor(v.length * share)]
const share = (v: Seen[], f: (o: Seen) => boolean) => v.filter(f).length / v.length

describe('deaths', () => {
  it.each(captured ? [false, true] : [false])(
    'have weight, whatever the shot (captured: %s)',
    own => {
      const all: Seen[] = []
      let n = 0
      for (const gait of ['walk', 'run', 'sprint'] as Gait[])
        for (const push of [2.2, 3, 6.5])
          for (const bone of [B.head, B.spine3, B.pelvis, B.armL, B.thighR])
            for (const back of [false, true])
              for (let k = 0; k < 2; k++) {
                const h = hunter(++n, gait, own, 0.5 + (n % 5) * 0.13)
                if (h && kill(h.s, h.z, bone, back, push)) all.push(watch(h.s, h.z))
              }
      expect(all.length).toBeGreaterThan(160)
      const legs = all.filter(o => o.way >= Way.Drop && o.way <= Way.Fold)
      expect(legs.length).toBeGreaterThan(100)
      expect(Math.max(...legs.map(o => o.rise)), 'hips that rise').toBeLessThan(0.05)
      expect(
        at(
          all.map(o => o.skate),
          0.5,
        ),
        'feet that slide, median',
      ).toBeLessThan(0.15)
      expect(
        at(
          legs.map(o => o.skate),
          0.9,
        ),
        'feet that slide, 90 %',
      ).toBeLessThan(0.4)
      expect(
        at(
          all.map(o => o.slid),
          0.9,
        ),
        'chests that slide on',
      ).toBeLessThan(0.2)
      expect(Math.max(...all.map(o => o.lies)), 'the last one lies').toBeLessThan(1.5)
      expect(
        at(
          all.map(o => o.hips),
          0.95,
        ),
        'hips at the end',
      ).toBeLessThan(0.25)
      expect(Math.min(...all.map(o => o.under)), 'joints under the floor').toBeGreaterThan(-0.08)
      expect(
        all.every(o => o.rests),
        'come to rest',
      ).toBe(true)
      expect(
        share(all, o => Math.abs(o.up) <= 0.5),
        'on a side',
      ).toBeGreaterThan(0.15)
      expect(
        share(all, o => o.up > 0.5),
        'on the back',
      ).toBeLessThan(0.6)
      for (const w of [Way.Drop, Way.Stumble, Way.Knees, Way.Spin, Way.Fold, Way.Thrown])
        expect(
          all.some(o => o.way === w),
          `way ${w}`,
        ).toBe(true)
    },
    60000,
  )
  it('are chosen by the place of the hit, and never the same three times in a row', () => {
    const rnd = mulberry(3),
      count = (c: Partial<Case>) => {
        const n = new Array(7).fill(0),
          before = [0, 0]
        let twice = 0
        for (let i = 0; i < 3000; i++) {
          const w = choose({ part: 'chest', going: 1, behind: false, last: false, ...c }, rnd(), before)
          if (w === before[0] && w === before[1]) twice++
          before[1] = before[0]
          before[0] = w
          n[w]++
        }
        expect(twice).toBe(0)
        expect(n[Way.Weight] + n[Way.Thrown]).toBe(0)
        return n.map(v => v / 3000)
      }
    const most = (n: number[]) => n.indexOf(Math.max(...n))
    expect(most(count({ part: 'head' }))).toBe(Way.Drop)
    expect(most(count({ part: 'arm' }))).toBe(Way.Spin)
    expect(most(count({ part: 'belly' }))).toBe(Way.Fold)
    expect(most(count({ part: 'leg' }))).toBe(Way.Stumble)
    expect(count({ going: 4 })[Way.Stumble]).toBeGreaterThan(count({ going: 0.5 })[Way.Stumble] + 0.1)
    expect(count({ part: 'head', last: true })[Way.Drop]).toBeLessThan(count({ part: 'head' })[Way.Drop] - 0.08) // the last one is looked at
  })
  it('throws only from the push on that throws down the living, and one that crawls is only weight', () => {
    for (const [push, thrown] of [
      [DOWN.push - 0.1, false],
      [DOWN.push + 0.1, true],
    ] as const) {
      const h = hunter(4, 'walk', false)!
      kill(h.s, h.z, B.spine3, false, push)
      expect(h.z.fall.way === Way.Thrown).toBe(thrown)
    }
    const { s, z } = hunter(4, 'walk', false)!
    z.gait = 'crawl'
    s.run(1)
    s.sim.damage(
      {
        id: z.id,
        part: 'torso',
        point: new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11]),
        normal: new THREE.Vector3(0, 1, 0),
        distance: 1,
      },
      5000,
      { weapon: 'x', dir: new THREE.Vector3(0, 0, 1), push: 2, by: 'gun' },
    )
    expect(z.fall.way).toBe(Way.Weight)
    expect(z.fall.legs).toBe(0)
    const one = hunter(4, 'walk', false)!
    one.z.lost = 1
    kill(one.s, one.z, B.spine3, false, DOWN.push + 1)
    expect(one.z.fall.way, 'a hard shot at one without a leg').toBe(Way.Weight)
  })
  it('throws one that a grenade takes a leg from, too, and lets one that is only weight hold on as long as the push says', () => {
    let torn = 0
    for (let seed = 1; seed < 12; seed++) {
      const h = hunter(seed, 'run', false)
      if (!h) continue
      const { s, z } = h
      s.sim.blast(new THREE.Vector3(z.wp[0] + 0.8, 0.6, z.wp[2] + 0.4), 4, 5000, 'x')
      expect(z.alive).toBe(false)
      expect(z.fall.way).toBe(Way.Thrown)
      if (z.gone[B.calfL] || z.gone[B.calfR]) torn++
    }
    expect(torn).toBeGreaterThan(2)
    const { s, z } = hunter(4, 'walk', false)!
    z.lost = 1
    kill(s, z, B.spine3, false, 2.2)
    expect(z.fall.way).toBe(Way.Weight)
    expect(z.fall.limp).toBeGreaterThan(0.2)
  })
  it('falls the same way whoever lay in its place in the pool before', () => {
    const lies = (dirt: boolean) => {
      const { s, z } = hunter(4, 'walk', false)!,
        f = z.fall
      if (dirt) {
        f.faceX = 0.6
        f.faceZ = -0.8
        f.goX = -1
        f.goZ = 0
        f.side = -1
        f.over = 1
        f.turn = 7
        f.hold = 3
        f.tall = f.hip = 0.2
        f.low = 2
        f.rest = 2
        f.loose = 0
      }
      z.lost = 1
      kill(s, z, B.spine3, false, 2.2)
      expect(f.way).toBe(Way.Weight)
      s.run(3)
      return Array.from(z.wp)
    }
    expect(lies(true)).toEqual(lies(false))
  })
  it('does not walk into the player: what is still up keeps its distance', () => {
    let steps = 0
    for (let seed = 1; seed < 30; seed++) {
      const h = hunter(seed, 'sprint', false)
      if (!h) continue
      const { s, z } = h,
        p = s.player.position,
        a = z.yaw + Math.PI
      p.set(z.wp[0] + Math.sin(a) * 1.1, 0, z.wp[2] + Math.cos(a) * 1.1)
      if (!kill(s, z, B.thighL, false, 2.2) || z.fall.way !== Way.Stumble) continue
      for (let i = 0; i < 90; i++) {
        s.step()
        if (z.wp[B.spine3 * 3 + 1] > 0.65) {
          steps++
          for (const b of [B.pelvis, B.spine3])
            expect(Math.hypot(z.wp[b * 3] - p.x, z.wp[b * 3 + 2] - p.z), `seed ${seed}`).toBeGreaterThan(
              APART.player - 0.2,
            )
        }
      }
    }
    expect(steps).toBeGreaterThan(60)
    const { s, z } = hunter(4, 'walk', false)!
    kill(s, z, B.spine3, false, 2.2)
    const x = z.fall.x,
      p = { x: x[P.pelvis * 3], y: 0, z: x[P.pelvis * 3 + 2] }
    for (const i of [P.pelvis, P.chest, P.top]) {
      x[i * 3] = p.x
      x[i * 3 + 2] = p.z
    }
    for (let i = 0; i < 30; i++) apart(z.fall, p, 0.6)
    expect(Math.hypot(x[0] - p.x, x[2] - p.z), 'one that stood right in you').toBeGreaterThan(0.5)
  })
})
