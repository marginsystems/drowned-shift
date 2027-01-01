// The hands of one that pulls at a plank. The stations say where on the wood they lie and which way that is turned; here the arms go there: the wrist behind the
// plank, the palm on its edge, the fingers round it. Where the arms are too short the body comes nearer. All of that is in the pose alone: where it stands, how
// long it pulls and when the plank goes does not depend on it.
import type { Stations } from '../contract.ts'
import { B, BONES, conj, hand, limb, long, mul, nlerp, rotate, turn, type Body, type Rig } from './motion.ts'
import { GRIP } from './tuning.ts'

/** What the stations tell, see grip() in the contract. */
export type Held = NonNullable<ReturnType<NonNullable<Stations['grip']>>>
export class Clasp {
  /** Of the left hand and the right one: how far it is there, whether it is letting go, where the wood is, how that is turned, how it is tilted about the edge and aslant to it, and which way the elbow points. */
  on = new Float32Array(2)
  off = new Float32Array(2)
  at = new Float32Array(6)
  turn = new Float32Array(8)
  tilt = new Float32Array(2)
  slant = new Float32Array(2)
  elbows = new Float32Array(12)
  /** What the body does to get there: metres nearer and up, and radians that the back is bent and each shoulder is lifted. */
  ahead = 0
  up = 0
  bow = 0
  shrug = new Float32Array(2)
  /** Seconds since it held anything. From one plank to the next nothing of it goes back. */
  since = 9
  /** Where the hands were a step ago, seen from where it stands, if that is known. */
  was = new Float32Array(6)
  knows = false
  get busy() {
    return this.since < GRIP.next
  }
}
const smooth = (x: number) => {
    x = x < 0 ? 0 : x > 1 ? 1 : x
    return x * x * (3 - 2 * x)
  },
  hold = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
const R = new Float32Array(4),
  Q = new Float32Array(12),
  V = new Float32Array(9),
  L = new Float32Array(6)

/** Once a step. A hand that nobody speaks of any more lets go where it was. */
export function follow(c: Clasp, g: Held | null, dt: number) {
  c.since = g ? 0 : Math.min(9, c.since + dt)
  for (let s = 0; s < 2; s++) {
    const on = g ? g.on[s] : 0
    if (on < c.on[s]) c.off[s] = 1
    if (c.off[s]) {
      c.on[s] = Math.max(0, c.on[s] - dt / GRIP.off)
      if (c.on[s] > 0) continue
      c.off[s] = 0
    } // all the way back, before it goes for the next one
    if (!g || !on) continue
    if (c.on[s] === 0) {
      c.tilt[s] = 9
      c.elbows.fill(0, s * 6, s * 6 + 6)
    }
    c.on[s] = Math.min(on, c.on[s] + dt / GRIP.off)
    const a = g.at[s],
      q = g.turn[s]
    c.at[s * 3] = a.x
    c.at[s * 3 + 1] = a.y
    c.at[s * 3 + 2] = a.z
    c.turn[s * 4] = q.x
    c.turn[s * 4 + 1] = q.y
    c.turn[s * 4 + 2] = q.z
    c.turn[s * 4 + 3] = q.w
  }
}
/** Turns the bones from..14 and the fingers about the joint of the first one, so far about the axis across. */
function bend(wq: Float32Array, wp: Float32Array, from: number, to: number, by: number) {
  turn(by, 0, 0, R, 0)
  const s = Math.sin(by),
    c = Math.cos(by),
    y = wp[from * 3 + 1],
    z = wp[from * 3 + 2]
  for (let i = from; i < BONES; i++) {
    if (i === to + 1) {
      if (to < 14) return
      i = B.indexL
    }
    mul(R, 0, wq, i * 4, wq, i * 4)
    const k = i * 3,
      a = wp[k + 1] - y,
      b = wp[k + 2] - z
    wp[k + 1] = y + a * c - b * s
    wp[k + 2] = z + a * s + b * c
  }
}
/** A shoulder goes up, and the arm with it. */
function shoulder(wq: Float32Array, wp: Float32Array, right: boolean, by: number) {
  const from = right ? B.clavR : B.clavL,
    a = right ? -by : by,
    s = Math.sin(a),
    c = Math.cos(a),
    x = wp[from * 3],
    y = wp[from * 3 + 1]
  turn(0, 0, a, R, 0)
  for (let n = 0; n < 14; n++) {
    const i = n < 4 ? from + n : (right ? B.indexR : B.indexL) + n - 4,
      k = i * 3,
      p = wp[k] - x,
      q = wp[k + 1] - y
    mul(R, 0, wq, i * 4, wq, i * 4)
    wp[k] = x + p * c - q * s
    wp[k + 1] = y + p * s + q * c
  }
}
/** The body goes to the plank, in body axes, before the arms do anything. The feet stay, and the face goes on looking where it looked. */
export function lean(c: Clasp, wq: Float32Array, wp: Float32Array) {
  if (Math.abs(c.ahead) + Math.abs(c.up) + c.bow + c.shrug[0] + c.shrug[1] < 1e-3) return
  for (let k = 0; k < 2; k++) {
    const f = (k ? B.footR : B.footL) * 3
    L[k * 3] = wp[f]
    L[k * 3 + 1] = wp[f + 1]
    L[k * 3 + 2] = wp[f + 2]
  }
  for (let i = 0; i < BONES; i++) {
    wp[i * 3 + 1] += c.up
    wp[i * 3 + 2] += c.ahead
  }
  bend(wq, wp, B.spine1, 14, c.bow * 0.5)
  bend(wq, wp, B.spine2, 14, c.bow * 0.5)
  bend(wq, wp, B.neck, B.jaw, -c.bow * 0.5)
  bend(wq, wp, B.head, B.jaw, -c.bow * 0.5)
  for (let k = 0; k < 2; k++) if (c.shrug[k] > 1e-3) shoulder(wq, wp, k === 1, c.shrug[k])
  for (let k = 0; k < 2; k++)
    limb(wq, wp, k ? B.thighR : B.thighL, L[k * 3], L[k * 3 + 1], L[k * 3 + 2], 1, 0, 0, 0.1, k ? B.ballR : B.ballL)
}
/** How the hand lies for a tilt from -80 to 40 degrees, in steps of 20: how far the fingers are bent, and where the knuckles are over the edge and in front of the middle of the wood. */
const LIES = [
  1.18, 0.022, -0.023, 1.16, 0.028, -0.015, 1.0, 0.021, -0.013, 1.03, 0.026, 0.013, 0.82, 0.018, 0.013, 0.64, 0.017,
  0.016, 0.44, 0.02, 0.016,
]
function lies(tilt: number, k: number) {
  const u = hold(((tilt * 180) / Math.PI + 80) / 20, 0, 5.999),
    i = u | 0
  return LIES[i * 3 + k] + (LIES[i * 3 + 3 + k] - LIES[i * 3 + k]) * (u - i)
}
/** The arms go to the wood, in the world. (ix, iz) is the way in through the window. */
export function clasp(
  c: Clasp,
  rig: Rig,
  body: Body,
  size: number,
  wq: Float32Array,
  wp: Float32Array,
  at: { x: number; y: number; z: number },
  ix: number,
  iz: number,
  dt: number,
) {
  let ahead = 0,
    up = 0,
    slack = 1,
    low = 0
  for (let s = 0; s < 2; s++) {
    const on = c.on[s]
    if (on <= 0) {
      c.shrug[s] -= c.shrug[s] * Math.min(1, dt * 6)
      continue
    }
    const right = s === 1,
      arm = right ? B.armR : B.armL,
      A = arm * 3,
      H = A + 6,
      o = s * 3,
      q = s * 4,
      side = right ? -1 : 1,
      e = smooth(on),
      knuckle = (right ? B.middleR : B.middleL) * 3,
      far = long(body.off[knuckle], body.off[knuckle + 1], body.off[knuckle + 2]) * size
    // Where the shoulder is, seen from the edge: the hand leans over to there as far as a wrist lets it.
    conj(c.turn, q, Q, 0)
    rotate(Q, 0, wp[A] - c.at[o], wp[A + 1] - 0.08 - c.at[o + 1], wp[A + 2] - c.at[o + 2], V, 0)
    const back = Math.max(0.12, -V[2]),
      tilt = hold(GRIP.tilt[2] * Math.atan2(V[1], back) + GRIP.tilt[3], GRIP.tilt[0], GRIP.tilt[1]),
      slant = hold(0.5 * Math.atan2(-V[0], back), -GRIP.slant, GRIP.slant)
    if (c.tilt[s] > 8) {
      c.tilt[s] = tilt
      c.slant[s] = slant
    } else {
      const k = Math.min(1, dt * 8)
      c.tilt[s] += (tilt - c.tilt[s]) * k
      c.slant[s] += (slant - c.slant[s]) * k
    }
    const t = c.tilt[s],
      a = c.slant[s],
      u = 1 - e
    // It comes up from behind and below, and the open fingers go over the edge before they close.
    const y =
        lies(t, 1) + Math.sin(t) * far + GRIP.over * Math.sin(Math.PI * Math.min(1, u * 1.3)) - GRIP.below * u * u,
      z = lies(t, 2) - Math.cos(t) * far * Math.cos(a) - GRIP.back * u * u,
      x = Math.cos(t) * far * -Math.sin(a)
    rotate(c.turn, q, x, y, z, V, 3)
    const wx = c.at[o] + V[3],
      wy = c.at[o + 1] + V[4],
      wz = c.at[o + 2] + V[5]
    limb(wq, wp, arm, wx, wy, wz, e, side * GRIP.elbow[0] * e, GRIP.elbow[1] * e, 0, arm + 2, c.elbows, s * 6)
    // The turn of the hand: along the edge, aslant, tilted, from the rest pose.
    turn(0, a, 0, Q, 4)
    mul(c.turn, q, Q, 4, Q, 0)
    turn(t + Math.PI / 2, 0, 0, Q, 4)
    mul(Q, 0, Q, 4, Q, 0)
    conj(body.palm, q, Q, 4)
    mul(Q, 0, Q, 4, Q, 0)
    const h = (arm + 2) * 4
    nlerp(wq, h, Q, 0, e, wq, h)
    hand(rig, body, right, GRIP.open + (lies(t, 0) - GRIP.open) * smooth((on - 0.55) / 0.45), size, wq, wp)
    // Too far for the arm: so much nearer has the shoulder to be.
    const M = A + 3,
      reach =
        long(wp[M] - wp[A], wp[M + 1] - wp[A + 1], wp[M + 2] - wp[A + 2]) +
        long(wp[H] - wp[M], wp[H + 1] - wp[M + 1], wp[H + 2] - wp[M + 2]),
      dx = wx - wp[A],
      dy = wy - wp[A + 1],
      dz = wz - wp[A + 2],
      d = long(dx, dy, dz) || 1,
      over = Math.max(0, d - reach * GRIP.stretch) / d
    ahead = Math.max(ahead, (dx * ix + dz * iz) * over * e)
    const lift = dy * over * e
    if (Math.abs(lift) > Math.abs(up)) up = lift
    c.shrug[s] += (GRIP.shrug * smooth(dy / 0.4) * e - c.shrug[s]) * Math.min(1, dt * 8)
    slack = Math.min(slack, GRIP.stretch - 0.1 - d / reach)
    low = Math.max(low, smooth(-dy / 0.35) * e)
  }
  // Fast, but no hand is in two places: what is left of its way it goes in the next step.
  const near = c.since < 1
  for (let s = 0; s < 2; s++) {
    const arm = s ? B.armR : B.armL,
      H = (arm + 2) * 3,
      o = s * 3
    let x = wp[H] - at.x,
      y = wp[H + 1] - at.y,
      z = wp[H + 2] - at.z
    if (near && c.knows) {
      const dx = x - c.was[o],
        dy = y - c.was[o + 1],
        dz = z - c.was[o + 2],
        d = long(dx, dy, dz)
      if (d > GRIP.fast) {
        const k = GRIP.fast / d,
          hx = wp[H],
          hy = wp[H + 1],
          hz = wp[H + 2]
        x = c.was[o] + dx * k
        y = c.was[o + 1] + dy * k
        z = c.was[o + 2] + dz * k
        limb(wq, wp, arm, at.x + x, at.y + y, at.z + z, 1, 0, 0, 0)
        const mx = wp[H] - hx,
          my = wp[H + 1] - hy,
          mz = wp[H + 2] - hz
        for (let i = s ? B.indexR : B.indexL, e = i + 10; i < e; i++) {
          wp[i * 3] += mx
          wp[i * 3 + 1] += my
          wp[i * 3 + 2] += mz
        }
      }
    }
    c.was[o] = x
    c.was[o + 1] = y
    c.was[o + 2] = z
  }
  c.knows = near
  const k = Math.min(1, dt * GRIP.quick),
    rest = c.busy ? (slack > 0 ? dt * 1.5 : 0) : Math.min(1, dt * 6)
  c.ahead = hold(c.ahead + ahead * k - c.ahead * rest, 0, GRIP.ahead)
  c.up = hold(c.up + up * k - c.up * rest, GRIP.up[0], GRIP.up[1])
  c.bow += (GRIP.bow * low - c.bow) * Math.min(1, dt * 5)
}
