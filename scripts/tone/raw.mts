// The five pictures through the tone of a tone.ts: node raw.mts <tone.ts> <name> [view...] writes 8 bit rgb files
import { readFileSync, writeFileSync } from 'node:fs'
const [,, file, name, ...views] = process.argv, { tone, CUBE } = await import(file!), n = 48, from = -14, to = 6, cube = new Float32Array(n ** 3 * 3), L = Array.from({ length: n }, (_, i) => 2 ** (from + (to - from) * i / (n - 1))); let k = 0
for (const b of L) for (const g of L) for (const r of L) for (const v of tone([r, g, b])) cube[k++] = v
for (const v of views) { const b = readFileSync(`${import.meta.dirname}/${v}.f32`), f = new Float32Array(b.buffer, b.byteOffset, b.length / 4), W = 1440, H = 900, out = new Uint8Array(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, i = [0, 0, 0], q = [0, 0, 0]; for (let c = 0; c < 3; c++) { const p = Math.min(1, Math.max(0, (Math.log2(Math.max(f[s + c]!, 1e-9)) - from) / (to - from))) * (n - 1); i[c] = Math.min(n - 2, Math.floor(p)); q[c] = p - i[c]! }
    for (let c = 0; c < 3; c++) { let o = 0; for (let m = 0; m < 8; m++) { const X = m & 1, Y = m >> 1 & 1, Z = m >> 2; o += (X ? q[0]! : 1 - q[0]!) * (Y ? q[1]! : 1 - q[1]!) * (Z ? q[2]! : 1 - q[2]!) * cube[(((i[2]! + Z) * n + i[1]! + Y) * n + i[0]! + X) * 3 + c]! } out[(y * W + x) * 3 + c] = Math.round(o * 255) } }
  writeFileSync(`${import.meta.dirname}/${v}-${name}.rgb`, out) }
