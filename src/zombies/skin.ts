// Where a shot meets what one sees. The simulation knows only capsules, so the view looks for the place on the mesh, once for each wound, when it draws it for the first time.
import type * as THREE from 'three'
import { B, rotate } from './motion.ts'

export const trunk: readonly number[] = [B.pelvis, B.spine1, B.spine2, B.spine3, B.clavL, B.clavR]
export const RIM_WIDTH = 0.016 // metres over which the skin folds in to close the cut
export const RIMS = 4 // one end per attached limb, or both ends of a loose piece

const FROM = 0.7,
  TO = 0.3,
  HAIR = 5,
  WEED = 6,
  C = new Float32Array(3),
  N = new Float32Array(6)
/** What meet() found: the place in the bind pose, and the three corners with how much of each. */
export const met = {
  place: new Float32Array(3),
  corner: new Uint32Array(3),
  much: new Float32Array(3),
  away: 0,
  bone: 0,
  piece: 0,
  normal: new Float32Array(3),
  face: new Float32Array(3),
}

/** One body: its triangles, sorted by the bone that moves most of each, so that a line needs to look at only a few of them. */
export class Skin {
  private piece: Uint8Array
  private rims = -1
  private place: Float32Array
  private at: Uint8Array
  private by: Float32Array
  private corners: Uint32Array
  private first: Uint32Array
  private ball: Float32Array
  private X: Float32Array
  private known: Uint32Array
  private pose = 0
  private joints: number
  constructor(g: THREE.BufferGeometry, joints: number) {
    this.joints = joints
    const P = g.getAttribute('position'),
      A = g.getAttribute('skinIndex'),
      W = g.getAttribute('skinWeight'),
      kind = g.getAttribute('_part'),
      I = g.index,
      corner = (i: number) => (I ? I.getX(i) : i),
      n = P.count,
      count = Math.floor((I ? I.count : n) / 3),
      own = new Uint8Array(count)
    this.piece = new Uint8Array(n)
    if (kind) for (let i = 0; i < n; i++) this.piece[i] = Math.round(kind.getW(i))
    this.place = new Float32Array(n * 3)
    this.at = new Uint8Array(n * 4)
    this.by = new Float32Array(n * 4)
    this.X = new Float32Array(n * 3)
    this.known = new Uint32Array(n)
    this.first = new Uint32Array(joints + 1)
    this.ball = new Float32Array(joints * 4)
    for (let i = 0; i < n; i++) {
      this.place[i * 3] = P.getX(i)
      this.place[i * 3 + 1] = P.getY(i)
      this.place[i * 3 + 2] = P.getZ(i)
      for (let k = 0; k < 4; k++) {
        this.at[i * 4 + k] = Math.round(A.getComponent(i, k))
        this.by[i * 4 + k] = W.getComponent(i, k)
      }
    }
    const sum = new Float32Array(joints)
    for (let t = 0; t < count; t++) {
      // Hair and weed let a shot through.
      const p = kind ? Math.round(kind.getW(corner(t * 3))) : 0
      if (p === HAIR || p === WEED) {
        own[t] = 255
        continue
      }
      sum.fill(0)
      for (let c = 0; c < 3; c++)
        for (let k = 0, i = corner(t * 3 + c) * 4; k < 4; k++) sum[this.at[i + k]] += this.by[i + k]
      let best = 0
      for (let j = 1; j < joints; j++) if (sum[j] > sum[best]) best = j
      own[t] = best
      this.first[best + 1]++
    }
    for (let j = 0; j < joints; j++) this.first[j + 1] += this.first[j]
    const fill = this.first.slice(0, joints)
    this.corners = new Uint32Array(this.first[joints] * 3)
    for (let t = 0; t < count; t++)
      if (own[t] !== 255) {
        const o = fill[own[t]]++ * 3
        for (let c = 0; c < 3; c++) this.corners[o + c] = corner(t * 3 + c)
      }
    for (let j = 0; j < joints; j++) {
      const a = this.first[j] * 3,
        b = this.first[j + 1] * 3,
        o = j * 4
      if (a === b) continue
      const lo = [9, 9, 9],
        hi = [-9, -9, -9]
      for (let c = a; c < b; c++)
        for (let i = 0; i < 3; i++) {
          const v = this.place[this.corners[c] * 3 + i]
          lo[i] = Math.min(lo[i], v)
          hi[i] = Math.max(hi[i], v)
        }
      let r = 0
      for (let i = 0; i < 3; i++) this.ball[o + i] = (lo[i] + hi[i]) / 2
      for (let c = a; c < b; c++) {
        const v = this.corners[c] * 3
        r = Math.max(
          r,
          Math.hypot(
            this.place[v] - this.ball[o],
            this.place[v + 1] - this.ball[o + 1],
            this.place[v + 2] - this.ball[o + 2],
          ),
        )
      }
      this.ball[o + 3] = r * 1.1 + 0.05
    }
  }
  /** From here on the bones are others. */
  moved(rims = -1) {
    this.pose++
    this.rims = rims
  }
  /** d, row: the bones as they are drawn (see view.ts). Goes along the line from 70 cm before the place to a little behind it, and takes the first surface that faces it. */
  meet(
    d: Float32Array,
    row: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    wear?: Float32Array,
    from = -FROM,
    near = TO,
  ) {
    const X = this.X,
      B = this.ball,
      K = this.corners
    let i0 = -1,
      u0 = 0,
      v0 = 0,
      bone = 0
    for (let j = 0; j < this.joints; j++) {
      const a = this.first[j] * 3,
        b = this.first[j + 1] * 3,
        o = row + j * 8,
        g = d[o + 7]
      if (a === b || g <= 0) continue
      this.middle(d, row, j)
      const cx = C[0] - x,
        cy = C[1] - y,
        cz = C[2] - z,
        on = cx * dx + cy * dy + cz * dz,
        r = B[j * 4 + 3] * g
      if (cx * cx + cy * cy + cz * cz - on * on > r * r || on + r < from || on - r > near) continue
      for (let c = a; c < b; c += 3) {
        if (wear && wear[this.piece[K[c]] * 4 + 3] < 0) continue
        const i = this.move(d, row, K[c]),
          k = this.move(d, row, K[c + 1]),
          l = this.move(d, row, K[c + 2]),
          ax = X[k] - X[i],
          ay = X[k + 1] - X[i + 1],
          az = X[k + 2] - X[i + 2],
          bx = X[l] - X[i],
          by = X[l + 1] - X[i + 1],
          bz = X[l + 2] - X[i + 2]
        const px = dy * bz - dz * by,
          py = dz * bx - dx * bz,
          pz = dx * by - dy * bx,
          e = ax * px + ay * py + az * pz
        if (e < 1e-10) continue // it faces away
        const sx = x - X[i],
          sy = y - X[i + 1],
          sz = z - X[i + 2],
          u = (sx * px + sy * py + sz * pz) / e
        if (u < 0 || u > 1) continue
        const qx = sy * az - sz * ay,
          qy = sz * ax - sx * az,
          qz = sx * ay - sy * ax,
          v = (dx * qx + dy * qy + dz * qz) / e
        if (v < 0 || u + v > 1) continue
        const t = (bx * qx + by * qy + bz * qz) / e
        if (t > from && t < near) {
          near = t
          i0 = c
          u0 = u
          v0 = v
          bone = j
        }
      }
    }
    if (i0 < 0) return false
    // The surface normal in the posed mesh, before going back to bind space.
    const a = K[i0] * 3,
      b = K[i0 + 1] * 3,
      c = K[i0 + 2] * 3
    const ex = X[b] - X[a],
      ey = X[b + 1] - X[a + 1],
      ez = X[b + 2] - X[a + 2]
    const fx = X[c] - X[a],
      fy = X[c + 1] - X[a + 1],
      fz = X[c + 2] - X[a + 2]
    met.face[0] = ey * fz - ez * fy
    met.face[1] = ez * fx - ex * fz
    met.face[2] = ex * fy - ey * fx
    met.bone = bone
    met.piece = this.piece[K[i0]]
    const p = this.place,
      i = K[i0] * 3,
      j = K[i0 + 1] * 3,
      k = K[i0 + 2] * 3
    const ax = p[j] - p[i],
      ay = p[j + 1] - p[i + 1],
      az = p[j + 2] - p[i + 2]
    const bx = p[k] - p[i],
      by = p[k + 1] - p[i + 1],
      bz = p[k + 2] - p[i + 2]
    met.normal[0] = ay * bz - az * by
    met.normal[1] = az * bx - ax * bz
    met.normal[2] = ax * by - ay * bx
    met.much[0] = 1 - u0 - v0
    met.much[1] = u0
    met.much[2] = v0
    met.away = near
    met.place.fill(0)
    for (let c = 0; c < 3; c++) {
      met.corner[c] = K[i0 + c]
      for (let i = 0; i < 3; i++) met.place[i] += met.much[c] * this.place[K[i0 + c] * 3 + i]
    }
    return true
  }
  /** The middle of what a bone moves, as it is now, in C. */
  middle(d: Float32Array, row: number, j: number) {
    const o = row + j * 8,
      g = d[o + 7]
    rotate(d, o, this.ball[j * 4] * g, this.ball[j * 4 + 1] * g, this.ball[j * 4 + 2] * g, C, 0)
    for (let i = 0; i < 3; i++) C[i] += d[o + 4 + i]
    return C
  }
  /** A way in the world, as it is in the bind pose at the place that was found. */
  back(d: Float32Array, row: number, x: number, y: number, z: number, out: Float32Array, at: number) {
    let a = 0,
      b = 0,
      c = 0
    for (let k = 0; k < 3; k++)
      for (let i = met.corner[k] * 4, e = i + 4; i < e; i++) {
        const w = this.by[i] * met.much[k]
        if (w <= 0) continue
        const o = row + this.at[i] * 8
        N[0] = -d[o]
        N[1] = -d[o + 1]
        N[2] = -d[o + 2]
        N[3] = d[o + 3]
        rotate(N, 0, x, y, z, C, 0)
        a += C[0] * w
        b += C[1] * w
        c += C[2] * w
      }
    const l = Math.sqrt(a * a + b * b + c * c)
    if (l < 1e-4) return
    out[at] = a / l
    out[at + 1] = b / l
    out[at + 2] = c / l
  }
  /** A ring of points around the entry in bind space. Project all of them in
   * one pass over the local triangles. Keep the outer layer, including a coat
   * over a shirt, but never attach a point to a missing apron or to a sleeve. */
  pin(
    points: Float32Array,
    normal: Float32Array,
    reach: number,
    wear: Float32Array,
    indices: Uint32Array,
    weights: Float32Array,
    heights: Float32Array,
  ) {
    const p = this.place,
      K = this.corners,
      dx = -normal[0],
      dy = -normal[1],
      dz = -normal[2]
    heights.fill(-Infinity)
    for (const j of trunk) {
      if (j >= this.joints) continue
      for (let c = this.first[j] * 3, end = this.first[j + 1] * 3; c < end; c += 3) {
        const i = K[c] * 3,
          k = K[c + 1] * 3,
          l = K[c + 2] * 3
        if (wear[this.piece[K[c]] * 4 + 3] < 0) continue
        const x = p[i],
          y = p[i + 1],
          z = p[i + 2]
        if (
          Math.abs(y - points[1]) > reach &&
          (Math.min(y, p[k + 1], p[l + 1]) > points[1] + reach || Math.max(y, p[k + 1], p[l + 1]) < points[1] - reach)
        )
          continue
        if (Math.min(x, p[k], p[l]) > points[0] + reach || Math.max(x, p[k], p[l]) < points[0] - reach) continue
        if (Math.min(z, p[k + 2], p[l + 2]) > points[2] + reach || Math.max(z, p[k + 2], p[l + 2]) < points[2] - reach)
          continue
        const ax = p[k] - x,
          ay = p[k + 1] - y,
          az = p[k + 2] - z,
          bx = p[l] - x,
          by = p[l + 1] - y,
          bz = p[l + 2] - z
        const px = dy * bz - dz * by,
          py = dz * bx - dx * bz,
          pz = dx * by - dy * bx,
          det = ax * px + ay * py + az * pz
        if (det <= 1e-10) continue
        for (let n = 0; n < heights.length; n++) {
          const t = n * 3,
            sx = points[t] - x,
            sy = points[t + 1] - y,
            sz = points[t + 2] - z
          const u = (sx * px + sy * py + sz * pz) / det
          if (u < -1e-6 || u > 1.000001) continue
          const qx = sy * az - sz * ay,
            qy = sz * ax - sx * az,
            qz = sx * ay - sy * ax,
            v = (dx * qx + dy * qy + dz * qz) / det
          if (v < -1e-6 || u + v > 1.000001) continue
          const h = -(bx * qx + by * qy + bz * qz) / det
          if (h < -0.05 || h > 0.034 || h <= heights[n]) continue
          heights[n] = h
          indices[t] = K[c]
          indices[t + 1] = K[c + 1]
          indices[t + 2] = K[c + 2]
          weights[t] = 1 - u - v
          weights[t + 1] = u
          weights[t + 2] = v
        }
      }
    }
  }

  /** Interpolate the skinned corners, exactly as the rasterizer does. */
  follow(d: Float32Array, row: number, indices: Uint32Array, weights: Float32Array, out: Float32Array) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = this.move(d, row, indices[i]),
        b = this.move(d, row, indices[i + 1]),
        c = this.move(d, row, indices[i + 2])
      for (let j = 0; j < 3; j++)
        out[i + j] = this.X[a + j] * weights[i] + this.X[b + j] * weights[i + 1] + this.X[c + j] * weights[i + 2]
    }
  }
  private move(d: Float32Array, row: number, i: number) {
    const v = i * 3
    if (this.known[i] === this.pose) return v
    this.known[i] = this.pose
    const X = this.X
    let x = 0,
      y = 0,
      z = 0
    for (let k = i * 4, e = k + 4; k < e; k++) {
      const w = this.by[k]
      if (w <= 0) continue
      const o = row + this.at[k] * 8,
        g = d[o + 7]
      rotate(d, o, this.place[v] * g, this.place[v + 1] * g, this.place[v + 2] * g, C, 0)
      x += w * (C[0] + d[o + 4])
      y += w * (C[1] + d[o + 5])
      z += w * (C[2] + d[o + 6])
    }
    // Match pose() in view.ts before intersecting the triangle, including
    // when both sleeves and both trouser legs have been shortened.
    if (this.rims >= 0)
      for (let m = this.rims; m < this.rims + 8 * RIMS; m += 8) {
        const bone = d[m + 7]
        if (!bone) break
        const over = d[m] * this.place[v] + d[m + 1] * this.place[v + 1] + d[m + 2] * this.place[v + 2] + d[m + 3]
        if (over < 0) continue
        let k = i * 4
        const end = k + 4
        while (k < end && (this.at[k] !== bone || this.by[k] <= 0)) k++
        if (k === end) continue
        rotate(d, row + bone * 8, d[m], d[m + 1], d[m + 2], C, 0)
        const cx = d[m + 4],
          cy = d[m + 5],
          cz = d[m + 6]
        const gap = (x - cx) * C[0] + (y - cy) * C[1] + (z - cz) * C[2]
        const t = Math.min(1, over / RIM_WIDTH),
          keep = 1 - t * t * (3 - 2 * t)
        x = cx + (x - cx - gap * C[0]) * keep
        y = cy + (y - cy - gap * C[1]) * keep
        z = cz + (z - cz - gap * C[2]) * keep
      }
    X[v] = x
    X[v + 1] = y
    X[v + 2] = z
    return v
  }
}
