import { describe, expect, it } from 'vitest'
import { HOLDS } from '../../src/weapons/holds.ts'
import { createRecoil, type Chain } from '../../src/weapons/recoil.ts'
import { GUNS } from '../../src/weapons/table.ts'

/** One shot from the hip, looked at `hz` times a second: where the gun is after each frame. */
function shot(k: Chain, hz: number, seconds = 1.5) {
  const r = createRecoil()
  r.take(k)
  r.fire(k, 1, 1, 0.01)
  return Array.from({ length: Math.round(seconds * hz) }, () => {
    r.step(1 / hz)
    r.show(k, 0)
    return { z: r.z, y: r.y, rx: r.rx, ry: r.ry, rz: r.rz }
  })
}
/** The same gun with only its shoulder left. */
const shoulder = (k: Chain): Chain => ({ ...k, back: 0, up: 0, roll: 0 })
const peak = (xs: number[], hz: number) => {
  let at = 0
  xs.forEach((x, i) => {
    if (Math.abs(x) > Math.abs(xs[at]!)) at = i
  })
  return (at + 1) / hz
}

describe('the recoil', () => {
  for (const [id, { kick }] of Object.entries(HOLDS).filter(([id]) => id in GUNS)) {
    it(`of the ${id} goes through the gun first, then through the wrists, and the shoulder comes last`, () => {
      const only = { ...kick, shoulder: { ...kick.shoulder, back: 0, lift: 0, up: 0, roll: 0 } },
        gun = shot(only, 480),
        arm = shot(shoulder(kick), 480)
      const back = peak(
          gun.map(p => p.z),
          480,
        ),
        up = peak(
          gun.map(p => p.rx),
          480,
        ),
        push = peak(
          arm.map(p => p.z),
          480,
        )
      expect(up).toBeGreaterThan(back)
      expect(push).toBeGreaterThan(up + 0.02)
      // What the hold says is how far the shoulder really goes.
      expect(Math.max(...arm.map(p => p.z))).toBeCloseTo(kick.shoulder.back, 4)
    })
    it(`of the ${id} is the same at 30, 60 and 144 pictures a second, and all of it is over in the end`, () => {
      const fine = shot(kick, 1440),
        at = (t: number) => fine[Math.round(t * 1440) - 1]!
      for (const hz of [30, 60, 144])
        shot(kick, hz).forEach((p, i) => {
          const q = at((i + 1) / hz)
          expect(Math.abs(p.z - q.z), `${hz}`).toBeLessThan(0.0015)
          expect(Math.abs(p.rx - q.rx), `${hz}`).toBeLessThan(0.004)
          expect(Math.abs(p.rz - q.rz), `${hz}`).toBeLessThan(0.004)
        })
      const end = fine.at(-1)!
      for (const x of Object.values(end)) expect(Math.abs(x)).toBeLessThan(0.002)
    })
  }
  it('drives the pistol back into the hand, then settles for the next trigger pull', () => {
    const k = HOLDS.sidearm.kick
    for (const hz of [30, 60, 144]) {
      const frames = shot(k, hz)
      const peakBack = Math.max(...frames.map(p => p.z))
      const peakRise = Math.max(...frames.map(p => p.rx))
      // A decisive 5–6 cm compression with about 15–18 degrees of wrist travel.
      expect(peakBack).toBeGreaterThan(0.05)
      expect(peakBack).toBeLessThan(0.061)
      expect(peakRise).toBeGreaterThan(0.26)
      expect(peakRise).toBeLessThan(0.32)
      // By the next legal shot the wrists have taken most of the kick.
      const next = Math.ceil((hz * 60) / GUNS.sidearm.stats.rpm) - 1
      expect(Math.abs(frames[next].rx)).toBeLessThan(0.04)
    }
  })
  it('is told a frame ahead without moving anything, and the next frame shows just that', () => {
    const k = HOLDS.pump!.kick,
      r = createRecoil()
    r.take(k)
    r.fire(k, 1, 1, 0.01)
    r.step(1 / 60)
    r.show(k, 0)
    const now = { ...r }
    r.ahead(1 / 60, k, 0)
    const told = { z: r.z, y: r.y, rx: r.rx, ry: r.ry, rz: r.rz }
    r.show(k, 0)
    expect({ ...r }).toEqual(now)
    r.step(1 / 60)
    r.show(k, 0)
    expect({ z: r.z, y: r.y, rx: r.rx, ry: r.ry, rz: r.rz }).toEqual(told)
  })
  it('goes on where it is when the same gun gets other numbers, and starts from rest with another gun', () => {
    const k = HOLDS.lmg!.kick,
      less = { ...k, up: k.up * 0.5 },
      r = createRecoil(),
      went = () => {
        r.show(k, 0)
        return { z: r.z, rx: r.rx, rz: r.rz }
      }
    r.take(k)
    r.fire(k, 1, 1, 0.01)
    r.step(0.05)
    const before = went()
    expect(before.z).toBeGreaterThan(0.02)
    r.take(less, true)
    expect(went()).toEqual(before)
    r.step(1 / 60)
    const on = went()
    expect(on.z).toBeGreaterThan(before.z * 0.5)
    expect(on.z).toBeLessThan(before.z)
    r.take(less)
    for (const x of Object.values(went())) expect(Math.abs(x)).toBe(0)
  })
  it('of two shots in a row is not quite the same, and of the same run it is', () => {
    const k = HOLDS.carbine!.kick,
      run = () => {
        const r = createRecoil()
        r.take(k)
        return [0, 1, 2].map(() => {
          r.rest()
          r.fire(k, 1, 1, 0.01)
          r.step(0.05)
          r.show(k, 0)
          return r.rz
        })
      }
    const a = run()
    expect(new Set(a.map(x => x.toFixed(4))).size).toBe(3)
    expect(run()).toEqual(a)
    // A second run with the same gun in the same page as well.
    const r = createRecoil(),
      again = () => {
        r.take(k)
        return [0, 1].map(() => {
          r.rest()
          r.fire(k, 1, 1, 0.01)
          r.step(0.05)
          r.show(k, 0)
          return r.rz
        })
      },
      first = again()
    r.anew()
    expect(again()).toEqual(first)
  })
})
