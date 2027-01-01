import {
  SECOND,
  caught,
  glance,
  key,
  low,
  proud,
  racks,
  slam,
  spent,
  type Cue,
  type Frame,
  type Now,
} from '../moves.ts'
import type { Key, Mark, P } from '../reach.ts'
import { PALM, clock, later, lay, moved, part, rackBolt, touch } from './clock.ts'

const FREED = 0.62

const SEATS: readonly Key[] = [
  { t: 1.6, take: 'mag' },
  { t: 1.67, take: 'mag', off: [-0.019, -0.005, 0.014], open: 0.45 },
  { t: 1.83, take: 'foot', bow: [-0.028, 0.004, 0.017] },
  { t: 2.02, take: 'foot' },
  { t: 2.09, take: 'foot', off: [-0.043, -0.058, 0.012], open: 0.27 },
  { t: 2.57, take: 'gun', off: [0.008, -0.036, -0.049], open: 0.48, bow: [-0.018, -0.11, -0.041] },
  { t: 2.65, take: 'gun' },
]

export const WATCH = {
  gunJam: [
    [0],
    [0.42, 0.035, -0.05, -0.23, 0.13, -0.2, 0.4],
    [1.06, 0.035, -0.055, -0.235, 0.11, -0.22, 0.4],
    [2],
  ] as Mark[],
  rack: [
    [0, 2.08],
    [0.42, 2.57],
    [0.86, 2.88],
    [2, 3.4],
  ] as [number, number][],
  falls: [-0.12, -0.5, 0.1] as P,
  turns: [0.9, 0.4, 1.4] as P,
  gun: [
    [0],
    [0.55, 0.06, -0.015, -0.24, 0.2, 0.4, -0.5],
    [1, 0.062, 0.022, -0.235, 0.27, 0.5, -0.72],
    [1.5, 0.06, 0.016, -0.24, 0.24, 0.44, -0.62],
    [1.8, 0.056, 0.006, -0.245, 0.2, 0.4, -0.52],
    [2, 0.056, 0.006, -0.245, 0.2, 0.38, -0.5],
    [2.14, 0.056, 0.004, -0.245, 0.2, 0.37, -0.48],
    [3],
  ] as Mark[],
  gunBare: [
    [0],
    [0.5, 0.06, -0.01, -0.24, 0.22, 0.42, -0.6],
    [0.95, 0.062, 0.024, -0.235, 0.28, 0.5, -0.76],
    [1.5, 0.06, 0.016, -0.24, 0.24, 0.44, -0.62],
    [1.8, 0.056, 0.006, -0.245, 0.2, 0.4, -0.5],
    [2, 0.056, 0.004, -0.245, 0.2, 0.36, -0.44],
    [2.5, 0.035, -0.05, -0.23, 0.13, -0.2, 0.4],
    [3.02, 0.035, -0.055, -0.235, 0.11, -0.22, 0.4],
    [4],
  ] as Mark[],
  mag: [
    [0, 0, 0, 0],
    [0.74, 0, 0, 0],
    [1.02, 0, -0.115, 0.008],
    [1.24, -0.14, -0.32, 0.1, 0.3, 0, 0.35],
    [1.3, -0.14, -0.32, 0.1, 0.3, 0, 0.35],
    [1.54, 0, -0.125, 0.009],
    [1.7, 0, -0.046, 0],
    [1.86, 0, -0.041, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  magBare: [
    [0, 0, 0, 0],
    [0.62, 0, 0, 0],
    [0.63, -0.15, -0.32, 0.12, 0.3, 0, 0.4],
    [1.04, -0.15, -0.32, 0.12, 0.3, 0, 0.4],
    [1.28, -0.05, -0.19, 0.04, 0.12, 0, 0.16],
    [1.5, 0, -0.125, 0.009],
    [1.68, 0, -0.046, 0],
    [1.84, 0, -0.041, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 0.3, take: 'gun', off: [0.019, -0.05, 0.017], open: 0.93 },
    { t: 0.47, take: 'mag', off: [-0.084, -0.029, -0.072], open: 1, bow: [0.007, 0, -0.06] },
    { t: 0.69, take: 'mag', bow: [-0.004, 0, 0.002] },
    ...SEATS,
  ] as Key[],
  leftBare: [
    { t: 0, take: 'gun' },
    { t: 0.06, take: 'gun', off: [-0.025, -0.033, -0.016], open: 1 },
    { t: 0.35, take: 'gun', off: [-0.055, -0.069, 0.05], open: 0.49 },
    { t: 0.7, take: 'gun', off: [-0.14, -0.28, 0.14], open: 0.6 },
    { t: 1.08, take: 'mag' },
    ...SEATS,
  ] as Key[],
  right: [
    { t: 2.08, take: 'gun' },
    { t: 2.28, take: 'gun', off: [0.06, 0.02, 0.065], open: 1, bow: [-0.004, -0.006, -0.005] },
    { t: 2.45, take: 'bolt', off: [0.04, 0.03, -0.02], open: 0.7, bow: [0.03, 0.03, 0.03] },
    { t: 2.57, take: 'bolt' },
    { t: 2.88, take: 'bolt' },
    { t: 2.97, take: 'gun', off: [0.09, 0.05, 0.015], open: 0.84 },
    { t: 3.2, take: 'gun', off: [0.073, 0.003, 0.03], open: 1, bow: [0, -0.011, 0] },
    { t: 3.4, take: 'gun' },
  ] as Key[],
}

export const WATCH_AGAIN = {
  gun: [...WATCH.gun.slice(0, -1), moved(2.6, WATCH.gun[5]), [3]] as Mark[],
  left: [
    ...WATCH.left.slice(0, 8),
    { t: 2.27, take: 'foot', off: [0, -0.055, 0.006], open: 0.3 },
    ...later(PALM, 2 + SECOND.carbine),
    ...WATCH.left.slice(8).map((k, i) => ({ ...k, t: 2.65 + i * 0.16 })),
  ] as Key[],
  leftBare: [
    ...WATCH.leftBare,
    { t: 3.02, take: 'gun' },
    { t: 3.18, take: 'gun', off: WATCH.left[9].off, open: 0.48 },
    { t: 3.37, take: 'foot', off: WATCH.left[8].off, open: 0.44 },
    ...later(PALM, 3 + SECOND.carbine),
    ...WATCH.leftBare.slice(9).map((k, i) => ({ ...k, t: 3.65 + i * 0.16 })),
  ] as Key[],
}

export const BREAKWATER: readonly Cue[] = [
  { stage: 'out', at: FREED, what: 'drop', bare: true },
  { stage: 'end', at: SECOND.carbine, what: 'knock', own: true },
]

export function breakwater(n: Now, f: Frame): void {
  glance(n, f, 0.25)
  const t = clock(n),
    bare = n.empty,
    more = proud(n)
  let open = Math.max(slam(n, 0.1, 0.35), n.mag === 0 && n.stage !== 'end' ? 1 : 0, caught(n))
  if (racks(n)) rackBolt(n, f, WATCH, [0, 0.004, -0.016, 0.06, 0, 0.05])
  else if (t >= 0) {
    if (n.calm) low(n, f)
    else lay(f, bare ? WATCH.gunBare : more ? WATCH_AGAIN.gun : WATCH.gun, t, n.own)

    if (bare) f.arms?.toss(t, FREED, WATCH.falls, WATCH.turns)
    f.hide('mag', bare && t > FREED && t < 1.06)
    part(f, 'mag', bare ? WATCH.magBare : WATCH.mag, t)
    f.arms?.hand(
      'left',
      bare ? (more ? WATCH_AGAIN.leftBare : WATCH.leftBare) : more ? WATCH_AGAIN.left : WATCH.left,
      t,
    )

    if (bare) {
      f.arms?.hand('right', WATCH.right, t)
      open = key(t, [2.58, 1], [2.84, 1.12], [2.88, 1.12], [2.95, 0])
    }
    touch(f, t, bare ? FREED : 0.74, 0.48, [0, 0.005, 0, 0.04, 0, 0.04])
    touch(f, t, 1.62, 0.94, [0, 0.004, 0.002, 0.02, 0, 0.03])
    touch(f, t, 1.98, bare ? 0.42 : 0.48, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
    if (bare) touch(f, t, 2.94, 0.42, [0, 0.004, -0.018, 0.06, 0, 0.05])
    if (more) touch(f, t, (bare ? 3 : 2) + SECOND.carbine - 0.01, 0.48, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
  }
  spent(n, f)
  f.part('bolt', 0, 0, open * 0.062)
}
