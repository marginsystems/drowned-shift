// Makes the rooms once more with far fewer triangles, for where nobody can tell: public/world/rooms-thin.bin. See `thin` in src/world/look.ts.
// npm install --no-save meshoptimizer@0.22   (MIT, only for this)
// node tools/world/thin.ts [--out public/world]   after every bake of the building. A second or two.
//
// It writes only lists of triangles. Their corners are some of those the room has, so the light, the pictures and the places are the same.
// What glows stays as it is: a lamp in a puddle is the first thing one sees there.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { MeshoptSimplifier as M } from 'meshoptimizer/meshopt_simplifier.module.js'

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'public/world'
/** far: how far a surface may move, in metres, as meshoptimizer reckons it. test/world/thin.test.ts measures what comes of it. loose: whether whole things that are about as small as that may go. */
export const LEVELS = [
  { far: 0.01, loose: false },
  { far: 0.04, loose: true },
]
/** What else is a loss, beside the place of a surface: so many metres does a whole step of each of these count, from 0 to 1 or by a length of 1.
 *  The way it faces, its tint, its three kinds of light, and where it lies in the maps of light and in its picture. The light counts so much because the
 *  corners hold its cube root. With less, a long pipe under the ceiling had the light of its brightest end all along. */
const COUNTS = { n: 0.08, t: 1.6, a: 6.4, b: 6.4, c: 6.4, lm: 40, uv: 0.4 }
await M.ready
M.useExperimentalFeatures = true // that is what it calls the leaving out of small things
/** A mesh of cannery.bin: how much there is of it, and where in the file each list of it begins. wide: how far uv reaches. */
interface Mesh {
  name: string
  props: boolean
  vertices: number
  triangles: number
  short: boolean
  index: number
  p: number
  n: number
  d: number
  t: number
  a: number
  b: number
  c: number
  lm: number
  uv: number
  wide: number[]
}
type Kind = [from: ArrayLike<number>, step: number, count: number, unit: (c: number) => number, counts: number]
const raw = readFileSync('public/world/cannery.bin'),
  file = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  head = new Uint32Array(file, 0, 1)[0],
  info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as { meshes: Mesh[] },
  base = 4 + head
const lists: Uint32Array[] = [],
  meshes: { name: string; props: boolean; levels: number[][] }[] = []
let at = 0
for (const m of info.meshes) {
  if (/door|glass/.test(m.name)) continue
  const places = new Float32Array(file.slice(base + m.p, base + m.p + m.vertices * 12)),
    list = m.short
      ? Uint32Array.from(new Uint16Array(file.slice(base + m.index, base + m.index + m.triangles * 6)))
      : new Uint32Array(file.slice(base + m.index, base + m.index + m.triangles * 12))
  const wide = [0, 1, 2].map(k => {
      let low = Infinity,
        high = -Infinity
      for (let i = k; i < places.length; i += 3) {
        low = Math.min(low, places[i])
        high = Math.max(high, places[i])
      }
      return high - low
    }),
    across = Math.max(...wide)
  const bytes = <T>(Kind: { new (from: ArrayBuffer): T; BYTES_PER_ELEMENT: number }, o: number, n: number) =>
      new Kind(file.slice(base + o, base + o + n * m.vertices * Kind.BYTES_PER_ELEMENT)),
    n = bytes(Int8Array, m.n, 4),
    data = bytes(Uint8Array, m.d, 4),
    lm = bytes(Uint16Array, m.lm, 2),
    uv = bytes(Uint16Array, m.uv, 2)
  const kinds: Kind[] = [
    [n, 4, 3, () => 1 / 127, COUNTS.n],
    ...(['t', 'a', 'b', 'c'] as const).map((k): Kind => [bytes(Uint8Array, m[k], 4), 4, 4, () => 1 / 255, COUNTS[k]]),
    [lm, 2, 2, () => 1 / 65535, COUNTS.lm],
    [uv, 2, 2, c => m.wide[c] / 65535, COUNTS.uv],
  ]
  const each = kinds.reduce((sum, k) => sum + k[2], 0),
    more = new Float32Array(each * m.vertices),
    weights: number[] = []
  let o = 0
  for (const [from, step, count, unit, counts] of kinds)
    for (let c = 0; c < count; c++, o++) {
      weights.push(counts / across)
      for (let i = 0; i < m.vertices; i++) more[i * each + o] = from[i * step + c] * unit(c)
    }
  const glows: number[] = [],
    dull: number[] = []
  for (let i = 0; i < list.length; i += 3)
    (data[list[i] * 4 + 3] || data[list[i + 1] * 4 + 3] || data[list[i + 2] * 4 + 3] ? glows : dull).push(
      list[i],
      list[i + 1],
      list[i + 2],
    )
  const levels = LEVELS.map(({ far, loose }) => {
    const [some] = M.simplifyWithAttributes(
        Uint32Array.from(dull),
        places,
        3,
        more,
        each,
        weights,
        null,
        0,
        far,
        loose ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute'],
      ),
      less = new Uint32Array(some.length + glows.length)
    less.set(some)
    less.set(glows, some.length)
    lists.push(less)
    const l = [at, less.length / 3]
    at += less.length
    return l
  })
  meshes.push({ name: m.name, props: m.props, levels })
  console.log(
    m.name + (m.props ? ' scans' : ''),
    m.triangles,
    '->',
    levels.map(l => l[1]).join(', '),
    'of which glow',
    glows.length / 3,
  )
}
const of = createHash('sha256').update(raw).digest('hex').slice(0, 16),
  text = Buffer.from(JSON.stringify({ of, meshes })),
  pad = Buffer.alloc((4 - (text.length % 4)) % 4, 32),
  size = Buffer.alloc(4)
size.writeUInt32LE(text.length + pad.length)
writeFileSync(
  out + '/rooms-thin.bin',
  Buffer.concat([size, text, pad, ...lists.map(l => Buffer.from(l.buffer, l.byteOffset, l.byteLength))]),
)
console.log(
  'rooms-thin.bin',
  ((at * 4) / 1e6).toFixed(1),
  'MB,',
  meshes.reduce((n, m) => n + m.levels[0][1], 0),
  'and',
  meshes.reduce((n, m) => n + m.levels[1][1], 0),
  'triangles',
)
