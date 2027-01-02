import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer/meshopt_encoder.module.js'
import { toSteps, type PackedHead, type Stream } from '../../src/world/packed.ts'
import { arg } from '../arg.ts'
import { openRooms, spans, thinned, triangles, type Room } from './thinned.ts'

const out = arg('out', 'public/world/phone'),
  far = Number(arg('far', '0.007')),
  small = Number(arg('small', '64')),
  PLAIN = ['n', 'a', 'b', 'c', 'd', 't'] as const,
  STEPS = ['uv', 'lm'] as const,
  GONE = 0xffffffff

await MeshoptEncoder.ready
const { raw, file, info, base } = openRooms(),
  streams: Stream[] = [],
  chunks: Uint8Array[] = []
let size = 0,
  sent = 0
function add(data: Uint8Array, count: number, stride: number, more: Partial<Stream> & Pick<Stream, 'how'>): number {
  const to = size
  streams.push({ to, count, stride, from: sent, long: data.length, ...more })
  chunks.push(data)
  sent += data.length
  size += count * stride + (-(count * stride) & 3)
  return to
}

let before = 0,
  after = 0
const meshes = info.meshes.map(m => {
  const list = /door|glass/.test(m.name) ? triangles(m, file, base) : thinned(m, file, base, { far, small }),
    turned = new Uint32Array(m.vertices).fill(GONE)
  for (const i of list) turned[i] = 0
  let vertices = 0
  for (let i = 0; i < turned.length; i++) if (turned[i] !== GONE) turned[i] = vertices++
  const kept = (key: (typeof PLAIN | typeof STEPS)[number] | 'p', stride: number): Uint8Array<ArrayBuffer> => {
    const from = new Uint8Array(file, base + m[key], m.vertices * stride),
      some = new Uint8Array(vertices * stride)
    for (const [i, to] of turned.entries())
      if (to !== GONE) some.set(from.subarray(i * stride, (i + 1) * stride), to * stride)
    return some
  }
  const now: Room = { ...m, vertices, triangles: list.length / 3, short: vertices < 65536 },
    places = new Float32Array(kept('p', 12).buffer),
    { low, wide } = spans(places),
    fine = Uint16Array.from(places, (v, i) => Math.round(((v - low[i % 3]) / (wide[i % 3] || 1)) * 65535))
  before += m.triangles
  after += now.triangles
  now.p = add(toSteps(fine, 3), vertices, 12, { how: 'places', low, wide })
  for (const key of PLAIN) now[key] = add(kept(key, 4), vertices, 4, { how: 'plain' })
  for (const key of STEPS)
    now[key] = add(toSteps(new Uint16Array(kept(key, 4).buffer), 2), vertices, 4, { how: 'steps' })
  const corners = list.map(i => turned[i]),
    bytes = now.short ? 2 : 4,
    narrow = now.short ? Uint16Array.from(corners) : corners,
    coded = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(narrow.buffer), corners.length, bytes)
  now.index = add(coded, corners.length, bytes, { how: 'triangles' })
  return now
})
const { width, height, depth, moon } = info.probes,
  light = width * height * depth * 4 * Uint16Array.BYTES_PER_ELEMENT,
  at = add(new Uint8Array(file, base + moon, light * 2), light * 2, 1, { how: 'plain' })

function text(value: object): Buffer {
  const bare = Buffer.from(JSON.stringify(value)),
    whole = Buffer.concat([Buffer.alloc(4), bare, Buffer.alloc(-bare.length & 3, 32)])
  whole.writeUInt32LE(whole.length - 4)
  return whole
}
const start = text({
    ...info,
    meshes,
    probes: { ...info.probes, moon: at, lamps: at + light },
    of: createHash('sha256').update(raw).digest('hex').slice(0, 16),
  }),
  head: PackedHead = {
    size: start.length + size,
    streams: [
      { to: 0, count: start.length, stride: 1, how: 'plain', from: sent, long: start.length },
      ...streams.map(s => ({ ...s, to: s.to + start.length })),
    ],
  },
  made = Buffer.concat([text(head), ...chunks, start])
writeFileSync(`${out}/cannery.bin`, made)
const mb = (n: number) => (n / 1e6).toFixed(2),
  zipped = (data: Uint8Array) => mb(gzipSync(data, { level: 9 }).length)
console.log(`${before} -> ${after} triangles, ${mb(raw.length)} -> ${mb(head.size)} MB`)
console.log(`sent ${zipped(raw)} -> ${zipped(made)} MB`)
