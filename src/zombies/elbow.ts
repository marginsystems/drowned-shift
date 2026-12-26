// An elbow is a hinge. What brings a hand to its goal says where the arm goes, but not how the bones lie about their own length: left alone they lie
// anyhow, the sleeve is wrung, and where the goal is right behind the hand they spin by half a turn in one step. No joint moves by what is done here.
import { B, mul, rotate } from './motion.ts'

/** The axis of the left elbow in the axes of the upper arm and of the forearm, as all clips have it. On the right y and z point the other way. */
export const AXIS = [[-0.74, -0.67, -0.08], [-0.46, -0.855, -0.245]] as const
/** free: how far each bone may be turned about itself from where the axis would have it. bent: from which bend on that counts, and from which wholly (the sine of
 *  it: a straight arm bends about nothing). most: how far a bone turns about itself in one step. All in radians. */
export const ELBOW = { free: [0.4, 0.6], bent: [0.12, 0.4], most: 0.4 }
const NEAR = ELBOW.free.map(Math.cos), CALM = Math.cos(ELBOW.most)
/** Of the arm in hand: where its two bones point, about what the elbow bends and how much that counts, and the axis of one bone. */
const D = new Float32Array(6), N = new Float32Array(3), A = new Float32Array(3), Q = new Float32Array(4)
let much = 0

/** What a body has to remember of its arms: for each of the four bones (upper arm and forearm on the left, then on the right) where it pointed a step ago, and where its axis did. */
export class Elbows {
  to = new Float32Array(12); axis = new Float32Array(12); known = false
  /** Both arms of a body that stands. fresh: it was just put there, so there is nothing to go on from. */
  step(wq: Float32Array, wp: Float32Array, fresh: boolean) { if (fresh) this.known = false; this.arm(0, wq, wp, true); this.arm(1, wq, wp, true); this.known = true }
  /** Of a body that falls or lies: its arms are left as they are, and it goes on from there once it is up again. */
  see(wq: Float32Array, wp: Float32Array) { this.arm(0, wq, wp, false); this.arm(1, wq, wp, false); this.known = true }
  private arm(right: number, wq: Float32Array, wp: Float32Array, turns: boolean) {
    const a = right ? B.armR : B.armL, first = a * 4; look(wp, a * 3); const nx = N[0], ny = N[1], nz = N[2]
    for (let k = 0; k < 2; k++) {
      const d = k * 3, x = D[d], y = D[d + 1], z = D[d + 2], v = right * 6 + d, o = this.axis, t = this.to, b = first + k * 4; square(k, right, wq, b); let by = 0
      if (turns && much > 0) { // How far the axis is from what the elbow bends about.
        const c = A[0] * nx + A[1] * ny + A[2] * nz
        if (c < NEAR[k]) { const off = Math.atan2((A[1] * nz - A[2] * ny) * x + (A[2] * nx - A[0] * nz) * y + (A[0] * ny - A[1] * nx) * z, c), free = ELBOW.free[k]; by = (off > 0 ? off - free : off + free) * much }
      }
      if (turns && this.known) { // Where the axis would be, had the bone only swung from where it pointed before.
        const f = (o[v] * x + o[v + 1] * y + o[v + 2] * z) / Math.max(1e-4, 1 + t[v] * x + t[v + 1] * y + t[v + 2] * z), ox = o[v] - (t[v] + x) * f, oy = o[v + 1] - (t[v + 1] + y) * f, oz = o[v + 2] - (t[v + 2] + z) * f, c = ox * A[0] + oy * A[1] + oz * A[2]
        if (by || c < CALM) {
          let rolls = Math.atan2((oy * A[2] - oz * A[1]) * x + (oz * A[0] - ox * A[2]) * y + (ox * A[1] - oy * A[0]) * z, c) + by; if (rolls > Math.PI) rolls -= 2 * Math.PI; else if (rolls < -Math.PI) rolls += 2 * Math.PI
          by -= rolls - Math.max(-ELBOW.most, Math.min(ELBOW.most, rolls))
        }
      }
      if (by) {
        const s = Math.sin(by / 2), c = Math.cos(by / 2), u = c * c - s * s, w = 2 * s * c, ax = A[0], ay = A[1], az = A[2]; Q[0] = x * s; Q[1] = y * s; Q[2] = z * s; Q[3] = c; mul(Q, 0, wq, b, wq, b)
        A[0] = ax * u + (y * az - z * ay) * w; A[1] = ay * u + (z * ax - x * az) * w; A[2] = az * u + (x * ay - y * ax) * w
      }
      t[v] = x; t[v + 1] = y; t[v + 2] = z; o[v] = A[0]; o[v + 1] = A[1]; o[v + 2] = A[2]
    }
  }
}
/** Where the two bones of an arm point, and about what its elbow bends. */
function look(p: Float32Array, i: number) {
  for (let v = 0; v < 6; v += 3) { const x = p[i + v + 3] - p[i + v], y = p[i + v + 4] - p[i + v + 1], z = p[i + v + 5] - p[i + v + 2], n = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); D[v] = x * n; D[v + 1] = y * n; D[v + 2] = z * n }
  const x = D[1] * D[5] - D[2] * D[4], y = D[2] * D[3] - D[0] * D[5], z = D[0] * D[4] - D[1] * D[3], l = Math.sqrt(x * x + y * y + z * z), n = 1 / (l || 1), m = (l - ELBOW.bent[0]) / (ELBOW.bent[1] - ELBOW.bent[0]), c = m < 0 ? 0 : m > 1 ? 1 : m
  N[0] = x * n; N[1] = y * n; N[2] = z * n; much = c * c * (3 - 2 * c)
}
/** The axis of a bone in the world, square to where it points, into A. */
function square(k: number, right: number, wq: Float32Array, b: number) {
  const h = AXIS[k], side = right ? -1 : 1, d = k * 3; rotate(wq, b, h[0], h[1] * side, h[2] * side, A, 0)
  const x = D[d], y = D[d + 1], z = D[d + 2], s = A[0] * x + A[1] * y + A[2] * z, ax = A[0] - x * s, ay = A[1] - y * s, az = A[2] - z * s, n = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1); A[0] = ax * n; A[1] = ay * n; A[2] = az * n
}
