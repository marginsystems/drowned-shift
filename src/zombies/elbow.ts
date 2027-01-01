import { B } from './bones.ts'
import { mul, rotate } from './turns.ts'

export const AXIS = [
  [-0.74, -0.67, -0.08],
  [-0.46, -0.855, -0.245],
] as const

export const ELBOW = { free: [0.4, 0.6], bent: [0.12, 0.4], most: 0.4 }

export const LEG_AXIS = [
  [0.995, 0.093, 0],
  [0.995, 0.087, 0],
] as const

const LEG = { free: [0.35, 0.4], bent: [0.12, 0.4], most: 0.3, toes: 0.5 }

class Joint {
  near: number[]
  calm: number
  readonly left: number
  readonly right: number
  readonly axis: readonly (readonly number[])[]
  readonly free: number[]
  readonly bent: number[]
  readonly most: number
  readonly toes: number

  constructor(
    left: number,
    right: number,
    axis: readonly (readonly number[])[],
    free: number[],
    bent: number[],
    most: number,
    toes = 0,
  ) {
    this.left = left
    this.right = right
    this.axis = axis
    this.free = free
    this.bent = bent
    this.most = most
    this.toes = toes
    this.near = free.map(Math.cos)
    this.calm = Math.cos(most)
  }
}

const ELBOWS = new Joint(B.armL, B.armR, AXIS, ELBOW.free, ELBOW.bent, ELBOW.most),
  KNEES = new Joint(B.thighL, B.thighR, LEG_AXIS, LEG.free, LEG.bent, LEG.most, LEG.toes)

const D = new Float32Array(6),
  N = new Float32Array(3),
  A = new Float32Array(3),
  Q = new Float32Array(4)

let much = 0

class Hinges {
  to = new Float32Array(12)
  axis = new Float32Array(12)
  known = false
  private joint: Joint

  constructor(joint: Joint) {
    this.joint = joint
  }

  step(wq: Float32Array, wp: Float32Array, fresh: boolean) {
    const j = this.joint
    if (fresh) this.known = false
    this.limb(0, wq, wp, j.left)
    this.limb(1, wq, wp, j.right)
    this.known = true
  }

  mark(wq: Float32Array, wp: Float32Array) {
    const j = this.joint
    for (let right = 0; right < 2; right++) {
      const first = right ? j.right : j.left
      look(j, wp, first * 3)
      for (let k = 0; k < 2; k++) {
        square(j, k, right, wq, (first + k) * 4)
        for (let n = 0; n < 3; n++) {
          this.to[right * 6 + k * 3 + n] = D[k * 3 + n]
          this.axis[right * 6 + k * 3 + n] = A[n]
        }
      }
    }
    this.known = true
  }

  limb(right: number, wq: Float32Array, p: Float32Array, i: number) {
    const j = this.joint,
      first = (right ? j.right : j.left) * 4
    look(j, p, i * 3)
    const nx = N[0],
      ny = N[1],
      nz = N[2]
    for (let k = 0; k < 2; k++) {
      const d = k * 3,
        x = D[d],
        y = D[d + 1],
        z = D[d + 2],
        v = right * 6 + d,
        o = this.axis,
        t = this.to,
        b = first + k * 4
      square(j, k, right, wq, b)
      let by = 0
      if (much > 0) {
        const c = A[0] * nx + A[1] * ny + A[2] * nz
        if (c < j.near[k]) {
          const off = Math.atan2(
              (A[1] * nz - A[2] * ny) * x + (A[2] * nx - A[0] * nz) * y + (A[0] * ny - A[1] * nx) * z,
              c,
            ),
            free = j.free[k]
          by = (off > 0 ? off - free : off + free) * much
        }
      }
      if (j.toes && much < 1) {
        const n = i * 3,
          tx = p[n + 9] - p[n + 6],
          ty = p[n + 10] - p[n + 7],
          tz = p[n + 11] - p[n + 8],
          fx = y * A[2] - z * A[1],
          fy = z * A[0] - x * A[2],
          fz = x * A[1] - y * A[0],
          u = tx * fx + ty * fy + tz * fz,
          w = tx * A[0] + ty * A[1] + tz * A[2]
        if (u * u + w * w > 0.002) {
          const off = -Math.atan2(w, u)
          if (Math.abs(off) > j.toes) by += (off > 0 ? off - j.toes : off + j.toes) * (1 - much)
        }
      }
      if (this.known) {
        const f = (o[v] * x + o[v + 1] * y + o[v + 2] * z) / Math.max(1e-4, 1 + t[v] * x + t[v + 1] * y + t[v + 2] * z),
          ox = o[v] - (t[v] + x) * f,
          oy = o[v + 1] - (t[v + 1] + y) * f,
          oz = o[v + 2] - (t[v + 2] + z) * f,
          c = ox * A[0] + oy * A[1] + oz * A[2]
        if (by || c < j.calm) {
          let rolls =
            Math.atan2((oy * A[2] - oz * A[1]) * x + (oz * A[0] - ox * A[2]) * y + (ox * A[1] - oy * A[0]) * z, c) + by
          if (rolls > Math.PI) rolls -= 2 * Math.PI
          else if (rolls < -Math.PI) rolls += 2 * Math.PI
          by -= rolls - Math.max(-j.most, Math.min(j.most, rolls))
        }
      }
      if (by) {
        const s = Math.sin(by / 2),
          c = Math.cos(by / 2),
          u = c * c - s * s,
          w = 2 * s * c,
          ax = A[0],
          ay = A[1],
          az = A[2]
        Q[0] = x * s
        Q[1] = y * s
        Q[2] = z * s
        Q[3] = c
        mul(Q, 0, wq, b, wq, b)
        A[0] = ax * u + (y * az - z * ay) * w
        A[1] = ay * u + (z * ax - x * az) * w
        A[2] = az * u + (x * ay - y * ax) * w
      }
      t[v] = x
      t[v + 1] = y
      t[v + 2] = z
      o[v] = A[0]
      o[v + 1] = A[1]
      o[v + 2] = A[2]
    }
  }
}

export class Elbows extends Hinges {
  constructor() {
    super(ELBOWS)
  }
}

export class Knees extends Hinges {
  constructor() {
    super(KNEES)
  }
}

function look(j: Joint, p: Float32Array, i: number) {
  for (let v = 0; v < 6; v += 3) {
    const x = p[i + v + 3] - p[i + v],
      y = p[i + v + 4] - p[i + v + 1],
      z = p[i + v + 5] - p[i + v + 2],
      n = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    D[v] = x * n
    D[v + 1] = y * n
    D[v + 2] = z * n
  }
  const x = D[1] * D[5] - D[2] * D[4],
    y = D[2] * D[3] - D[0] * D[5],
    z = D[0] * D[4] - D[1] * D[3],
    l = Math.sqrt(x * x + y * y + z * z),
    n = 1 / (l || 1),
    m = (l - j.bent[0]) / (j.bent[1] - j.bent[0]),
    c = m < 0 ? 0 : m > 1 ? 1 : m
  N[0] = x * n
  N[1] = y * n
  N[2] = z * n
  much = c * c * (3 - 2 * c)
}

function square(j: Joint, k: number, right: number, wq: Float32Array, b: number) {
  const h = j.axis[k],
    side = right ? -1 : 1,
    d = k * 3
  rotate(wq, b, h[0], h[1] * side, h[2] * side, A, 0)
  const x = D[d],
    y = D[d + 1],
    z = D[d + 2],
    s = A[0] * x + A[1] * y + A[2] * z,
    ax = A[0] - x * s,
    ay = A[1] - y * s,
    az = A[2] - z * s,
    n = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1)
  A[0] = ax * n
  A[1] = ay * n
  A[2] = az * n
}
