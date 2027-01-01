import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B } from '../../src/zombies/bones.ts'
import { plainCast } from '../../src/zombies/fallback.ts'
import { readSet, castOf, type ClipFile, type Cast } from '../../src/zombies/motion.ts'
import { Mode } from '../../src/zombies/sim/drowned.ts'
import { arc, rotate } from '../../src/zombies/turns.ts'
import { joint, leg, readRig } from '../../tools/zombies/motion.ts'
import { captured, dir, read, stage, files } from './stage.ts'

let seed = 7
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

describe('turns', () => {
  it('bring one direction onto another, straight back as well', () => {
    const q = new Float32Array(4),
      o = new Float32Array(3),
      axes = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [-1, 0, 0],
        [0, -1, 0],
        [0, 0, -1],
      ].map(v => new THREE.Vector3(...(v as [number, number, number])))
    const bring = (a: THREE.Vector3, b: THREE.Vector3) => {
      arc(a.x, a.y, a.z, b.x, b.y, b.z, q, 0)
      rotate(q, 0, a.x, a.y, a.z, o, 0)
      return Math.hypot(o[0] - b.x, o[1] - b.y, o[2] - b.z)
    }
    for (const a of axes) for (const b of axes) expect(bring(a, b)).toBeLessThan(1e-5)
    for (let i = 0; i < 500; i++) {
      const a = new THREE.Vector3(r(), r(), r()).normalize()
      expect(bring(a, a.clone().negate())).toBeLessThan(1e-5)
      expect(bring(a, new THREE.Vector3(r(), r(), r()).normalize())).toBeLessThan(1e-3)
    }
  })
  it('of thigh and calf put the ankle where it should be', () => {
    const rig = readRig('public/zombies/rig.json'),
      T = rig.index.thigh_l,
      C = rig.index.calf_l,
      F = rig.index.foot_l,
      X = new THREE.Vector3(1, 0, 0)
    let worst = 0
    for (let i = 0; i < 2000; i++) {
      const w = rig.bones.map(() => new THREE.Quaternion())
      w[T].setFromEuler(new THREE.Euler(r() * 1.2, r() * 0.5, r() * 0.5))
      w[C].copy(w[T]).multiply(new THREE.Quaternion().setFromAxisAngle(X, 0.05 + (r() + 1) * 0.9))
      w[F].copy(w[C])
      const f = { p: new THREE.Vector3(r(), 1 + r() * 0.1, r()), w },
        h = joint(rig, f, T),
        l1 = joint(rig, f, C).distanceTo(h),
        l2 = joint(rig, f, F).distanceTo(joint(rig, f, C)),
        near = Math.abs(l1 - l2) + 0.05
      const goal = h
        .clone()
        .add(
          new THREE.Vector3(r() * 0.4, -1, r() * 0.8)
            .normalize()
            .multiplyScalar(near + ((r() + 1) / 2) * ((l1 + l2) * 0.999 - near)),
        )
      leg(rig, f, 'l', goal)
      worst = Math.max(worst, joint(rig, f, F).distanceTo(goal))
    }
    expect(worst).toBeLessThan(1e-9)
  })
})

describe('a set of clips that is laid over the free one', () => {
  it('is left out when it is not whole, and does no harm', () => {
    const { table, bin } = read(dir),
      odd = bin.slice(0, 101)
    expect(readSet(table, bin, table.per)?.size).toBe(table.clips.length)
    expect(readSet(table, odd, table.per)).toBe(null)
    expect(readSet(table, bin.slice(0, 2000), table.per)).toBe(null)
    expect(readSet({} as ClipFile, bin, table.per)).toBe(null)
    expect(readSet({ ...table, per: 96 }, bin, table.per)).toBe(null)
    expect(readSet({ ...table, clips: [] }, bin, table.per)).toBe(null)
  })
})

interface Stance {
  f: number[]
  soles: number
  step: number[]
  d: number[]
}

describe.each([['free', false], ...(captured ? [['captured', true] as [string, boolean]] : [])] as [string, boolean][])(
  'feet with the %s motion',
  (_n, own) => {
    it.each(['walk', 'run', 'sprint'] as const)('stand where they stand, or step: %s', gait => {
      const slides: number[] = []
      let jump = 0,
        spike = 0
      for (let seed = 1; seed <= 4; seed++) {
        const s = stage({ seed, captured: own, walk: true, boards: 0 }),
          old = new Map<number, Stance>()
        for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id, gait, 100)
        for (let i = 0; i < 60 * 25; i++) {
          s.step()
          s.player.health = 100
          for (const z of s.sim.list) {
            if (z.mode !== Mode.Chase) {
              old.delete(z.id)
              continue
            }
            const o = old.get(z.id),
              f = [B.footL, B.footR].flatMap(b => [z.wp[b * 3], z.wp[b * 3 + 2]])
            const d2 = o ? o.d : [9, 9, 9, 9]
            if (o)
              for (let k = 0; k < 2; k++) {
                const d = Math.hypot(f[k * 2] - o.f[k * 2], f[k * 2 + 1] - o.f[k * 2 + 1])
                jump = Math.max(jump, d)
                spike = Math.max(spike, o.d[k] - Math.max(o.d[k + 2], d))
                d2[k + 2] = o.d[k]
                d2[k] = d
                if (z.soles & o.soles & (1 << k) && !z.step[k] && !o.step[k]) slides.push(d * 60)
              }
            old.set(z.id, { f, soles: z.soles, step: [...z.step], d: d2 })
          }
        }
      }
      slides.sort((a, b) => a - b)
      expect(slides.length).toBeGreaterThan(500)
      expect(slides[Math.floor(slides.length * 0.5)]).toBeLessThan(0.02)
      expect(slides[Math.floor(slides.length * 0.9)]).toBeLessThan(0.3)
      expect(jump).toBeLessThan(0.6)
      expect(spike).toBeLessThan(0.2)
    })
  },
)

describe('which clip plays which part', () => {
  const { clips, cast } = files(false, captured)
  it('names only clips that are there', () => {
    const walk = (o: unknown): void => {
      if (typeof o === 'string') expect(clips.has(o), o).toBe(true)
      else if (o && typeof o === 'object')
        Object.values(o).forEach(v => {
          if (typeof v !== 'number') walk(v)
        })
    }
    walk(cast)
    walk(castOf(plainCast, undefined, clips))
  })
  it('fills in what a set leaves out or names wrongly', () => {
    const c = castOf(
      cast,
      {
        walk: ['nothing', 'walk_limp'],
        run: ['nothing'],
        blow: { walk: [{ clip: 'nothing', hit: 1, end: 2 }] } as Cast['blow'],
        climb: { up: 'climb', over: 'nothing' },
      },
      clips,
    )
    expect(c.walk).toEqual(['walk_limp'])
    expect(c.run).toEqual(cast.run)
    expect(c.blow).toEqual(cast.blow)
    expect(c.climb).toEqual(cast.climb)
    expect(c.death).toEqual(cast.death)
    expect(castOf(plainCast, (JSON.parse('{}') as ClipFile).cast, clips)).toEqual(plainCast)
  })
})
