import { tone } from '/home/user/ds-contract/src/fx/tone.ts'
import { readFileSync } from 'node:fs'
for (const [from, to, side] of [[-13, 5, 32], [-12, 4, 32], [-14, 4, 36]] as const) {
  const n = side, t = new Float32Array(n ** 3 * 3), L = Array.from({ length: n }, (_, i) => 2 ** (from + (to - from) * i / (n - 1))); let k = 0; const a = performance.now()
  for (const b of L) for (const g of L) for (const r of L) for (const v of tone([r, g, b])) t[k++] = v
  const ms = performance.now() - a, get = (c: number[]) => { const p = c.map(v => Math.min(1, Math.max(0, (Math.log2(Math.max(v, 1e-9)) - from) / (to - from))) * (n - 1)), i = p.map(v => Math.min(n - 2, Math.floor(v))), f = p.map((v, j) => v - i[j]!), o = [0, 0, 0]
    for (let z = 0; z < 2; z++) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const w = (x ? f[0]! : 1 - f[0]!) * (y ? f[1]! : 1 - f[1]!) * (z ? f[2]! : 1 - f[2]!), q = ((i[2]! + z) * n * n + (i[1]! + y) * n + i[0]! + x) * 3; for (let j = 0; j < 3; j++) o[j]! += w * t[q + j]! } return o }
  const e: number[] = []
  for (const name of ['hall', 'aisle', 'outside', 'gun', 'drowned', 'sea']) { const b = readFileSync(`/tmp/claude-0/s/722491611239/scratchpad/tone/${name}.f32`), f = new Float32Array(b.buffer, b.byteOffset, b.length / 4); for (let i = 0; i < f.length; i += 4 * 97) { const c = [f[i]!, f[i + 1]!, f[i + 2]!] as [number, number, number], x = tone(c), y = get(c); e.push(Math.max(...x.map((v, j) => Math.abs(v - y[j]!))) * 255) } }
  e.sort((a, b) => a - b); console.log(from, to, side, 'ms', ms.toFixed(0), 'error in 1/255: mean', (e.reduce((a, b) => a + b) / e.length).toFixed(2), 'p99', e[Math.floor(e.length * .99)]!.toFixed(2), 'max', e.at(-1)!.toFixed(2))
}
