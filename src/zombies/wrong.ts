// What is broken in each of them. A clip walks like a tired man; these turns, laid over it, make a dead one of him.
// Body axes: x forward is a bow, +y turns to its left, +z leans to its right. All for one side, the others are mirrored.
import { B } from './motion.ts'

type Turns = [bone: number, x: number, y: number, z: number][]
/** arms: which reach out (1 the near one, 2 the other), how high and how far to the side, as shares of its height. */
export interface Wrong {
  turns: Turns
  arms: { arm: 1 | 2; high: number; out: number; far: number }[]
}
export const WRONGS: Wrong[] = [
  // The neck is broken: the head lies on the shoulder, and that shoulder hangs.
  {
    turns: [
      [B.spine2, 0.12, 0.1, -0.12],
      [B.neck, 0.12, 0, 0.5],
      [B.head, 0.05, -0.15, 0.55],
      [B.clavR, 0, 0, 0.34],
      [B.armR, 0.1, 0, 0.1],
      [B.thighL, 0, -0.3, 0],
    ],
    arms: [],
  },
  // One arm leads, the rest of it is dragged along behind.
  {
    turns: [
      [B.spine1, 0.1, 0.16, 0],
      [B.spine2, 0.12, 0.2, 0.1],
      [B.spine3, 0.05, 0.2, 0.1],
      [B.neck, 0, -0.25, 0.1],
      [B.head, 0.1, -0.2, 0.32],
      [B.clavL, 0, 0, -0.36],
      [B.armL, 0.35, 0, -0.05],
      [B.thighL, 0, -0.35, 0],
    ],
    arms: [{ arm: 2, high: 0.8, out: 0.04, far: 0.34 }],
  },
  // Bent over, it looks up from under its brow and its hands hang to its knees.
  {
    turns: [
      [B.spine1, 0.32, 0, 0.05],
      [B.spine2, 0.3, 0.06, 0.05],
      [B.spine3, 0.24, 0, 0],
      [B.neck, -0.36, 0, 0.1],
      [B.head, -0.34, 0, 0.18],
      [B.clavL, 0, -0.25, -0.18],
      [B.clavR, 0, 0.25, 0.1],
      [B.armL, -0.85, 0, 0.05],
      [B.armR, -0.8, 0, 0],
      [B.thighR, 0, 0.25, 0],
    ],
    arms: [],
  },
  // It walks half turned away, and only the face looks where it goes.
  {
    turns: [
      [B.spine1, 0.05, 0.3, 0.08],
      [B.spine2, 0.08, 0.32, 0.1],
      [B.spine3, 0, 0.24, 0.06],
      [B.neck, 0, -0.42, -0.16],
      [B.head, 0.08, -0.36, -0.22],
      [B.armL, 0.4, 0, -0.12],
      [B.clavR, 0, 0, 0.2],
      [B.thighR, 0, 0.4, 0],
    ],
    arms: [{ arm: 2, high: 0.62, out: 0.08, far: 0.2 }],
  },
  // The back has given way: the chest leads and the head hangs behind it, mouth to the ceiling.
  {
    turns: [
      [B.spine1, -0.14, 0, 0.1],
      [B.spine2, -0.2, 0.08, 0.1],
      [B.spine3, -0.16, 0, 0.06],
      [B.neck, -0.34, 0, 0.2],
      [B.head, -0.24, 0.1, 0.26],
      [B.clavL, 0, -0.3, -0.2],
      [B.clavR, 0, 0.3, 0.26],
      [B.armL, 0.3, 0, 0.08],
      [B.armR, 0.34, 0, -0.08],
      [B.thighL, 0, -0.25, 0],
    ],
    arms: [],
  },
  // Both arms out, one much higher than the other.
  {
    turns: [
      [B.spine1, 0.14, 0, -0.08],
      [B.spine2, 0.14, -0.1, -0.12],
      [B.neck, -0.08, 0, 0.22],
      [B.head, 0, 0.12, 0.34],
      [B.clavR, 0, 0, 0.2],
      [B.thighR, 0, 0.3, 0],
    ],
    arms: [
      { arm: 1, high: 0.86, out: 0.03, far: 0.36 },
      { arm: 2, high: 0.6, out: 0.07, far: 0.26 },
    ],
  },
]
const other = (b: number) =>
  b >= B.thighR
    ? b - B.thighR + B.thighL
    : b >= B.thighL
      ? b - B.thighL + B.thighR
      : b >= B.clavR
        ? b - B.clavR + B.clavL
        : b >= B.clavL
          ? b - B.clavL + B.clavR
          : b
/** Adds the turns to the layer, k of them, mirrored or not. */
export function twist(w: Wrong, mirror: boolean, k: number, layer: Float32Array) {
  for (let i = 0; i < w.turns.length; i++) {
    const t = w.turns[i],
      v = (mirror ? other(t[0]) : t[0]) * 3
    layer[v] += t[1] * k
    layer[v + 1] += (mirror ? -t[2] : t[2]) * k
    layer[v + 2] += (mirror ? -t[3] : t[3]) * k
  }
}
