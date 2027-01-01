// The solids of the roller gate, as the game reads them: what is in the file, how large it is, and whether it still fits the measures of the machine.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DRIVE, GATE, wheel } from '../../src/stations/machine.ts'
import { KIND } from '../../src/stations/materials.ts'
import { readSolids, type Solid, type SolidName } from '../../src/stations/solids.ts'

const NAMES: SolidName[] = [
  'sprocket-big',
  'sprocket-small',
  'link-inner',
  'link-outer',
  'drum',
  'cheek',
  'gearbox',
  'motor',
  'fan',
  'brake-drum',
  'brake-arm',
  'brake-coil',
  'brake-core',
  'bracket',
  'bar',
  'guide',
  'limit-body',
  'limit-lever',
  'box',
  'contactor',
  'contactor-bridge',
  'hand-box',
  'hand-wheel',
]
const raw = readFileSync('public/stations/gate.bin'),
  { parts, places } = readSolids(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
const solid = (name: SolidName) => parts.get(name)!,
  triangles = (g: Solid) => g.i.length / 3
const span = (g: Solid, axis: number, only: (j: number) => boolean = () => true) => {
  let lo = Infinity,
    hi = -Infinity
  for (let j = 0; j < g.p.length / 3; j++)
    if (only(j)) {
      lo = Math.min(lo, g.p[j * 3 + axis])
      hi = Math.max(hi, g.p[j * 3 + axis])
    }
  return [lo, hi] as const
}
/** Where points lie round the axis of a wheel, from +z towards +y. */
const round = (g: Solid) =>
  Array.from({ length: g.p.length / 3 }, (_, j) => ({
    r: Math.hypot(g.p[j * 3 + 1], g.p[j * 3 + 2]),
    a: Math.atan2(g.p[j * 3 + 1], g.p[j * 3 + 2]),
  }))

describe('the file', () => {
  it('has every part, and stays small', () => {
    expect([...parts.keys()].sort()).toEqual([...NAMES].sort())
    expect(raw.byteLength).toBeLessThanOrEqual(300000)
    expect([...parts.values()].reduce((n, g) => n + triangles(g), 0)).toBeLessThanOrEqual(18000)
    for (const [name, g] of parts) expect(triangles(g), name).toBeLessThanOrEqual(name.startsWith('link') ? 110 : 2500)
  })
  it.each(NAMES)('gives %s whole: points, normals, colours and corners', name => {
    const g = solid(name),
      n = g.p.length / 3,
      kinds = new Set<number>(Object.values(KIND))
    let odd = 0,
      dark = 0,
      away = 0
    expect(n).toBeGreaterThan(0)
    expect([g.n.length, g.uv.length, g.c!.length, g.k.length]).toEqual([n * 3, n * 2, n * 4, n])
    expect([...g.p, ...g.uv, ...g.c!].every(Number.isFinite)).toBe(true)
    for (let j = 0; j < n; j++) {
      if (Math.abs(Math.hypot(g.n[j * 3], g.n[j * 3 + 1], g.n[j * 3 + 2]) - 1) > 0.02) odd++
      if (g.c!.slice(j * 4, j * 4 + 4).some(x => x < 0 || x > 1.1)) dark++
    }
    expect(odd, 'normals that are not 1 long').toBe(0)
    expect(dark, 'colours out of range').toBe(0)
    expect(g.k.every(k => kinds.has(k))).toBe(true)
    expect(g.i.length % 3).toBe(0)
    expect(g.i.every(i => i < n)).toBe(true)
    expect(new Set(g.i).size, 'every point is used').toBe(n)
    // The side that a triangle shows is the side that its normals say.
    for (let t = 0; t < g.i.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => g.i[t + k] * 3),
        u = [0, 1, 2].map(k => g.p[b + k] - g.p[a + k]),
        v = [0, 1, 2].map(k => g.p[c + k] - g.p[a + k]),
        m = [0, 1, 2].map(k => g.n[a + k] + g.n[b + k] + g.n[c + k])
      const x = u[1] * v[2] - u[2] * v[1],
        y = u[2] * v[0] - u[0] * v[2],
        z = u[0] * v[1] - u[1] * v[0],
        area = Math.hypot(x, y, z)
      if (area > 1e-8 && x * m[0] + y * m[1] + z * m[2] < -0.05 * area) away++
    }
    expect(away, 'triangles that look the wrong way').toBe(0)
  })
  it('says where the parts are that machine.json does not place', () => {
    for (const name of [
      'fan',
      'brake-core',
      'limit-body',
      'limit-lever',
      'contactor',
      'hand-box',
      'hand-wheel',
      'motor-cable',
      'coil-cable',
      'limit-cable',
      'box-cable-top',
      'box-lamp-left',
      'box-lamp-right',
    ])
      expect(places[name], name).toHaveLength(3)
    expect(places.fan[1]).toBeCloseTo(DRIVE.y, 4)
    expect(places.fan[2]).toBeCloseTo(DRIVE.z, 4)
    expect(places['limit-lever']).toEqual(places['limit-body'])
  })
})

describe('the measures', () => {
  it.each([
    ['sprocket-big', GATE.teeth.big],
    ['sprocket-small', GATE.teeth.small],
  ] as const)('%s has its teeth, with a gap at +z', (name, count) => {
    const points = round(solid(name)),
      tip = Math.max(...points.map(q => q.r)),
      R = wheel(count),
      step = (2 * Math.PI) / count
    expect(tip).toBeGreaterThan(R)
    expect(tip).toBeLessThan(R + GATE.chain.roller)
    // Along the rim, each tooth is one run of points that reach the tips.
    const at = points
      .filter(q => q.r > tip - 2e-4)
      .map(q => q.a)
      .sort((a, b) => a - b)
    let peaks = 0
    at.forEach((a, i) => {
      if (a - (i ? at[i - 1] : at[at.length - 1] - 2 * Math.PI) > step / 2) peaks++
    })
    expect(peaks).toBe(count)
    expect(Math.min(...at.map(Math.abs)), 'nothing stands at +z').toBeGreaterThan(step / 4)
    // A roller that lies in the gap touches the seat and does not go into it.
    const seat = points.filter(q => q.r > R - GATE.chain.roller * 1.3),
      far = Math.min(...seat.map(q => Math.hypot(q.r * Math.cos(q.a) - R, q.r * Math.sin(q.a))))
    expect(far).toBeGreaterThan(GATE.chain.roller - 5e-5)
    expect(far).toBeLessThan(GATE.chain.roller + 3e-4)
  })
  it('the links have the pitch of the chain, and the rollers its size', () => {
    const inner = solid('link-inner'),
      near = (g: Solid, j: number) => g.k[j] === KIND.bright,
      half = GATE.chain.pitch / 2
    for (const s of [1, -1]) {
      const [lo, hi] = span(inner, 2, j => near(inner, j) && inner.p[j * 3 + 2] * s > 0)
      expect((lo + hi) / 2).toBeCloseTo(s * half, 3)
      expect((hi - lo) / 2).toBeGreaterThan(GATE.chain.roller * 0.93)
      expect((hi - lo) / 2).toBeLessThan(GATE.chain.roller + 5e-5)
    }
    const outer = solid('link-outer')
    for (const s of [1, -1]) {
      const [lo, hi] = span(outer, 2, j => near(outer, j) && outer.p[j * 3 + 2] * s > 0)
      expect((lo + hi) / 2).toBeCloseTo(s * half, 3)
    }
    // The outer plates lie outside of the inner ones, and one link ends where the next but one begins.
    expect(span(outer, 0)[1]).toBeGreaterThan(span(inner, 0)[1])
    expect(span(inner, 2)[1]).toBeLessThan(GATE.chain.pitch)
  })
  it('the drum is as thick and as long as it must be', () => {
    const g = solid('drum'),
      tube = round(g)
        .filter((_, j) => Math.abs(g.p[j * 3]) < GATE.drum.half - 1e-3 && Math.abs(g.p[j * 3]) > 1.46)
        .map(q => q.r)
    expect(Math.max(...tube)).toBeCloseTo(GATE.drum.r, 4)
    expect(span(g, 0)[1]).toBeCloseTo(GATE.chain.x + 0.04, 3)
    expect(span(g, 0)[0]).toBeCloseTo(-1.62, 3)
    // Whatever sticks out of the tube stays below the first layer of the curtain, which has slats of some depth.
    expect(Math.max(...round(g).map(q => q.r))).toBeLessThan(GATE.drum.first + GATE.slat.layer - GATE.slat.sag)
  })
  it('the bar fits its guides and strikes the switch in time', () => {
    const bar = solid('bar'),
      guide = solid('guide'),
      pin = places['limit-lever']
    expect(span(bar, 0)[0]).toBeCloseTo(-GATE.bar.w / 2, 3)
    expect(span(bar, 0)[1]).toBeCloseTo(GATE.bar.w / 2, 3)
    expect(span(bar, 1)[0]).toBeCloseTo(0, 3)
    const inside = span(bar, 2, j => Math.abs(bar.p[j * 3]) > GATE.opening.w / 2 + 0.006)
    expect(inside[1] - inside[0]).toBeLessThan(GATE.guide.gap - 0.002)
    // Nothing of the guide stands where the slats run.
    for (let j = 0; j < guide.p.length / 3; j++) {
      const [x, y, z] = guide.p.slice(j * 3, j * 3 + 3)
      if (x < GATE.guide.deep - 1e-3 && y < GATE.guide.y - 0.06)
        expect(Math.abs(z - GATE.guide.z)).toBeGreaterThan(GATE.guide.gap / 2 - 1e-3)
    }
    // The finger is the part of the bar that stands out farthest at its right end. The lever lies level when it meets it.
    const lever = solid('limit-lever'),
      reach = -span(lever, 0)[0],
      finger = (j: number) => bar.p[j * 3] > 1.38 && bar.p[j * 3 + 2] > 0.05,
      [low, high] = span(bar, 1, finger),
      [near, out] = span(bar, 0, finger)
    expect((near + out) / 2).toBeCloseTo(1.395, 3)
    expect(pin[0] - (near + out) / 2).toBeCloseTo(0.055, 3)
    expect(reach).toBeGreaterThan(0.055)
    const roll = -span(lever, 1, j => lever.k[j] === KIND.brass)[0]
    expect(pin[1] - roll - high).toBeCloseTo(GATE.run.limit, 3)
    expect(high - low).toBeGreaterThan(0.01)
  })
})
