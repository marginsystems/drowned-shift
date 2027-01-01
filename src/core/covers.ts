export type Part = [number, number, number, number]
export type Box = readonly [number, number, number, number, number, number]

const NEAR = 0.02
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7],
  at = new Float64Array(24)
let x0 = 0,
  y0 = 0,
  x1 = 0,
  y1 = 0

function see(x: number, y: number): void {
  if (x < x0) x0 = x
  if (x > x1) x1 = x
  if (y < y0) y0 = y
  if (y > y1) y1 = y
}

export function covers(m: ArrayLike<number>, b: Box, within: Part, part: Part): boolean {
  x0 = y0 = Infinity
  x1 = y1 = -Infinity
  for (let i = 0; i < 8; i++) {
    const x = b[i & 1 ? 3 : 0],
      y = b[i & 2 ? 4 : 1],
      z = b[i & 4 ? 5 : 2],
      w = m[3] * x + m[7] * y + m[11] * z + m[15]
    at[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]
    at[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
    at[i * 3 + 2] = w
    if (w >= NEAR) see(at[i * 3] / w, at[i * 3 + 1] / w)
  }
  for (let e = 0; e < 24; e += 2) {
    const i = EDGES[e] * 3,
      j = EDGES[e + 1] * 3,
      a = at[i + 2],
      c = at[j + 2]
    if (a < NEAR !== c < NEAR) {
      const k = (NEAR - a) / (c - a)
      see((at[i] + (at[j] - at[i]) * k) / NEAR, (at[i + 1] + (at[j + 1] - at[i + 1]) * k) / NEAR)
    }
  }
  part[0] = Math.max(within[0], x0)
  part[1] = Math.max(within[1], y0)
  part[2] = Math.min(within[2], x1)
  part[3] = Math.min(within[3], y1)
  return part[0] < part[2] && part[1] < part[3]
}
