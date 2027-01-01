import { basis, long } from '../turns.ts'

export function frame(
  x: Float32Array,
  l: number,
  r: number,
  from: number,
  to: number,
  out: Float32Array,
  axes?: Float32Array,
): void {
  l *= 3
  r *= 3
  to *= 3
  let ax = x[l] - x[r],
    ay = x[l + 1] - x[r + 1],
    az = x[l + 2] - x[r + 2],
    n = 1 / (long(ax, ay, az) || 1)
  ax *= n
  ay *= n
  az *= n
  const m = from * 3
  let ux = x[to] - (from < 0 ? (x[l] + x[r]) / 2 : x[m]),
    uy = x[to + 1] - (from < 0 ? (x[l + 1] + x[r + 1]) / 2 : x[m + 1]),
    uz = x[to + 2] - (from < 0 ? (x[l + 2] + x[r + 2]) / 2 : x[m + 2])
  const s = ux * ax + uy * ay + uz * az
  ux -= ax * s
  uy -= ay * s
  uz -= az * s
  n = 1 / (long(ux, uy, uz) || 1)
  ux *= n
  uy *= n
  uz *= n
  const fx = ay * uz - az * uy,
    fy = az * ux - ax * uz,
    fz = ax * uy - ay * ux
  if (axes) {
    axes[0] = ax
    axes[1] = ay
    axes[2] = az
    axes[3] = ux
    axes[4] = uy
    axes[5] = uz
    axes[6] = fx
    axes[7] = fy
    axes[8] = fz
  }
  basis(ax, ay, az, ux, uy, uz, fx, fy, fz, out, 0)
}
