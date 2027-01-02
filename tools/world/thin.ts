import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { openRooms, thinned } from './thinned.ts'

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'public/world'
export const LEVELS = [
  { far: 0.01, loose: false },
  { far: 0.04, loose: true },
]
const { raw, file, info, base } = openRooms()
const lists: Uint32Array[] = [],
  meshes: { name: string; props: boolean; levels: number[][] }[] = []
let at = 0
for (const m of info.meshes) {
  if (/door|glass/.test(m.name)) continue
  const lines = LEVELS.map(level => thinned(m, file, base, level)),
    levels = lines.map(less => {
      lists.push(less)
      const l = [at, less.length / 3]
      at += less.length
      return l
    })
  meshes.push({ name: m.name, props: m.props, levels })
  console.log(m.name + (m.props ? ' scans' : ''), m.triangles, '->', levels.map(l => l[1]).join(', '))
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
