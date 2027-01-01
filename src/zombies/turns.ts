export function nlerp(
  a: Float32Array,
  i: number,
  b: Float32Array,
  j: number,
  t: number,
  o: Float32Array,
  k: number,
): void {
  const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -t : t,
    r = 1 - t
  const x = a[i] * r + b[j] * s,
    y = a[i + 1] * r + b[j + 1] * s,
    z = a[i + 2] * r + b[j + 2] * s,
    w = a[i + 3] * r + b[j + 3] * s
  unit(x, y, z, w, o, k)
}

function unit(x: number, y: number, z: number, w: number, o: Float32Array, k: number) {
  const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
  o[k] = x * n
  o[k + 1] = y * n
  o[k + 2] = z * n
  o[k + 3] = w * n
}

export function mul(a: Float32Array, i: number, b: Float32Array, j: number, o: Float32Array, k: number): void {
  const ax = a[i],
    ay = a[i + 1],
    az = a[i + 2],
    aw = a[i + 3],
    bx = b[j],
    by = b[j + 1],
    bz = b[j + 2],
    bw = b[j + 3]
  o[k] = aw * bx + ax * bw + ay * bz - az * by
  o[k + 1] = aw * by - ax * bz + ay * bw + az * bx
  o[k + 2] = aw * bz + ax * by - ay * bx + az * bw
  o[k + 3] = aw * bw - ax * bx - ay * by - az * bz
}

export function conj(a: Float32Array, i: number, o: Float32Array, k: number): void {
  o[k] = -a[i]
  o[k + 1] = -a[i + 1]
  o[k + 2] = -a[i + 2]
  o[k + 3] = a[i + 3]
}

export function turn(x: number, y: number, z: number, o: Float32Array, k: number): void {
  const a = Math.sqrt(x * x + y * y + z * z),
    s = a > 1e-6 ? Math.sin(a / 2) / a : 0.5
  o[k] = x * s
  o[k + 1] = y * s
  o[k + 2] = z * s
  o[k + 3] = Math.cos(a / 2)
}

export function rotate(q: Float32Array, i: number, x: number, y: number, z: number, o: Float32Array, k: number): void {
  const qx = q[i],
    qy = q[i + 1],
    qz = q[i + 2],
    qw = q[i + 3],
    tx = 2 * (qy * z - qz * y),
    ty = 2 * (qz * x - qx * z),
    tz = 2 * (qx * y - qy * x)
  o[k] = x + qw * tx + qy * tz - qz * ty
  o[k + 1] = y + qw * ty + qz * tx - qx * tz
  o[k + 2] = z + qw * tz + qx * ty - qy * tx
}

export const long = (x: number, y: number, z = 0): number => Math.sqrt(x * x + y * y + z * z)

export function arc(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  o: Float32Array,
  k: number,
): void {
  const w = 1 + ax * bx + ay * by + az * bz
  if (w < 1e-5) {
    const flat = Math.abs(ax) < 0.9,
      m = 1 / (flat ? long(ay, az) : long(ax, az))
    o[k] = flat ? 0 : -az * m
    o[k + 1] = flat ? az * m : 0
    o[k + 2] = flat ? -ay * m : ax * m
    o[k + 3] = 0
    return
  }
  unit(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx, w, o, k)
}

export function frame(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  o: Float32Array,
  k: number,
): void {
  const d = ax * bx + ay * by + az * bz
  bx -= ax * d
  by -= ay * d
  bz -= az * d
  const l = long(bx, by, bz) || 1
  bx /= l
  by /= l
  bz /= l
  basis(ax, ay, az, bx, by, bz, ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx, o, k)
}

export function basis(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  o: Float32Array,
  k: number,
): void {
  const t = ax + by + cz
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    o[k + 3] = s / 4
    o[k] = (bz - cy) / s
    o[k + 1] = (cx - az) / s
    o[k + 2] = (ay - bx) / s
  } else if (ax > by && ax > cz) {
    const s = Math.sqrt(1 + ax - by - cz) * 2
    o[k + 3] = (bz - cy) / s
    o[k] = s / 4
    o[k + 1] = (bx + ay) / s
    o[k + 2] = (cx + az) / s
  } else if (by > cz) {
    const s = Math.sqrt(1 + by - ax - cz) * 2
    o[k + 3] = (cx - az) / s
    o[k] = (bx + ay) / s
    o[k + 1] = s / 4
    o[k + 2] = (cy + bz) / s
  } else {
    const s = Math.sqrt(1 + cz - ax - by) * 2
    o[k + 3] = (ay - bx) / s
    o[k] = (cx + az) / s
    o[k + 1] = (cy + bz) / s
    o[k + 2] = s / 4
  }
}

export const wrap = (a: number): number =>
  a > Math.PI
    ? a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))
    : a < -Math.PI
      ? a + 2 * Math.PI * Math.ceil((-a - Math.PI) / (2 * Math.PI))
      : a

export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz)
