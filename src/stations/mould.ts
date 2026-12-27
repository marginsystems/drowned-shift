// Round and soft shapes out of a distance function, made while the map is built: boots, gloves, what hangs from a hook.
// tools/stations/sculpt.py does the same for the hands. Here it costs a few milliseconds and no file.
import { clamp, mix, type Geo, type V3 } from './build.ts'

/** Metres to the surface, less than nothing inside. */
export type Field = (x: number, y: number, z: number) => number
/** Math.hypot takes several times as long, and this is asked for a million times. */
export const span = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)
/** The smaller of two distances, with a fillet k wide where they meet. */
export const melt = (a: number, b: number, k: number) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h) }
/** A round bar from a to b, that is as thick as ra at one end and rb at the other. */
export function bar(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb = ra): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))
  return span(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - mix(ra, rb, t)
}
/** Its skin, with a point about every cell metres. Hollows and folds come out darker. */
export function mould(f: Field, lo: V3, hi: V3, cell: number): Geo {
  const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), d = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), up = nx * ny, B = 4
  // First coarse, and then fine only where the skin can be.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const mid = f(lo[0] + (i + B / 2) * cell, lo[1] + (j + B / 2) * cell, lo[2] + (k + B / 2) * cell), far = Math.abs(mid) > cell * B
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) d[at(a, b, c)] = far ? mid : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell)
  }
  const g: Geo = { p: [], n: [], uv: [], i: [], c: [] }, id = new Int32Array(d.length).fill(-1), e = cell * 0.12, n = [0, 0, 0]
  /** The way out at a point, into n, and how far the skin is. */
  const slope = (x: number, y: number, z: number) => { const o = f(x, y, z); n[0] = f(x + e, y, z) - o; n[1] = f(x, y + e, z) - o; n[2] = f(x, y, z + e) - o; const l = span(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; return o }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    // Most cells are all inside or all outside.
    const o = at(i, j, k), side = d[o] < 0; if (side === d[o + 1] < 0 && side === d[o + nx] < 0 && side === d[o + nx + 1] < 0 && side === d[o + up] < 0 && side === d[o + up + 1] < 0 && side === d[o + up + nx] < 0 && side === d[o + up + nx + 1] < 0) continue
    let cuts = 0, px = 0, py = 0, pz = 0
    const edge = (a: number, b: number, c: number, x: number, y: number, z: number) => { const u = d[at(i + a, j + b, k + c)], v = d[at(i + x, j + y, k + z)]; if (u < 0 === v < 0) return; const t = u / (u - v); cuts++; px += a + (x - a) * t; py += b + (y - b) * t; pz += c + (z - c) * t }
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1) }
    let x = lo[0] + (i + px / cuts) * cell, y = lo[1] + (j + py / cuts) * cell, z = lo[2] + (k + pz / cuts) * cell
    for (let s = 0; s < 2; s++) { const far = clamp(slope(x, y, z), -cell / 2, cell / 2); x -= n[0] * far; y -= n[1] * far; z -= n[2] * far }
    let open = 1; for (const [h, w] of [[0.008, 0.3], [0.025, 0.4], [0.07, 0.3]]) open -= w * (1 - clamp(f(x + n[0] * h, y + n[1] * h, z + n[2] * h) / h))
    id[at(i, j, k)] = g.p.length / 3; g.p.push(x, y, z); g.n.push(n[0], n[1], n[2]); g.uv.push(x, y); const c = 0.25 + 0.75 * open; g.c!.push(c, c, c)
  }
  const quad = (a: number, b: number, c: number, e: number, turn: boolean) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (turn) g.i.push(a, c, b, a, e, c); else g.i.push(a, b, c, a, c, e) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = d[at(i, j, k)] < 0
    if (s !== d[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s)
    if (s !== d[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s)
    if (s !== d[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s)
  }
  return g
}
