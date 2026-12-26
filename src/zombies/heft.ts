// A hand has weight. Clips change, a hand reaches for the sill, lets go of a plank or is held out to you: each of these says where the hand is to be, and from one
// step to the next that can be somewhere else. The hand follows, but its speed changes only so much in a step. What is left of the way it makes up for softly, and
// as an arm goes: round the shoulder, not through it.
import { B, limb, long, mul } from './motion.ts'

/** most: how much the speed of a hand may change in one step, in metres a second. A man who strikes hits about that. blow: and while it strikes. fast: how fast it goes at most when it does not strike. back: how soon it makes up for what is left, per second. slide: how fast it comes out of a wall. */
export const HEFT = { most: 3, blow: 5, fast: 6.5, back: 14, slide: 2.5 }
const U = new Float64Array(3), Q = new Float32Array(4)
/** Turns (x, y, z) about the axis (a, b, c), as far as that is long, into U. */
function spin(a: number, b: number, c: number, x: number, y: number, z: number) {
  const by = long(a, b, c); if (by < 1e-6) { U[0] = x; U[1] = y; U[2] = z; return } a /= by; b /= by; c /= by
  const s = Math.sin(by), k = Math.cos(by), d = (a * x + b * y + c * z) * (1 - k); U[0] = x * k + (b * z - c * y) * s + a * d; U[1] = y * k + (c * x - a * z) * s + b * d; U[2] = z * k + (a * y - b * x) * s + c * d
}
export class Heft {
  /** Of the left hand and the right one, from the shoulder on, in the axes of the body: by how much the arm is turned from where it is to be, and longer; how fast that changes; where the hand was, and how fast it went, both in metres a second. */
  off = new Float32Array(8); rate = new Float32Array(8); was = new Float32Array(6); go = new Float32Array(6); known = false
  /** Where it was to be, a step ago. */
  private aim = new Float32Array(6)
  /** And the elbow, which swings about the line from the shoulder to the hand: by how much it is turned, how fast that changes, where it points, and how fast it turned, in radians a second. */
  bend = new Float32Array(2); eases = new Float32Array(2); side = new Float32Array(6); whirl = new Float32Array(2)
  /** The wall under a window, while it is in front of one: where that is (x, z), the way in (x, z), how far in that way a wrist gets, and up to where. */
  wall = new Float64Array(6); walled = false
  /** How deep each wrist is behind the face of that wall: one that comes down there from over the sill slides out, it is not thrown out. */
  private sunk = new Float32Array(2)
  /** After everything else that moves an arm. s, c: how the body is turned. Tells which hands are elsewhere now, 1 the left and 2 the right one: their fingers have to go with them. */
  step(wq: Float32Array, wp: Float32Array, s: number, c: number, dt: number, blow: boolean, fresh: boolean) {
    if (dt <= 0) return 0; const most = blow ? HEFT.blow : HEFT.most, way = blow ? 1 : HEFT.fast * dt; if (fresh) this.known = false; let moved = 0; const { off, rate, was, go, aim } = this, e = Math.exp(-HEFT.back * dt)
    for (let i = 0; i < 2; i++) {
      const arm = i ? B.armR : B.armL, A = arm * 3, H = A + 6, k = i * 3, o = i * 4; let wx = wp[H] - wp[A], wz = wp[H + 2] - wp[A + 2]; const tx = wx * c - wz * s, ty = wp[H + 1] - wp[A + 1], tz = wx * s + wz * c, l = Math.max(1e-3, long(tx, ty, tz))
      if (!this.known) { off.fill(0, o, o + 4); rate.fill(0, o, o + 4); go.fill(0, k, k + 3); aim[k] = tx; aim[k + 1] = ty; aim[k + 2] = tz; was[k] = tx; was[k + 1] = ty; was[k + 2] = tz; this.elbow(wq, wp, arm, i, s, c, dt, most, tx, ty, tz); continue }
      for (let n = o; n < o + 4; n++) { const v = (rate[n] + HEFT.back * off[n]) * dt; rate[n] = (rate[n] - HEFT.back * v) * e; off[n] = (off[n] + v) * e }
      spin(off[o], off[o + 1], off[o + 2], tx, ty, tz); const m = Math.max(0.05, l + off[o + 3]) / l; let x = U[0] * m, y = U[1] * m, z = U[2] * m
      const dx = (x - was[k]) / dt - go[k], dy = (y - was[k + 1]) / dt - go[k + 1], dz = (z - was[k + 2]) / dt - go[k + 2], d = long(dx, dy, dz); let less = d > most; if (less) { const over = (1 - most / d) * dt; x -= dx * over; y -= dy * over; z -= dz * over }
      const far = long(x - was[k], y - was[k + 1], z - was[k + 2]); if (far > way) { const m = way / far; x = was[k] + (x - was[k]) * m; y = was[k + 1] + (y - was[k + 1]) * m; z = was[k + 2] + (z - was[k + 2]) * m; less = true }
      if (this.walled) { // It does not go into the wall, but along it.
        const w = this.wall, from = (wp[A] - w[0]) * w[2] + (wp[A + 2] - w[1]) * w[3] - w[4], deep = from + (x * c + z * s) * w[2] + (z * c - x * s) * w[3]
        if (from > 0 || wp[A + 1] + y > w[5]) this.sunk[i] = Math.max(0, deep); else {
          const may = Math.max(0, this.sunk[i] - HEFT.slide * dt), by = deep - may; this.sunk[i] = Math.max(0, Math.min(deep, may))
          if (by > 0) { x -= by * (w[2] * c - w[3] * s); z -= by * (w[2] * s + w[3] * c); less = true }
        }
      } else this.sunk[i] = 0
      if (less) { // Only so far does it get, and that is where it is from now on.
        const n = Math.max(1e-3, long(x, y, z)), ax = ty * z - tz * y, ay = tz * x - tx * z, az = tx * y - ty * x, sin = long(ax, ay, az), by = sin > 1e-9 ? Math.atan2(sin, tx * x + ty * y + tz * z) / sin : 0
        off[o] = ax * by; off[o + 1] = ay * by; off[o + 2] = az * by; off[o + 3] = n - l
        // And it goes on as fast as it goes now, seen from where it is to be: that goes on too, if it did not jump. But never faster than what is left of the way can use up, or it shoots past.
        const a = long(tx - aim[k], ty - aim[k + 1], tz - aim[k + 2]) < HEFT.fast * dt ? 1 : 0, vx = (x - was[k] - (tx - aim[k]) * a) / dt, vy = (y - was[k + 1] - (ty - aim[k + 1]) * a) / dt, vz = (z - was[k + 2] - (tz - aim[k + 2]) * a) / dt, r = 1 / (n * n)
        rate[o] = (y * vz - z * vy) * r; rate[o + 1] = (z * vx - x * vz) * r; rate[o + 2] = (x * vy - y * vx) * r; rate[o + 3] = (x * vx + y * vy + z * vz) / n
        const g = HEFT.back * long(off[o], off[o + 1], off[o + 2]) / Math.max(1e-6, long(rate[o], rate[o + 1], rate[o + 2])), q = HEFT.back * Math.abs(off[o + 3]); if (g < 1) { rate[o] *= g; rate[o + 1] *= g; rate[o + 2] *= g } rate[o + 3] = Math.max(-q, Math.min(q, rate[o + 3]))
      }
      if (long(x - tx, y - ty, z - tz) > 5e-4) {
        limb(wq, wp, arm, wp[A] + x * c + z * s, wp[A + 1] + y, wp[A + 2] - x * s + z * c, 1, 0, 0, 0); moved |= 1 << i
        wx = wp[H] - wp[A]; wz = wp[H + 2] - wp[A + 2]; x = wx * c - wz * s; y = wp[H + 1] - wp[A + 1]; z = wx * s + wz * c
      }
      this.elbow(wq, wp, arm, i, s, c, dt, most, x, y, z); aim[k] = tx; aim[k + 1] = ty; aim[k + 2] = tz
      go[k] = (x - was[k]) / dt; go[k + 1] = (y - was[k + 1]) / dt; go[k + 2] = (z - was[k + 2]) / dt; was[k] = x; was[k + 1] = y; was[k + 2] = z
    }
    this.known = true; return moved
  }
  /** The hand is (x, y, z) from the shoulder. The elbow goes round that line, no faster than a hand. */
  private elbow(wq: Float32Array, wp: Float32Array, arm: number, i: number, s: number, c: number, dt: number, most: number, x: number, y: number, z: number) {
    const A = arm * 3, M = A + 3, k = i * 3, { side, bend, eases, whirl, was } = this, wx = wp[M] - wp[A], wz = wp[M + 2] - wp[A + 2], l = Math.max(1e-6, long(x, y, z)); x /= l; y /= l; z /= l
    let ex = wx * c - wz * s, ey = wp[M + 1] - wp[A + 1], ez = wx * s + wz * c; const along = ex * x + ey * y + ez * z; ex -= x * along; ey -= y * along; ez -= z * along; const h = long(ex, ey, ez)
    if (!this.known) { bend[i] = eases[i] = whirl[i] = 0; const n = 1 / Math.max(1e-6, h); side[k] = ex * n; side[k + 1] = ey * n; side[k + 2] = ez * n; return }
    // Where it pointed, had the arm only swung.
    const o = Math.max(1e-6, long(was[k], was[k + 1], was[k + 2])), px = was[k] / o, py = was[k + 1] / o, pz = was[k + 2] / o, f = (side[k] * x + side[k + 1] * y + side[k + 2] * z) / Math.max(1e-3, 1 + px * x + py * y + pz * z); let sx = side[k] - (px + x) * f, sy = side[k + 1] - (py + y) * f, sz = side[k + 2] - (pz + z) * f
    if (h < 0.004) { side[k] = sx; side[k + 1] = sy; side[k + 2] = sz; bend[i] = eases[i] = whirl[i] = 0; return } // a straight arm has no side
    const e = Math.exp(-HEFT.back * dt), v = (eases[i] + HEFT.back * bend[i]) * dt; eases[i] = (eases[i] - HEFT.back * v) * e; bend[i] = (bend[i] + v) * e
    const to = Math.atan2((sy * ez - sz * ey) * x + (sz * ex - sx * ez) * y + (sx * ey - sy * ex) * z, sx * ex + sy * ey + sz * ez); let by = to + bend[i]; if (by > Math.PI) by -= 2 * Math.PI; else if (by < -Math.PI) by += 2 * Math.PI
    const d = by / dt - whirl[i], can = most / h; if (Math.abs(d) > can) { by = (whirl[i] + Math.sign(d) * can) * dt; eases[i] = 9e9 } bend[i] = by - to; if (bend[i] > Math.PI) bend[i] -= 2 * Math.PI; else if (bend[i] < -Math.PI) bend[i] += 2 * Math.PI
    if (eases[i] > 1e9) { const q = HEFT.back * Math.abs(bend[i]); eases[i] = Math.max(-q, Math.min(q, by / dt)) }
    whirl[i] = by / dt; spin(x * by, y * by, z * by, sx, sy, sz); sx = U[0]; sy = U[1]; sz = U[2]; side[k] = sx; side[k + 1] = sy; side[k + 2] = sz
    if (Math.abs(bend[i]) * h < 5e-4) return
    const t = bend[i], ax = x * c + z * s, az = -x * s + z * c, n = Math.sin(t / 2); Q[0] = ax * n; Q[1] = y * n; Q[2] = az * n; Q[3] = Math.cos(t / 2); mul(Q, 0, wq, arm * 4, wq, arm * 4); mul(Q, 0, wq, arm * 4 + 4, wq, arm * 4 + 4)
    const gx = x * along + sx * h, gy = y * along + sy * h, gz = z * along + sz * h; wp[M] = wp[A] + gx * c + gz * s; wp[M + 1] = wp[A + 1] + gy; wp[M + 2] = wp[A + 2] - gx * s + gz * c
  }
}
