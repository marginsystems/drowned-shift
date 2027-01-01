// A hand has weight. Clips change, a hand reaches for the sill, lets go of a plank or is held out to you: each of these says where the hand is to be, and from one
// step to the next that can be somewhere else. The hand follows, but its speed changes only so much in a step. What is left of the way it makes up for softly, and
// as an arm goes: round the shoulder, not through it.
import { B, limb, long, mul } from './motion.ts'

/** most: how much the speed of a hand may change in one step, in metres a second, beside what going round the shoulder changes in it. A man who strikes hits about that. blow: and while it strikes. fast: how fast it goes at most when it does not strike. back: how soon it makes up for what is left, per second. slide: how fast it comes out of a wall. tip: how much flesh there is beyond the last bone of a finger. */
export const HEFT = { most: 3, blow: 5, fast: 6.5, back: 14, slide: 2.5, tip: 0.03 }
const smooth = (u: number) => {
  u = u < 0 ? 0 : u > 1 ? 1 : u
  return u * u * (3 - 2 * u)
}
const U = new Float64Array(3),
  X = new Float64Array(3),
  Q = new Float32Array(4)
/** Turns (x, y, z) about the axis (a, b, c), as far as that is long, into U. */
function spin(a: number, b: number, c: number, x: number, y: number, z: number) {
  const by = long(a, b, c)
  if (by < 1e-6) {
    U[0] = x
    U[1] = y
    U[2] = z
    return
  }
  a /= by
  b /= by
  c /= by
  const s = Math.sin(by),
    k = Math.cos(by),
    d = (a * x + b * y + c * z) * (1 - k)
  U[0] = x * k + (b * z - c * y) * s + a * d
  U[1] = y * k + (c * x - a * z) * s + b * d
  U[2] = z * k + (a * y - b * x) * s + c * d
}
export class Heft {
  /** Of the left hand and the right one, from the shoulder on, in the axes of the body: by how much the arm is turned from where it is to be, and longer; how fast that changes; where the hand was, and how fast it went, both in metres a second. */
  off = new Float32Array(8)
  rate = new Float32Array(8)
  was = new Float32Array(6)
  go = new Float32Array(6)
  known = false
  /** Where it was to be, a step ago. free: 1 for an arm that is where it is to be. reach: how long each arm is. */
  private aim = new Float32Array(6)
  private free = new Uint8Array(2)
  private reach = new Float32Array(2)
  /** And the elbow, which swings about the line from the shoulder to the hand: by how much it is turned, how fast that changes, where it points, and how fast it turned, in radians a second. */
  bend = new Float32Array(2)
  eases = new Float32Array(2)
  side = new Float32Array(6)
  whirl = new Float32Array(2)
  /** The wall under a window, while it is in front of one: where that is (x, z), the way in (x, z), how far in that way a wrist gets, and up to where. */
  wall = new Float64Array(6)
  walled = false
  /** How deep each wrist is behind the face of that wall: one that comes down there from over the sill slides out, it is not thrown out. */
  private sunk = new Float32Array(2)
  /** After everything else that moves an arm. s, c: how the body is turned. Tells which hands are elsewhere now, 1 the left and 2 the right one: their fingers have to go with them. */
  step(wq: Float32Array, wp: Float32Array, s: number, c: number, dt: number, blow: boolean, fresh: boolean) {
    if (dt <= 0) return 0
    const most = blow ? HEFT.blow : HEFT.most,
      can = most * dt,
      way = blow ? 1 : HEFT.fast * dt,
      { was, go, aim, free } = this
    if (fresh) this.known = false
    let moved = 0
    for (let i = 0; i < 2; i++) {
      const arm = i ? B.armR : B.armL,
        A = arm * 3,
        H = A + 6,
        k = i * 3
      let wx = wp[H] - wp[A],
        wz = wp[H + 2] - wp[A + 2]
      const tx = wx * c - wz * s,
        ty = wp[H + 1] - wp[A + 1],
        tz = wx * s + wz * c,
        l = Math.max(1e-3, long(tx, ty, tz))
      X[0] = tx
      X[1] = ty
      X[2] = tz
      if (this.known) {
        // Nearly always a hand is where it is to be, and that is where it goes: then there is nothing to hold back. The arc it is on is no further from the straight line than v * v / n.
        const n = Math.max(1e-3, long(was[k], was[k + 1], was[k + 2])),
          gx = go[k] * dt,
          gy = go[k + 1] * dt,
          gz = go[k + 2] * dt,
          easy =
            free[i] === 1 &&
            long(tx - was[k] - gx, ty - was[k + 1] - gy, tz - was[k + 2] - gz) + (gx * gx + gy * gy + gz * gz) / n <
              can &&
            long(tx - was[k], ty - was[k + 1], tz - was[k + 2]) <= way &&
            (l <= n || l < this.reach[i] * 0.8)
        let less = !easy && this.follow(i, l, n, can, way, dt)
        if (this.walled) less = this.stop(wp, i, s, c, dt) || less
        else this.sunk[i] = 0
        if (less) this.lag(i, tx, ty, tz, l, dt)
        if (long(X[0] - tx, X[1] - ty, X[2] - tz) > 5e-4) {
          limb(wq, wp, arm, wp[A] + X[0] * c + X[2] * s, wp[A + 1] + X[1], wp[A + 2] - X[0] * s + X[2] * c, 1, 0, 0, 0)
          moved |= 1 << i
          wx = wp[H] - wp[A]
          wz = wp[H + 2] - wp[A + 2]
          X[0] = wx * c - wz * s
          X[1] = wp[H + 1] - wp[A + 1]
          X[2] = wx * s + wz * c
        }
      } else {
        free[i] = 1
        this.off.fill(0, i * 4, i * 4 + 4)
        this.rate.fill(0, i * 4, i * 4 + 4)
        was[k] = tx
        was[k + 1] = ty
        was[k + 2] = tz
        this.reach[i] =
          0.999 *
          (long(wp[A + 3] - wp[A], wp[A + 4] - wp[A + 1], wp[A + 5] - wp[A + 2]) +
            long(wp[H] - wp[A + 3], wp[H + 1] - wp[A + 4], wp[H + 2] - wp[A + 5]))
      }
      const x = X[0],
        y = X[1],
        z = X[2]
      this.elbow(wq, wp, arm, i, s, c, dt, most, x, y, z)
      aim[k] = tx
      aim[k + 1] = ty
      aim[k + 2] = tz
      go[k] = (x - was[k]) / dt
      go[k + 1] = (y - was[k + 1]) / dt
      go[k + 2] = (z - was[k + 2]) / dt
      was[k] = x
      was[k + 1] = y
      was[k + 2] = z
    }
    this.known = true
    return moved
  }
  /** What is left of the way grows less, and the hand gets as far as it can in one step. l, n: how far from the shoulder it is to be, and was. Tells if it could not follow. */
  private follow(i: number, l: number, n: number, can: number, way: number, dt: number) {
    const { off, rate, was, go } = this,
      k = i * 3,
      o = i * 4
    let x = X[0],
      y = X[1],
      z = X[2],
      less = false
    if (!this.free[i]) {
      const e = Math.exp(-HEFT.back * dt)
      for (let j = o; j < o + 4; j++) {
        const v = (rate[j] + HEFT.back * off[j]) * dt
        rate[j] = (rate[j] - HEFT.back * v) * e
        off[j] = (off[j] + v) * e
      }
      if (
        long(off[o], off[o + 1], off[o + 2]) * l + Math.abs(off[o + 3]) < 2e-4 &&
        long(rate[o], rate[o + 1], rate[o + 2]) * l + Math.abs(rate[o + 3]) < 5e-3
      ) {
        off.fill(0, o, o + 4)
        rate.fill(0, o, o + 4)
        this.free[i] = 1
      } else {
        spin(off[o], off[o + 1], off[o + 2], x, y, z)
        const m = Math.max(0.05, l + off[o + 3]) / l
        x = U[0] * m
        y = U[1] * m
        z = U[2] * m
      }
    }
    // Left alone, the hand of a stretched arm goes on round the shoulder, and that of a bent one straight on. Only so far from there does it get in one step.
    const reach = this.reach[i],
      wx = was[k],
      wy = was[k + 1],
      wz = was[k + 2],
      vx = go[k] * dt,
      vy = go[k + 1] * dt,
      vz = go[k + 2] * dt,
      r = 1 / (n * n)
    spin((wy * vz - wz * vy) * r, (wz * vx - wx * vz) * r, (wx * vy - wy * vx) * r, wx, wy, wz)
    const f = smooth((n / reach - 0.5) / 0.4),
      on = Math.max(0, 1 + (wx * vx + wy * vy + wz * vz) * r) * f,
      dx = x - U[0] * on - (wx + vx) * (1 - f),
      dy = y - U[1] * on - (wy + vy) * (1 - f),
      dz = z - U[2] * on - (wz + vz) * (1 - f),
      d = long(dx, dy, dz)
    if (d > can) {
      const m = 1 - can / d
      x -= dx * m
      y -= dy * m
      z -= dz * m
      less = true
    }
    // It brakes before the arm is straight, or that would stop it dead.
    const far = long(x, y, z),
      left = Math.max(0, reach - n),
      out = Math.min(left, Math.sqrt((can * can) / 4 + 2 * can * left) - can / 2)
    if (far - n > out + 1e-4) {
      const m = (n + out) / far
      x *= m
      y *= m
      z *= m
      less = true
    }
    const went = long(x - wx, y - wy, z - wz)
    if (went > way) {
      const m = way / went
      x = wx + (x - wx) * m
      y = wy + (y - wy) * m
      z = wz + (z - wz) * m
      less = true
    }
    X[0] = x
    X[1] = y
    X[2] = z
    return less
  }
  /** A hand does not go into the wall, but along it. And no finger comes out on the other side: the hand goes back as a whole, for a finger does not leave its hand. Tells if it was stopped. */
  private stop(wp: Float32Array, i: number, s: number, c: number, dt: number) {
    const w = this.wall,
      A = (i ? B.armR : B.armL) * 3,
      H = A + 6,
      from = (wp[A] - w[0]) * w[2] + (wp[A + 2] - w[1]) * w[3] - w[4],
      high = wp[A + 1] + X[1],
      wrist = from + (X[0] * c + X[2] * s) * w[2] + (X[2] * c - X[0] * s) * w[3]
    if (from > 0 || high > w[5]) {
      this.sunk[i] = Math.max(0, wrist)
      return false
    }
    if (wrist < -0.3) {
      this.sunk[i] = 0
      return false
    } // a hand is shorter
    const low = w[5] - high + wp[H + 1],
      f0 = (i ? B.indexR : B.indexL) * 3
    let tip = 0
    for (let f = f0; f < f0 + 30; f += 3)
      if (wp[f + 1] < low) tip = Math.max(tip, (wp[f] - wp[H]) * w[2] + (wp[f + 2] - wp[H + 2]) * w[3])
    const deep = wrist + Math.max(0, tip + 2 * w[4] + HEFT.tip),
      may = Math.max(0, this.sunk[i] - HEFT.slide * dt),
      by = deep - may
    this.sunk[i] = Math.max(0, Math.min(deep, may))
    if (by <= 0) return false
    X[0] -= by * (w[2] * c - w[3] * s)
    X[2] -= by * (w[2] * s + w[3] * c)
    return true
  }
  /** Only so far did it get, and that is where it is from now on. It goes on as fast as it goes now, seen from where it is to be: that goes on too, if it did not jump. But never faster than what is left of the way can use up, or it shoots past. */
  private lag(i: number, tx: number, ty: number, tz: number, l: number, dt: number) {
    const { off, rate, was, aim } = this,
      k = i * 3,
      o = i * 4,
      x = X[0],
      y = X[1],
      z = X[2],
      n = Math.max(1e-3, long(x, y, z)),
      ax = ty * z - tz * y,
      ay = tz * x - tx * z,
      az = tx * y - ty * x,
      sin = long(ax, ay, az),
      by = sin > 1e-9 ? Math.atan2(sin, tx * x + ty * y + tz * z) / sin : 0
    this.free[i] = 0
    off[o] = ax * by
    off[o + 1] = ay * by
    off[o + 2] = az * by
    off[o + 3] = n - l
    const a = long(tx - aim[k], ty - aim[k + 1], tz - aim[k + 2]) < HEFT.fast * dt ? 1 : 0,
      vx = (x - was[k] - (tx - aim[k]) * a) / dt,
      vy = (y - was[k + 1] - (ty - aim[k + 1]) * a) / dt,
      vz = (z - was[k + 2] - (tz - aim[k + 2]) * a) / dt,
      r = 1 / (n * n)
    rate[o] = (y * vz - z * vy) * r
    rate[o + 1] = (z * vx - x * vz) * r
    rate[o + 2] = (x * vy - y * vx) * r
    rate[o + 3] = (x * vx + y * vy + z * vz) / n
    const g =
        (HEFT.back * long(off[o], off[o + 1], off[o + 2])) / Math.max(1e-6, long(rate[o], rate[o + 1], rate[o + 2])),
      q = HEFT.back * Math.abs(off[o + 3])
    if (g < 1) {
      rate[o] *= g
      rate[o + 1] *= g
      rate[o + 2] *= g
    }
    rate[o + 3] = Math.max(-q, Math.min(q, rate[o + 3]))
  }
  /** The hand is (x, y, z) from the shoulder. The elbow goes round that line, no faster than a hand. */
  private elbow(
    wq: Float32Array,
    wp: Float32Array,
    arm: number,
    i: number,
    s: number,
    c: number,
    dt: number,
    most: number,
    x: number,
    y: number,
    z: number,
  ) {
    const A = arm * 3,
      M = A + 3,
      k = i * 3,
      { side, bend, eases, whirl, was } = this,
      wx = wp[M] - wp[A],
      wz = wp[M + 2] - wp[A + 2],
      l = Math.max(1e-6, long(x, y, z))
    x /= l
    y /= l
    z /= l
    let ex = wx * c - wz * s,
      ey = wp[M + 1] - wp[A + 1],
      ez = wx * s + wz * c
    const along = ex * x + ey * y + ez * z
    ex -= x * along
    ey -= y * along
    ez -= z * along
    const h = long(ex, ey, ez)
    if (!this.known) {
      bend[i] = eases[i] = whirl[i] = 0
      const n = 1 / Math.max(1e-6, h)
      side[k] = ex * n
      side[k + 1] = ey * n
      side[k + 2] = ez * n
      return
    }
    // Where it pointed, had the arm only swung.
    const o = Math.max(1e-6, long(was[k], was[k + 1], was[k + 2])),
      px = was[k] / o,
      py = was[k + 1] / o,
      pz = was[k + 2] / o,
      f = (side[k] * x + side[k + 1] * y + side[k + 2] * z) / Math.max(1e-3, 1 + px * x + py * y + pz * z)
    let sx = side[k] - (px + x) * f,
      sy = side[k + 1] - (py + y) * f,
      sz = side[k + 2] - (pz + z) * f
    if (h < 0.004) {
      side[k] = sx
      side[k + 1] = sy
      side[k + 2] = sz
      bend[i] = eases[i] = whirl[i] = 0
      return
    } // a straight arm has no side
    const can = most / h,
      m = 1 / h,
      sin = ((sy * ez - sz * ey) * x + (sz * ex - sx * ez) * y + (sx * ey - sy * ex) * z) * m,
      cos = (sx * ex + sy * ey + sz * ez) * m,
      to = cos > 0.95 ? sin * (1 + (sin * sin) / 6) : Math.atan2(sin, cos)
    if (bend[i] === 0 && Math.abs(to / dt - whirl[i]) <= can) {
      whirl[i] = to / dt
      side[k] = ex * m
      side[k + 1] = ey * m
      side[k + 2] = ez * m
      return
    } // it follows, as nearly always
    const e = Math.exp(-HEFT.back * dt),
      v = (eases[i] + HEFT.back * bend[i]) * dt
    eases[i] = (eases[i] - HEFT.back * v) * e
    bend[i] = (bend[i] + v) * e
    if (Math.abs(bend[i]) < 1e-3 && Math.abs(eases[i]) < 0.02) bend[i] = eases[i] = 0
    let by = to + bend[i]
    if (by > Math.PI) by -= 2 * Math.PI
    else if (by < -Math.PI) by += 2 * Math.PI
    const d = by / dt - whirl[i]
    if (Math.abs(d) > can) {
      by = (whirl[i] + Math.sign(d) * can) * dt
      eases[i] = 9e9
    }
    bend[i] = by - to
    if (bend[i] > Math.PI) bend[i] -= 2 * Math.PI
    else if (bend[i] < -Math.PI) bend[i] += 2 * Math.PI
    if (eases[i] > 1e9) {
      const q = HEFT.back * Math.abs(bend[i])
      eases[i] = Math.max(-q, Math.min(q, by / dt))
    }
    whirl[i] = by / dt
    spin(x * by, y * by, z * by, sx, sy, sz)
    sx = U[0]
    sy = U[1]
    sz = U[2]
    side[k] = sx
    side[k + 1] = sy
    side[k + 2] = sz
    if (Math.abs(bend[i]) * h < 5e-4) return
    const t = bend[i],
      ax = x * c + z * s,
      az = -x * s + z * c,
      n = Math.sin(t / 2)
    Q[0] = ax * n
    Q[1] = y * n
    Q[2] = az * n
    Q[3] = Math.cos(t / 2)
    mul(Q, 0, wq, arm * 4, wq, arm * 4)
    mul(Q, 0, wq, arm * 4 + 4, wq, arm * 4 + 4)
    const gx = x * along + sx * h,
      gy = y * along + sy * h,
      gz = z * along + sz * h
    wp[M] = wp[A] + gx * c + gz * s
    wp[M + 1] = wp[A + 1] + gy
    wp[M + 2] = wp[A + 2] - gx * s + gz * c
  }
}
