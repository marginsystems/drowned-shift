import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { openGlb } from './gltf.ts'
import { frame } from './weapons/glb.ts'

const QUALITY = 86
const LONGEST: Record<string, number> = { 'zombies/bodies.glb': 512 }
const HELD = 1024
const SKIP = ['boards.glb']

function picture(data: Buffer): { wide: number; high: number } {
  const size = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', '-'],
    { input: data },
  )
  const [wide, high] = size.toString().trim().split(',').map(Number)
  return { wide, high }
}

function smaller(data: Buffer, longest: number): Buffer {
  const { wide, high } = picture(data),
    most = Math.max(wide, high)
  if (most <= longest) return data
  const to = [wide, high].map(n => Math.round((n * longest) / most)).join(':')
  return execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', '-', '-vf', `scale=${to}:flags=area`, '-c:v', 'libwebp'].concat([
      '-quality',
      String(QUALITY),
      '-compression_level',
      '6',
      '-f',
      'image2pipe',
      '-',
    ]),
    { input: data, maxBuffer: 1 << 26 },
  )
}

const guns = readdirSync('public/weapons').filter(name => name.endsWith('.glb') && !SKIP.includes(name))
for (const path of [...Object.keys(LONGEST), ...guns.map(name => `weapons/${name}`)]) {
  const file = readFileSync(join('public', path)),
    { g, bytes } = openGlb(file),
    pictures = new Set(g.images?.map(image => image.bufferView)),
    chunks: Buffer[] = []
  let size = 0
  const put = (data: Buffer): number => {
    const at = size,
      pad = -data.length & 3
    chunks.push(data, Buffer.alloc(pad))
    size += data.length + pad
    return at
  }
  let shrunk = false
  g.bufferViews = g.bufferViews.map((view, i) => {
    const packed = view.extensions?.EXT_meshopt_compression
    if (packed) {
      const from = packed.byteOffset ?? 0,
        whole = file.subarray(openGlb(file).start + from, openGlb(file).start + from + packed.byteLength)
      return { ...view, extensions: { EXT_meshopt_compression: { ...packed, byteOffset: put(whole) } } }
    }
    const was = bytes(i),
      data = pictures.has(i) ? smaller(was, LONGEST[path] ?? HELD) : was
    shrunk ||= data !== was
    return { ...view, byteOffset: put(data), byteLength: data.length }
  })
  if (!shrunk) continue
  const { buffers, ...rest } = g as typeof g & { buffers: { byteLength: number }[] },
    out = join('public', dirname(path), 'phone', path.slice(path.lastIndexOf('/') + 1))
  mkdirSync(dirname(out), { recursive: true })
  const made = frame({ ...rest, buffers: [{ ...buffers[0], byteLength: size }, ...buffers.slice(1)] }, size, chunks)
  writeFileSync(out, made)
  console.log(`${out}: ${(file.length / 1e6).toFixed(2)} -> ${(made.length / 1e6).toFixed(2)} MB`)
}
