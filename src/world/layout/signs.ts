import { FACE, type V3 } from './building.ts'

interface Sign {
  cell: number
  at: V3
  yaw: number
  w: number
  tall?: number
  left?: [number, number]
}
export const SIGNS: Sign[] = [
  { cell: 0, at: [-17.2, 3.45, 0.97], yaw: FACE.N, w: 1.5 },
  { cell: 1, at: [-17.2, 2.9, 1.43], yaw: FACE.S, w: 1.3 },
  { cell: 2, at: [1.97, 4.3, -2.6], yaw: FACE.W, w: 1.6 },
  { cell: 1, at: [2.46, 3.4, -2.6], yaw: FACE.E, w: 1.5 },
  { cell: 3, at: [-4.03, 2.05, 14.95], yaw: FACE.W, w: 1.1 },
  { cell: 0, at: [-3.57, 3.15, 13], yaw: FACE.E, w: 1.3 },
  { cell: 2, at: [3.6, 6.6, 5.43], yaw: FACE.S, w: 1.2 },
  { cell: 3, at: [3.6, 5.95, 4.94], yaw: FACE.N, w: 1.2 },
  { cell: 4, at: [4.4, 3.5, -16.94], yaw: FACE.S, w: 1.7 },
  { cell: 10, at: [15.1, 3.55, -16.94], yaw: FACE.S, w: 1.9 },
  { cell: 5, at: [1.98, 4.65, -12.6], yaw: FACE.W, w: 3.4 },
  { cell: 9, at: [-9.2, 4.2, 0.98], yaw: FACE.N, w: 4.6 },
  { cell: 6, at: [-12.9, 2.98, 0.97], yaw: FACE.N, w: 1.4 },
  { cell: 12, at: [-5.6, 2.98, 0.97], yaw: FACE.N, w: 1.3 },
  { cell: 7, at: [-4.02, 2.1, 5.4], yaw: FACE.W, w: 2.2 },
  { cell: 8, at: [3.2, 2.2, 5.43], yaw: FACE.S, w: 1.2 },
  { cell: 11, at: [-3.58, 2.6, 9.2], yaw: FACE.E, w: 2 },
  { cell: 13, at: [12.4, 8.4, -17.43], yaw: FACE.N, w: 6.6 },
  ...(
    [
      [-19, 0.02, 0.45, 0.8],
      [-16.3, -0.04, 0.9, 1],
      [-13.15, 0.04, 1, 0.75],
      [-10.2, -0.03, 0.6, 1],
      [-7.3, 0.03, 1, 0.9],
    ] as const
  ).map(([x, y, a, b]) => ({
    cell: 14,
    at: [x, 2.79 + y, -16.965] as V3,
    yaw: FACE.S,
    w: 2.2,
    tall: 0.64,
    left: [a, b] as [number, number],
  })),
  { cell: 15, at: [-4.75, 2.77, -16.965], yaw: FACE.S, w: 2.05, tall: 0.64 },
]
