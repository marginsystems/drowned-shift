import * as THREE from 'three'
import type { Finger } from './finger.ts'
import { HEAP, TRIANGLE, away, type Metal } from './metal.ts'
import { THICK, type Skin } from './skin.ts'

export const PRESS = 0.0003
const FAR = 0.05

const v = new THREE.Vector3(),
  w = new THREE.Vector3()

interface Clearance {
  readonly touched: number
  around(metal: Metal): void
  pick(at: THREE.Vector3, far: number): void
  ofFinger(f: number, cup: Float32Array, first: number, tip?: boolean): number
  ofPalm(z: number, cup: THREE.Quaternion): number
}

export function createClearance(skin: Skin, finger: Finger): Clearance {
  const { balls, palm } = skin,
    fingers = [0, 1, 2, 3, 4].map(f => balls.slice(f * 3, f * 3 + 3).reduce((n, b) => n + b.length, 0)),
    seen = new Float32Array(4 * Math.max(palm.length, ...fingers)),
    last = new Int32Array(seen.length / 4)
  let { tris, heaps }: Metal = { tris: new Float32Array(0), heaps: new Float32Array(0) },
    near = new Int32Array(0),
    count = 0,
    touched = 0

  function room({ x, y, z }: THREE.Vector3, c: number, r: number, best: number): number {
    const o = c * 4
    if (seen[o + 3] - Math.hypot(x - seen[o], y - seen[o + 1], z - seen[o + 2]) - r >= best) return best

    let d = best + r + 0.006
    for (let n = -1, was = last[c]; n < count; n++) {
      const h = n < 0 ? was : near[n]
      if (h < 0 || (n >= 0 && h === was)) continue
      const hx = heaps[h] - x,
        hy = heaps[h + 1] - y,
        hz = heaps[h + 2] - z,
        wide = d + heaps[h + 3]
      if (hx * hx + hy * hy + hz * hz >= wide * wide) continue
      for (let o = heaps[h + 4], end = heaps[h + 5]; o < end; o += TRIANGLE) {
        const dx = tris[o + 9] - x,
          dy = tris[o + 10] - y,
          dz = tris[o + 11] - z,
          reaches = d + tris[o + 12]
        if (dx * dx + dy * dy + dz * dz < reaches * reaches) {
          const e = away(tris, o, x, y, z)
          if (e < d * d) {
            d = Math.sqrt(e)
            last[c] = h
          }
        }
      }
    }
    seen[o] = x
    seen[o + 1] = y
    seen[o + 2] = z
    seen[o + 3] = d
    return Math.min(best, d - r)
  }

  return {
    get touched() {
      return touched
    },

    around(metal) {
      ;({ tris, heaps } = metal)
      near = new Int32Array(heaps.length / HEAP)
    },

    pick(at, far) {
      count = 0
      seen.fill(0)
      last.fill(-1)
      for (let k = 0; k < heaps.length; k += HEAP)
        if (Math.hypot(heaps[k] - at.x, heaps[k + 1] - at.y, heaps[k + 2] - at.z) < far + heaps[k + 3])
          near[count++] = k
    },

    ofFinger(f, cup, first, tip = false) {
      finger.bend(f, cup)
      let best = FAR,
        c = 0
      for (let i = 0; i < 3; i++)
        for (let b = balls[f * 3 + i], k = 0; k < b.length; k += 4, c++) {
          if (i < first || (tip && k < b.length / 2)) continue
          const d = room(finger.carry(i, v.set(b[k], b[k + 1], b[k + 2])), c, b[k + 3] - PRESS, best)
          if (d < best) {
            best = d
            touched = i
          }
        }
      return best
    },

    ofPalm(z, cup) {
      let best = FAR
      for (let k = 0; k < palm.length; k += 4) {
        v.set(palm[k], palm[k + 1], palm[k + 2])
        w.copy(v).sub(finger.rests[0]).applyQuaternion(cup).add(finger.rests[0])
        v.lerp(w, palm[k + 3])
        v.z -= z
        best = room(v, k / 4, THICK - PRESS, best)
      }
      return best
    },
  }
}
