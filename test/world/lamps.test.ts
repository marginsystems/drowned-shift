import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx } from '../../src/contract.ts'
import { createLamps } from '../../src/world/lamps.ts'
import { ZONES } from '../../src/world/layout.ts'

/** Plays so many seconds at a height of the tide, with a new tide every 40 s, and gives back the most changes that the light of one
 *  room and of the sky make in any one second. A change is one that a pale wall could show: by an eighth of the full light. */
function changes(seconds: number, tide: number, calm: boolean, age = 0) {
  const heard: (() => void)[] = [], power = ZONES.map(() => new THREE.Vector3(1, 1, 1)), ctx = { now: 0, quality: 'high', settings: { fewerFlashes: calm }, camera: new THREE.PerspectiveCamera(), bus: { on: (n: string, f: () => void) => { if (n === 'tide:start') heard.push(f) } } }
  const lamps = createLamps(ctx as unknown as Ctx, power, {}, { now: age }), seen = ZONES.filter(z => z.id !== 'boiler').map(z => ({ i: ZONES.indexOf(z), at: [] as number[], from: 1, way: 0 })), sky = { at: [] as number[], from: 0, way: 0 }
  const turn = (s: { at: number[]; from: number; way: number }, v: number) => {
    if (s.way >= 0 ? v > s.from : v < s.from) s.from = v
    if (Math.abs(v - s.from) > 0.125) { s.at.push(ctx.now); s.way = Math.sign(v - s.from); s.from = v } else if (!s.way && Math.abs(v - s.from) > 0) s.way = 0
  }
  let most = 0, flashes = 0, dark = 0
  for (let n = 0; n < seconds / STEP; n++) {
    ctx.now += STEP
    if (n % (40 / STEP) === 0) for (const f of heard) f()
    lamps.step(STEP, tide); lamps.frame(STEP, 'packing')
    const was = sky.at.length; turn(sky, lamps.flash); flashes += sky.at.length - was
    for (const s of seen) {
      const had = s.at.length; turn(s, power[s.i]!.x); dark += s.at.length - had
      const since = (v: number[]) => { while (v.length && v[0]! < ctx.now - 1) v.shift(); return v.length }
      most = Math.max(most, since(s.at) + since(sky.at))
    }
  }
  return { most, flashes, dark }
}

describe('the lamps and the storm', () => {
  it('get worse with the night: more lightning, and lamps that fail more often', () => {
    const young = changes(1800, 0.5, false), old = changes(1800, 0.5, false, 1); expect(old.flashes).toBeGreaterThan(young.flashes * 1.15); expect(old.dark).toBeGreaterThan(young.dark * 1.1)
  })
  it('flash no more than three times in any second, together', () => {
    for (const [tide, age] of [[0, 0], [0.5, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const r = changes(1800, tide, false, age)
      expect(r.flashes, 'there is lightning').toBeGreaterThan(20); expect(r.dark, 'and lamps fail').toBeGreaterThan(100)
      expect(r.most, `changes in one second at height ${tide} of the ${age ? 'tenth' : 'first'} tide`).toBeLessThanOrEqual(6)
    }
  })
  it('flash not at all when that is asked for: they fade', () => {
    for (const age of [0, 1]) for (const tide of [0, 1]) { const r = changes(1800, tide, true, age); expect(r.most, `height ${tide}, age ${age}`).toBeLessThanOrEqual(2) }
  })
})
