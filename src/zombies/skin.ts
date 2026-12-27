// Where a shot meets what one sees. The simulation knows only capsules, so the view looks for the place on the mesh, once for each wound, when it draws it for the first time.
import type * as THREE from 'three'
import { rotate } from './motion.ts'

const FROM = 0.7, TO = 0.3, HAIR = 5, WEED = 6, C = new Float32Array(3), N = new Float32Array(6)
/** What meet() found: the place in the bind pose, and the three corners with how much of each. */
export const met = { place: new Float32Array(3), corner: new Uint32Array(3), much: new Float32Array(3), away: 0 }

/** One body: its triangles, sorted by the bone that moves most of each, so that a line needs to look at only a few of them. */
export class Skin {
  private place: Float32Array; private at: Uint8Array; private by: Float32Array; private corners: Uint32Array; private first: Uint32Array; private ball: Float32Array; private X: Float32Array; private known: Uint32Array; private pose = 0
  constructor(g: THREE.BufferGeometry, private joints: number) {
    const P = g.getAttribute('position'), A = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), kind = g.getAttribute('_part'), I = g.index, corner = (i: number) => I ? I.getX(i) : i, n = P.count, count = Math.floor((I ? I.count : n) / 3), own = new Uint8Array(count)
    this.place = new Float32Array(n * 3); this.at = new Uint8Array(n * 4); this.by = new Float32Array(n * 4); this.X = new Float32Array(n * 3); this.known = new Uint32Array(n); this.first = new Uint32Array(joints + 1); this.ball = new Float32Array(joints * 4)
    for (let i = 0; i < n; i++) { this.place[i * 3] = P.getX(i); this.place[i * 3 + 1] = P.getY(i); this.place[i * 3 + 2] = P.getZ(i); for (let k = 0; k < 4; k++) { this.at[i * 4 + k] = Math.round(A.getComponent(i, k)); this.by[i * 4 + k] = W.getComponent(i, k) } }
    const sum = new Float32Array(joints)
    for (let t = 0; t < count; t++) { // Hair and weed let a shot through.
      const p = kind ? Math.round(kind.getW(corner(t * 3))) : 0; if (p === HAIR || p === WEED) { own[t] = 255; continue }
      sum.fill(0); for (let c = 0; c < 3; c++) for (let k = 0, i = corner(t * 3 + c) * 4; k < 4; k++) sum[this.at[i + k]] += this.by[i + k]
      let best = 0; for (let j = 1; j < joints; j++) if (sum[j] > sum[best]) best = j; own[t] = best; this.first[best + 1]++
    }
    for (let j = 0; j < joints; j++) this.first[j + 1] += this.first[j]
    const fill = this.first.slice(0, joints); this.corners = new Uint32Array(this.first[joints] * 3); for (let t = 0; t < count; t++) if (own[t] !== 255) { const o = fill[own[t]]++ * 3; for (let c = 0; c < 3; c++) this.corners[o + c] = corner(t * 3 + c) }
    for (let j = 0; j < joints; j++) {
      const a = this.first[j] * 3, b = this.first[j + 1] * 3, o = j * 4; if (a === b) continue; const lo = [9, 9, 9], hi = [-9, -9, -9]
      for (let c = a; c < b; c++) for (let i = 0; i < 3; i++) { const v = this.place[this.corners[c] * 3 + i]; lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v) }
      let r = 0; for (let i = 0; i < 3; i++) this.ball[o + i] = (lo[i] + hi[i]) / 2; for (let c = a; c < b; c++) { const v = this.corners[c] * 3; r = Math.max(r, Math.hypot(this.place[v] - this.ball[o], this.place[v + 1] - this.ball[o + 1], this.place[v + 2] - this.ball[o + 2])) }
      this.ball[o + 3] = r * 1.1 + 0.05
    }
  }
  /** From here on the bones are others. */
  moved() { this.pose++ }
  /** d, row: the bones as they are drawn (see view.ts). Goes along the line from 70 cm before the place to a little behind it, and takes the first surface that faces it. */
  meet(d: Float32Array, row: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    const X = this.X, B = this.ball, K = this.corners; let near = TO, i0 = -1, u0 = 0, v0 = 0, bone = 0
    for (let j = 0; j < this.joints; j++) {
      const a = this.first[j] * 3, b = this.first[j + 1] * 3, o = row + j * 8, g = d[o + 7]; if (a === b || g <= 0) continue
      this.middle(d, row, j); const cx = C[0] - x, cy = C[1] - y, cz = C[2] - z, on = cx * dx + cy * dy + cz * dz, r = B[j * 4 + 3] * g; if (cx * cx + cy * cy + cz * cz - on * on > r * r || on + r < -FROM || on - r > near) continue
      for (let c = a; c < b; c += 3) {
        const i = this.move(d, row, K[c]), k = this.move(d, row, K[c + 1]), l = this.move(d, row, K[c + 2]), ax = X[k] - X[i], ay = X[k + 1] - X[i + 1], az = X[k + 2] - X[i + 2], bx = X[l] - X[i], by = X[l + 1] - X[i + 1], bz = X[l + 2] - X[i + 2]
        const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, e = ax * px + ay * py + az * pz; if (e < 1e-10) continue // it faces away
        const sx = x - X[i], sy = y - X[i + 1], sz = z - X[i + 2], u = (sx * px + sy * py + sz * pz) / e; if (u < 0 || u > 1) continue
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) / e; if (v < 0 || u + v > 1) continue
        const t = (bx * qx + by * qy + bz * qz) / e; if (t > -FROM && t < near) { near = t; i0 = c; u0 = u; v0 = v; bone = j }
      }
    }
    if (i0 < 0) return false
    met.much[0] = 1 - u0 - v0; met.much[1] = u0; met.much[2] = v0; met.away = near; met.place.fill(0); for (let c = 0; c < 3; c++) { met.corner[c] = K[i0 + c]; for (let i = 0; i < 3; i++) met.place[i] += met.much[c] * this.place[K[i0 + c] * 3 + i] }
    return true
  }
  /** The middle of what a bone moves, as it is now, in C. */
  middle(d: Float32Array, row: number, j: number) { const o = row + j * 8, g = d[o + 7]; rotate(d, o, this.ball[j * 4] * g, this.ball[j * 4 + 1] * g, this.ball[j * 4 + 2] * g, C, 0); for (let i = 0; i < 3; i++) C[i] += d[o + 4 + i]; return C }
  /** A way in the world, as it is in the bind pose at the place that was found. */
  back(d: Float32Array, row: number, x: number, y: number, z: number, out: Float32Array, at: number) {
    let a = 0, b = 0, c = 0
    for (let k = 0; k < 3; k++) for (let i = met.corner[k] * 4, e = i + 4; i < e; i++) { const w = this.by[i] * met.much[k]; if (w <= 0) continue; const o = row + this.at[i] * 8; N[0] = -d[o]; N[1] = -d[o + 1]; N[2] = -d[o + 2]; N[3] = d[o + 3]; rotate(N, 0, x, y, z, C, 0); a += C[0] * w; b += C[1] * w; c += C[2] * w }
    const l = Math.sqrt(a * a + b * b + c * c); if (l < 1e-4) return; out[at] = a / l; out[at + 1] = b / l; out[at + 2] = c / l
  }
  private move(d: Float32Array, row: number, i: number) {
    const v = i * 3; if (this.known[i] === this.pose) return v; this.known[i] = this.pose; const X = this.X; let x = 0, y = 0, z = 0
    for (let k = i * 4, e = k + 4; k < e; k++) { const w = this.by[k]; if (w <= 0) continue; const o = row + this.at[k] * 8, g = d[o + 7]; rotate(d, o, this.place[v] * g, this.place[v + 1] * g, this.place[v + 2] * g, C, 0); x += w * (C[0] + d[o + 4]); y += w * (C[1] + d[o + 5]); z += w * (C[2] + d[o + 6]) }
    X[v] = x; X[v + 1] = y; X[v + 2] = z; return v
  }
}
