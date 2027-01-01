export const smooth = (u: number): number => {
  u = u < 0 ? 0 : u > 1 ? 1 : u
  return u * u * (3 - 2 * u)
}

export const span = (r: readonly [number, number], k: number): number => r[0] + (r[1] - r[0]) * k
