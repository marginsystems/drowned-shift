import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { createLoan } from '../../src/fx/loan.ts'
import { createOpening, OPENING } from '../../src/fx/opening.ts'
import { SHOTS, START } from '../../src/world/layout.ts'

const DT = 1 / 60,
  v = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]),
  all = OPENING.ways.reduce((a, b) => a + b)
/** The eyes of the player at the start of a run, with the ways of the real map. */
function set({ fov = 78, aspect = 1.6, cinematic = true, ways = SHOTS.length } = {}) {
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.03, 200)
  camera.rotation.order = 'YXZ'
  camera.position.set(START.at[0], 1.65, START.at[2])
  camera.rotation.y = 0.02
  camera.updateMatrixWorld()
  const ctx = {
    camera,
    settings: { cinematic },
    world: {
      shots: SHOTS.slice(0, ways).map(s => ({ id: s.id, from: v(s.from), to: v(s.to), look: v(s.look), fov: s.fov })),
    },
  }
  const loan = createLoan(camera),
    opening = createOpening(ctx as unknown as Ctx, loan)
  /** Every picture of it: where the camera is, how it looks, and whether it has jumped there. */
  const go = (seconds: number, press = -1) => {
    const out: { p: THREE.Vector3; turn: THREE.Quaternion; fov: number; k: number; cut: boolean; focus: number }[] = []
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      opening.frame(DT, i === press)
      const cut = opening.cut()
      if (!opening.shot) {
        if (out.length)
          out.push({
            p: camera.position.clone(),
            turn: camera.quaternion.clone(),
            fov: camera.fov,
            k: 1,
            cut,
            focus: opening.focus,
          })
        break
      }
      opening.put()
      out.push({
        p: camera.position.clone(),
        turn: camera.quaternion.clone(),
        fov: camera.fov,
        k: opening.shot.k,
        cut,
        focus: opening.focus,
      })
      loan.back()
    }
    return out
  }
  return { camera, ctx, loan, opening, go }
}

describe('the opening shot', () => {
  it('goes the three ways of the map in 5 s, with a cut before each and none at the end', () => {
    const s = set()
    expect(s.opening.begin()).toBe(5)
    expect(all).toBe(5)
    const way = s.go(8)
    expect(way.length * DT).toBeCloseTo(5, 1)
    expect(s.opening.shot).toBeNull()
    expect(way.flatMap((w, i) => (w.cut ? [Math.round(i * DT * 10) / 10] : []))).toEqual([0, 2, 3.5])
    expect(way[0]!.p.distanceTo(v(SHOTS[0]!.from))).toBeLessThan(0.1)
    expect(way[115]!.p.distanceTo(v(SHOTS[0]!.to))).toBeLessThan(0.2)
    expect(way[122]!.p.distanceTo(v(SHOTS[1]!.from))).toBeLessThan(0.3)
    expect(way[200]!.focus).toBe(0)
    expect(way[212]!.focus).toBe(OPENING.focus)
    expect(way[285]!.focus).toBeLessThan(0.15)
    expect(way.at(-1)!.focus).toBe(0) // the hall opens up like a lens
    for (let i = 1; i < way.length; i++)
      if (!way[i]!.cut) {
        expect(way[i]!.p.distanceTo(way[i - 1]!.p), `${i}`).toBeLessThan(0.1)
        expect(way[i]!.turn.angleTo(way[i - 1]!.turn), `${i}`).toBeLessThan(0.03)
        expect(way[i]!.k).toBeGreaterThan(way[i - 1]!.k)
      }
  })
  it('takes 5 s on a slow computer too, and shows the view of the player before the run however long a picture takes', () => {
    for (const long of [0.12, 0.7, 2.4, 9]) {
      const s = set()
      s.opening.begin()
      let time = 0,
        k = 0,
        pictures = 0
      // The very sum by which sound tells the end from a press: what was left was no more than a step of the game.
      while (s.opening.shot) {
        k = s.opening.shot.k
        s.opening.frame(long, false)
        time += long
        if (s.opening.shot) {
          s.opening.put()
          s.loan.back()
          pictures++
        }
      }
      expect(time, `${long}`).toBeLessThanOrEqual(5 + 2 * long)
      expect(pictures, `${long}`).toBeGreaterThan(0)
      expect(k + Math.min(long, 0.1) / 5, `${long}`).toBeGreaterThan(1 - 1e-4)
    }
    // A press ends it in a long picture as in a short one.
    const s = set()
    s.opening.begin()
    s.opening.frame(2.4, true)
    expect(s.opening.shot).toBeNull()
    expect(s.opening.cut()).toBe(true)
  })
  it('ends in the eyes of the player, whatever field of view they have, and on a phone held upright', () => {
    for (const fov of [60, 78, 100])
      for (const aspect of [1.6, 0.46]) {
        const s = set({ fov, aspect })
        s.opening.begin()
        const way = s.go(8),
          end = way.at(-1)!,
          before = way.at(-2)!
        expect(end.p.toArray()).toEqual([START.at[0], 1.65, START.at[2]])
        expect(end.fov).toBe(fov)
        expect(before.p.distanceTo(end.p)).toBeLessThan(0.02)
        expect(before.turn.angleTo(end.turn)).toBeLessThan(0.01)
        expect(Math.abs(before.fov - end.fov)).toBeLessThan(0.5)
        for (const w of way) expect(w.fov).toBeLessThanOrEqual(Math.max(100, fov))
      }
  })
  it('ends at once with a press, and says that the picture has jumped', () => {
    const s = set()
    s.opening.begin()
    const way = s.go(8, 40)
    expect(way).toHaveLength(41)
    expect(way.at(-1)!.cut).toBe(true)
    expect(way.at(-1)!.p.x).toBe(START.at[0])
    expect(s.opening.shot).toBeNull()
    s.opening.frame(DT, false)
    s.opening.put()
    expect(s.opening.cut()).toBe(false)
    expect(s.camera.position.x).toBe(START.at[0])
  })
  it('does not begin without moments or without ways, stops when they are turned off, and begins again from the start', () => {
    expect(set({ cinematic: false }).opening.begin()).toBe(0)
    expect(set({ ways: 0 }).opening.begin()).toBe(0)
    expect(set({ ways: 1 }).opening.begin()).toBe(2)
    const s = set()
    s.opening.begin()
    s.go(3)
    s.ctx.settings.cinematic = false
    expect(s.go(1).length).toBeLessThan(2)
    expect(s.opening.shot).toBeNull()
    s.ctx.settings.cinematic = true
    s.opening.begin()
    s.go(1)
    s.opening.stop()
    expect(s.opening.shot).toBeNull()
    s.opening.begin()
    expect(s.opening.shot!.k).toBe(0)
    expect(s.go(8).length * DT).toBeCloseTo(5, 1)
  })
})
