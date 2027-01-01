import type { V3 } from './building.ts'
import { START } from './places.ts'

export const VIEWS: V3[] = [
  [-17, 1.6, -6.2],
  [-4.6, 1.6, -6.2],
  [-11, 1.6, -14.3],
  [-17.2, 1.5, 9.6],
  [-9.3, 1.5, 9.6],
  [-13.1, 1.5, 2.7],
  [3.9, 1.6, 14.4],
  [10.65, 1.6, 15.4],
  [20.2, 1.6, 8.6],
  [5, 1.7, -10],
  [12.4, 1.7, -1.6],
  [20.4, 1.7, -8.6],
  [-0.7, 1.6, 3.2],
  [-6, 2.2, -25],
]
export const VIEW_BOXES: [V3, V3][] = [
  [
    [-22, 0, -17],
    [2, 3.05, 1],
  ],
  [
    [-22, 0, 1.4],
    [-4, 2.75, 17.4],
  ],
  [
    [-3.6, 0, 5.2],
    [22.4, 5.8, 17.4],
  ],
  [
    [2.4, 0, -17],
    [22.4, 5.9, 5],
  ],
  [
    [-3.6, 0, 1.4],
    [2, 2.95, 5.2],
  ],
  [
    [-60, -1.2, -80],
    [60, 30, -17.4],
  ],
]
export const EYE = 1.65
interface Shot {
  id: string
  from: V3
  to: V3
  look: V3
  fov: number
  tall?: number
}
export const SHOTS: Shot[] = [
  { id: 'sea', from: [30.6, 2.3, -61.6], to: [29.4, 2.2, -59], look: [10, 7.5, 0], fov: 42 },
  { id: 'windows', from: [-19.1, 1.86, -19.98], to: [-18.3, 1.82, -19.9], look: [-3.5, 1.9, -17.2], fov: 52, tall: 62 },
  {
    id: 'floor',
    from: [START.at[0], 2.1, -4.8],
    to: [START.at[0], EYE, START.at[2]],
    look: [START.at[0], EYE, -17],
    fov: 78,
  },
]
