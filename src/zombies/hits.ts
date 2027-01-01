// Capsules on the bones of the pose that is drawn. What you hit is what you see.
import type * as THREE from 'three'
import type { HitPart } from '../contract.ts'
import { B, type Body, long } from './motion.ts'
import type { Drowned } from './sim.ts'

// bone, the joint it runs to (-1: the crown of the head, -2: on past the hand), radius, how far it runs there
const SHAPE: [number, number, number, number?][] = [
  [B.head, -1, 0.115],
  [B.neck, B.head, 0.075],
  [B.pelvis, B.spine2, 0.165],
  [B.spine2, B.neck, 0.175, 0.6],
  [B.clavL, B.armL, 0.085],
  [B.clavR, B.armR, 0.085],
  [B.armL, B.foreL, 0.062],
  [B.foreL, -2, 0.052],
  [B.armR, B.foreR, 0.062],
  [B.foreR, -2, 0.052],
  [B.thighL, B.calfL, 0.095],
  [B.calfL, B.footL, 0.068],
  [B.footL, B.ballL, 0.05],
  [B.thighR, B.calfR, 0.095],
  [B.calfR, B.footR, 0.068],
  [B.footR, B.ballR, 0.05],
]
export const part = (b: number): HitPart =>
  b === B.head || b === B.neck || b === B.jaw
    ? 'head'
    : (b >= B.armL && b <= B.handL) || (b >= B.armR && b <= B.handR)
      ? 'arm'
      : b >= B.thighL
        ? 'leg'
        : 'torso'

const end = [0, 0, 0]
/** The far end of a capsule: a joint, the crown, or a hand's length past the wrist. */
export function tip(z: Drowned, body: Body, bone: number, to: number, share = 1) {
  const w = z.wp
  // A cleaver can leave a fraction of a forearm. Its capsule ends at the
  // same place as the sleeve, without the usual extension beyond the wrist.
  if (z.stump?.[bone]) {
    to = bone + 1
    share *= z.stump[bone]
  }
  if (to >= 0) {
    end[0] = w[to * 3]
    end[1] = w[to * 3 + 1]
    end[2] = w[to * 3 + 2]
    if (share !== 1) for (let k = 0; k < 3; k++) end[k] = w[bone * 3 + k] + (end[k] - w[bone * 3 + k]) * share
  } else if (to === -2) {
    const a = bone * 3,
      h = a + 3
    for (let k = 0; k < 3; k++) end[k] = w[h + k] + (w[h + k] - w[a + k]) * 0.45
  } else {
    const b = bone * 3,
      q = bone * 4,
      s = z.size,
      x = (body.top[0] - body.rest[b]) * s,
      y = (body.top[1] - body.rest[b + 1]) * s * 0.78,
      v = (body.top[2] - body.rest[b + 2]) * s,
      qx = z.wq[q],
      qy = z.wq[q + 1],
      qz = z.wq[q + 2],
      qw = z.wq[q + 3],
      tx = 2 * (qy * v - qz * y),
      ty = 2 * (qz * x - qx * v),
      tz = 2 * (qx * y - qy * x)
    end[0] = w[b] + x + qw * tx + qy * tz - qz * ty
    end[1] = w[b + 1] + y + qw * ty + qz * tx - qx * tz
    end[2] = w[b + 2] + v + qw * tz + qx * ty - qy * tx
  }
  return end
}
export const shapes = SHAPE

/** How far the flesh of a bone reaches from its middle. */
export function thick(z: Drowned, body: Body, bone: number) {
  for (const s of SHAPE) if (s[0] === bone) return s[2] * z.size * body.girth
  return 0.06 * z.size
}

/** Distance along the ray to a capsule, or -1. Writes the point on the axis into `axis`. */
const axis = [0, 0, 0]
function capsule(
  o: THREE.Vector3,
  d: THREE.Vector3,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  r: number,
): number {
  const ux = bx - ax,
    uy = by - ay,
    uz = bz - az,
    wx = o.x - ax,
    wy = o.y - ay,
    wz = o.z - az,
    uu = ux * ux + uy * uy + uz * uz,
    ud = ux * d.x + uy * d.y + uz * d.z,
    uw = ux * wx + uy * wy + uz * wz,
    wd = wx * d.x + wy * d.y + wz * d.z,
    ww = wx * wx + wy * wy + wz * wz
  const a = uu - ud * ud,
    b = uu * wd - uw * ud,
    c = uu * ww - uw * uw - r * r * uu
  let t = -1
  if (a > 1e-9) {
    const h = b * b - a * c
    if (h < 0) return -1
    const x = (-b - Math.sqrt(h)) / a,
      y = uw + x * ud
    if (y > 0 && y < uu) {
      t = x
      axis[0] = ax + (ux * y) / uu
      axis[1] = ay + (uy * y) / uu
      axis[2] = az + (uz * y) / uu
      return t >= 0 ? t : c < 0 ? 0 : -1
    }
  }
  for (let k = 0; k < 2; k++) {
    const px = k ? bx : ax,
      py = k ? by : ay,
      pz = k ? bz : az,
      x = o.x - px,
      y = o.y - py,
      z = o.z - pz,
      m = x * d.x + y * d.y + z * d.z,
      n = x * x + y * y + z * z - r * r,
      h = m * m - n
    if (h < 0) continue
    const s = -m - Math.sqrt(h),
      v = s >= 0 ? s : n < 0 ? 0 : -1
    if (v >= 0 && (t < 0 || v < t)) {
      t = v
      axis[0] = px
      axis[1] = py
      axis[2] = pz
    }
  }
  return t
}
/** A severed end is flat. A round cap could catch the same passing blade
 * several centimetres past the cut and block a clear shot behind it. */
function clipEnd(o: THREE.Vector3, d: THREE.Vector3, t: number, a: Float32Array, i: number, end: number[], r: number) {
  const x = end[0] - a[i],
    y = end[1] - a[i + 1],
    z = end[2] - a[i + 2]
  const dx = o.x - end[0],
    dy = o.y - end[1],
    dz = o.z - end[2]
  const from = dx * x + dy * y + dz * z,
    rate = d.x * x + d.y * y + d.z * z
  if (from + rate * t <= 0) return t
  if (rate >= 0) return -1
  const at = -from / rate,
    u = dx + at * d.x,
    v = dy + at * d.y,
    w = dz + at * d.z
  if (u * u + v * v + w * w > r * r) return -1
  axis[0] = o.x + at * d.x - x
  axis[1] = o.y + at * d.y - y
  axis[2] = o.z + at * d.z - z
  return at
}

/** Nearest intact part on the ray, including an arm raised in front of the face. */
export function sweep(
  z: Drowned,
  body: Body,
  o: THREE.Vector3,
  d: THREE.Vector3,
  max: number,
  out: { distance: number; bone: number },
  normal: THREE.Vector3,
  padding = 0,
): boolean {
  const cx = z.wp[B.spine1 * 3] - o.x,
    cy = z.wp[B.spine1 * 3 + 1] - o.y,
    cz = z.wp[B.spine1 * 3 + 2] - o.z,
    along = cx * d.x + cy * d.y + cz * d.z
  if (along < -1.4 || along > max + 1.4 || cx * cx + cy * cy + cz * cz - along * along > 2) return false
  let best = Infinity,
    bone = -1
  for (const [b, to, r, share] of SHAPE) {
    if (z.gone[b]) continue
    const e = tip(z, body, b, to, share),
      i = b * 3,
      radius =
        padding +
        r *
          z.size *
          body.girth *
          (b === B.thighL || b === B.thighR ? body.hem[0] : b === B.calfL || b === B.calfR ? body.hem[1] : 1)
    let t = capsule(o, d, z.wp[i], z.wp[i + 1], z.wp[i + 2], e[0], e[1], e[2], radius)
    if (t >= 0 && z.stump?.[b]) t = clipEnd(o, d, t, z.wp, i, e, radius)
    if (t < 0 || t > max) continue
    if (t < best) {
      best = t
      bone = b
      normal.set(axis[0], axis[1], axis[2])
    }
  }
  if (bone < 0) return false
  out.bone = bone
  out.distance = best
  normal.set(o.x + d.x * best - normal.x, o.y + d.y * best - normal.y, o.z + d.z * best - normal.z).normalize()
  return true
}
/** The bone whose flesh is nearest to this point. */
export function boneAt(z: Drowned, body: Body, p: THREE.Vector3, only?: HitPart): number {
  let best = Infinity,
    at: number = only ? -1 : B.spine2
  for (const [b, to, r, share] of SHAPE) {
    // An explicit arm hit without a bone may be stale. Resolve its original side so damage() can reject it.
    if (only ? part(b) !== only : z.gone[b]) continue
    const e = tip(z, body, b, to, share),
      v = b * 3,
      x = z.wp[v],
      y = z.wp[v + 1],
      w = z.wp[v + 2],
      ux = e[0] - x,
      uy = e[1] - y,
      uz = e[2] - w,
      t = Math.max(
        0,
        Math.min(1, ((p.x - x) * ux + (p.y - y) * uy + (p.z - w) * uz) / (ux * ux + uy * uy + uz * uz || 1)),
      )
    const d = long(p.x - x - ux * t, p.y - y - uy * t, p.z - w - uz * t) - r * z.size
    if (d < best) {
      best = d
      at = b
    }
  }
  return at
}
/** For the knife: the part closest to where the player looks, within reach and the angle. */
export function reachOf(
  z: Drowned,
  body: Body,
  p: THREE.Vector3,
  d: THREE.Vector3,
  reach: number,
  half: number,
  out: { distance: number; bone: number },
  tmp: THREE.Vector3,
): boolean {
  let best = -Infinity
  out.bone = -1
  const least = Math.cos(half)
  for (const [b, to, , share] of SHAPE) {
    if (z.gone[b]) continue
    const e = tip(z, body, b, to, share)
    tmp.set((z.wp[b * 3] + e[0]) / 2 - p.x, (z.wp[b * 3 + 1] + e[1]) / 2 - p.y, (z.wp[b * 3 + 2] + e[2]) / 2 - p.z)
    const l = tmp.length()
    if (l > reach + 0.2) continue
    const c = l < 0.35 ? 1 : tmp.dot(d) / l,
      v = c - (part(b) === 'arm' ? 0.08 : 0)
    if (c >= least && v > best) {
      best = v
      out.bone = b
      out.distance = Math.max(0, l - 0.15)
    }
  }
  return out.bone >= 0
}
