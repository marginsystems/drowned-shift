import { pipe, type Geo } from '../build.ts'

export const LINK = { step: 0.0265 }

export const link = (): Geo =>
  pipe(
    [
      [0, 0.016, 0],
      [0.009, 0.008, 0],
      [0.009, -0.008, 0],
      [0, -0.016, 0],
      [-0.009, -0.008, 0],
      [-0.009, 0.008, 0],
    ],
    0.0028,
    3,
    4,
    true,
  )
