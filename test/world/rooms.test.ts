import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIRES, LAMPS, VIEWS, VIEW_BOXES, WINDOWS, ZONES, zoneOf, type V3 } from '../../src/world/layout.ts'
import { INNER, LEVELS, ROOMS, WIDE, roughAt } from '../../src/world/rooms.ts'
import { stamp } from '../../tools/world/stamp.ts'

/** A function out of the shader, made to run here: its own text, so that nobody has to keep a second one. */
function shader<T>(name: string, ...args: string[]): T {
  const start = ROOMS.search(new RegExp(`(float|vec2) ${name}\\(`))
  expect(start, name).toBeGreaterThan(-1)
  const open = ROOMS.indexOf('{', start)
  let end = open,
    deep = 0
  do {
    if (ROOMS[end] === '{') deep++
    if (ROOMS[end] === '}') deep--
  } while (end++ < ROOMS.length && deep)
  const body = ROOMS.slice(open + 1, end - 1)
    .replace(/\bfloat /g, 'let ')
    .replace(/\b(abs|min|max)\(/g, 'Math.$1(')
    .replace(/\bvec2\(/g, 'pair(')
  const run = new Function('pair', 'mix', 'smoothstep', ...args, body)
  return ((...v: unknown[]) =>
    run(
      (a: number, b: number) => [a, b],
      (a: number, b: number, k: number) => a + (b - a) * k,
      (a: number, b: number, x: number) => {
        const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
        return t * t * (3 - 2 * t)
      },
      ...v,
    )) as T
}
const fold = shader<(d: { x: number; y: number; z: number }) => [number, number]>('wFold', 'd'),
  edge = shader<(p: number, r: number, low: number, high: number) => number>('wEdge', 'p', 'r', 'low', 'high'),
  fires = shader<(z: number, x: number, y: number) => number>('wFires', 'z', 'x', 'y'),
  behind = shader<(z: number) => number>('wBehind', 'z')
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  size = (a: V3) => Math.hypot(...a),
  between = (a: V3, b: V3) =>
    (Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / size(a) / size(b))) * 180) / Math.PI

/** From p along r to the box: what a surface at p is shown. */
function meets(p: V3, r: V3, box: number, from = p, past = p): V3 {
  const [low, high] = VIEW_BOXES[box]!,
    l: V3 = [low[0], low[1], box === 2 ? fires(from[2], past[0], past[1]) : low[2]],
    k = Math.min(...[0, 1, 2].map(i => edge(p[i]!, r[i]!, l[i]!, high[i]!)))
  return [p[0] + r[0] * k, p[1] + r[1] * k, p[2] + r[2] * k]
}
const views = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12]]
/** By how many degrees a thing at `at` is away from its place in a mirror at p, with each picture for as much as the shader takes of it. */
function off(p: V3, at: V3, box: number): number {
  const list = views[box]!,
    far = list.map(i => size(minus(p, VIEWS[i]!))),
    most = Math.max(...far),
    raw = list.length > 1 ? far.map((f, i) => (most - f) ** 2 * (box === 2 && i === 2 ? behind(p[2]) : 1)) : [1],
    sum = raw.reduce((a, b) => a + b)
  let all = 0,
    share = 0
  raw.forEach((w, i) => {
    const far = Math.max(0, p[2] - FIRES) / Math.max(1e-3, p[2] - at[2]),
      past = p.map((v, i) => v + (at[i]! - v) * far) as unknown as V3
    const t = Math.min(1, Math.max(0, (w / sum - 0.15) / 0.7)),
      k = list.length > 1 ? t * t * (3 - 2 * t) : 1,
      eye = VIEWS[list[i]!]!
    if (k) {
      all += k * between(minus(meets(eye, minus(at, eye), box, p, past), p), minus(at, p))
      share += k
    }
  })
  return all / share
}

describe('what shines', () => {
  const rooms = [
    ...ZONES.map((z, box) => ({ id: z.id as string, box, rect: z.rects[0]! })),
    { id: 'nook', box: 4, rect: ZONES[2]!.rects[1]! },
  ]
  // The nook is a part of the boiler house with a box of its own, as in wShine. It has no window today; one that is put there is measured against its box.
  const room = (x: number, z: number) => (zoneOf(x, z) === 'boiler' && x < 2.2 && z < 5.2 ? 'nook' : zoneOf(x, z))
  for (const {
    id,
    box,
    rect: [x0, x1, z0, z1],
  } of rooms)
    it(`shows the lamps and windows of the ${id} where they are`, () => {
      const here = (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1
      // Not the slip, which is a gate to the sea, and no window. A fire shines only on what is before it.
      const things = [
        ...LAMPS.filter(l => here(l.at[0], l.at[2])).map(l => ({ id: l.id, at: l.at, fire: l.kind === 'fire' })),
        ...WINDOWS.filter(w => !w.open && room(w.at[0], w.at[2]) === id).map(w => ({
          id: w.id,
          at: [w.at[0], w.at[1] + 1.4, w.at[2]] as V3,
          fire: false,
        })),
      ]
      expect(things.length).toBeGreaterThan(0)
      for (const t of things) {
        const all: number[] = []
        for (let x = x0 + 0.8; x < x1 - 0.6; x += 0.7)
          for (let z = z0 + 0.8; z < z1 - 0.6; z += 0.7)
            for (const y of [0, 0.9])
              if (!t.fire || (z > FIRES + 0.2 && Math.abs(x - t.at[0]) < 4)) all.push(off([x, y, z], t.at, box))
        all.sort((a, b) => a - b)
        expect(all.length, t.id).toBeGreaterThan(10)
        expect(all[Math.ceil(all.length * 0.9) - 1], t.id).toBeLessThan(5)
      }
    })
  it('stands inside its box with every picture, and free', () => {
    views.forEach((list, box) => {
      for (const i of list) {
        const p = VIEWS[i]!,
          [low, high] = VIEW_BOXES[box]!
        for (const k of [0, 1, 2]) {
          expect(p[k]!).toBeGreaterThan(low[k]!)
          expect(p[k]!).toBeLessThan(high[k]!)
        }
      }
    })
    expect(views.flat().length + 1).toBe(VIEWS.length)
  })
  it('has every direction at its own place, and those beside each other beside each other', () => {
    const at = (x: number, y: number, z: number) => fold({ x, y, z })
    expect(at(0, 1, 0)).toEqual([0, 0])
    expect(at(1, 0, 0)[0]).toBe(1)
    expect(at(0, 0, 1)[1]).toBe(1)
    for (const v of at(0, -1, 0)) expect(Math.abs(v)).toBe(1)
    // The lower half is folded out: where it ends, the picture goes on at the mirrored place of the same side.
    for (let a = 0.05; a < Math.PI * 2; a += 0.1)
      for (const y of [-0.2, -0.7, -2]) {
        const p = at(Math.cos(a), y, Math.sin(a))
        expect(Math.max(...p.map(Math.abs))).toBeLessThanOrEqual(1)
        expect(Math.abs(p[0]) + Math.abs(p[1])).toBeGreaterThan(1)
      }
    for (const [x, z] of [
      [1e-6, 0.4],
      [0.4, 1e-6],
    ] as const) {
      const p = at(x, -1, z),
        q = at(x < z ? -x : x, -1, x < z ? z : -z)
      expect(p[0]).toBeCloseTo(x < z ? -q[0] : q[0], 4)
      expect(p[1]).toBeCloseTo(x < z ? q[1] : -q[1], 4)
      expect(Math.max(Math.abs(p[0]), Math.abs(p[1]))).toBeCloseTo(1, 4)
    }
    // The outermost look falls on the middle of the outermost texel, even in the smallest level, so nothing has to be blended with what is not there.
    const least = WIDE >> (LEVELS - 1)
    expect((0.5 - INNER / 2) * least).toBeCloseTo(0.5, 6)
  })
  it('has a level for every roughness, each rougher than the last', () => {
    for (let l = 1; l < LEVELS; l++) {
      expect(roughAt(l)).toBeGreaterThan(roughAt(l - 1))
      expect((LEVELS - 1) * (roughAt(l) / 0.85) ** 0.6667).toBeCloseTo(l, 2)
    }
  })
  // rooms.ts gives its levels to a CompressedArrayTexture with RGBA, because a DataArrayTexture uploads only the first. If a new three no longer sends that the plain way, it shows here.
  it('goes to the graphics card as what it is, level by level', () => {
    const s = readFileSync(
      new URL('../../node_modules/three/src/renderers/webgl/WebGLTextures.js', import.meta.url),
      'utf8',
    )
    const from = s.indexOf('if ( texture.isCompressedArrayTexture ) {'),
      kind = s.slice(
        from,
        s.indexOf(
          '} else {',
          s.indexOf(
            'texImage3D( _gl.TEXTURE_2D_ARRAY, i,',
            s.indexOf('} else {\n\n\t\t\t\t\t\t\tif ( useTexStorage ) {', from),
          ),
        ),
      )
    const plain = kind.slice(kind.indexOf('} else {\n\n\t\t\t\t\t\t\tif ( useTexStorage ) {'))
    expect(from).toBeGreaterThan(0)
    expect(kind).toContain('if ( texture.format !== RGBAFormat ) {')
    expect(plain).toContain('state.texSubImage3D( _gl.TEXTURE_2D_ARRAY, i, 0, 0, 0,')
    expect(plain).not.toContain('compressedTex')
  })
  it('was taken of the map as it is now: node tools/world/rooms.ts', () => {
    expect(JSON.parse(readFileSync(new URL('../../tools/world/rooms.json', import.meta.url), 'utf8')).map).toBe(stamp())
  })
})
