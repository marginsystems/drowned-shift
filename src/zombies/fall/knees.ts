import { P } from '../points.ts'
import { THIGHS } from './body.ts'
import { frame } from './frame.ts'

const KNEE = { most: 0.022, keep: 0.7 }

const Q = new Float32Array(4)

function push(x: Float32Array, o: Float32Array, k: number, dx: number, dy: number, dz: number) {
  const n = KNEE.keep
  x[k] += dx
  x[k + 1] += dy
  x[k + 2] += dz
  o[k] += dx * n
  o[k + 1] += dy * n
  o[k + 2] += dz * n
}

export function bends(x: Float32Array, o: Float32Array, detached: number, hips: Float32Array): void {
  frame(x, P.thighL, P.thighR, -1, P.chest, Q, hips)
  const fx = hips[6],
    fy = hips[7],
    fz = hips[8]
  for (let i = 0; i < 2; i++) {
    const thigh = THIGHS[i],
      a = thigh * 3,
      k = a + 3,
      e = a + 6,
      looseKnee = detached & (1 << (thigh + 1)),
      looseAnkle = detached & (1 << (thigh + 2))
    let d =
      (x[k] - (x[a] + x[e]) / 2) * fx +
      (x[k + 1] - (x[a + 1] + x[e + 1]) / 2) * fy +
      (x[k + 2] - (x[a + 2] + x[e + 2]) / 2) * fz
    if (d < 0.015) {
      d = Math.min(KNEE.most, (0.015 - d) * 0.3)
      const px = fx * d,
        py = fy * d,
        pz = fz * d
      if (!looseAnkle || looseKnee) push(x, o, k, px, py, pz)
      if (!looseAnkle) push(x, o, a, -px * 0.4, -py * 0.4, -pz * 0.4)
      push(x, o, e, -px, -py, -pz)
    }
    if (looseKnee) continue
    d = (x[k] - x[a]) * fx + (x[k + 1] - x[a + 1]) * fy + (x[k + 2] - x[a + 2]) * fz
    if (d < -0.2) {
      d = Math.min(KNEE.most, (-0.2 - d) * 0.25)
      const px = fx * d,
        py = fy * d,
        pz = fz * d
      push(x, o, k, px, py, pz)
      push(x, o, 0, -px * 0.3, -py * 0.3, -pz * 0.3)
    }
  }
}
