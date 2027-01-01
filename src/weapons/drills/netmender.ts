import { SECOND, caught, key, low, proud, racks, slam, spent, type Cue, type Frame, type Now } from '../moves.ts'
import type { Key, Mark, P } from '../reach.ts'
import { PALM, clock, later, lay, moved, part, rackBolt, touch } from './clock.ts'

const FREED = 0.66

export const NET = {
  gunJam: [
    [0],
    [0.42, 0.035, -0.03, -0.27, 0.17, -0.24, 0.42],
    [1.06, 0.035, -0.035, -0.275, 0.15, -0.26, 0.42],
    [2],
  ] as Mark[],
  rack: [
    [0, 2.11],
    [0.42, 2.57],
    [0.86, 2.88],
    [2, 3.36],
  ] as [number, number][],

  gone: [-0.02, -0.215, 0.01] as P,
  falls: [-1.1, -0.5, 0.15] as P,
  turns: [1.2, 0, 3.5] as P,
  gun: [
    [0],
    [0.5, 0.055, -0.005, -0.27, 0.2, 0.34, -0.5],
    [0.95, 0.06, 0.03, -0.25, 0.3, 0.42, -0.76],
    [1.25, 0.058, 0.026, -0.255, 0.27, 0.36, -0.66],
    [1.55, 0.05, 0.012, -0.262, 0.2, 0.38, -0.5],
    [2, 0.052, 0.012, -0.265, 0.2, 0.3, -0.45],
    [3],
  ] as Mark[],
  gunBare: [
    [0],
    [0.5, 0.055, -0.005, -0.27, 0.2, 0.34, -0.5],
    [0.9, 0.06, 0.03, -0.25, 0.3, 0.42, -0.78],
    [1.2, 0.058, 0.026, -0.255, 0.27, 0.36, -0.66],
    [1.5, 0.05, 0.012, -0.262, 0.2, 0.38, -0.5],
    [1.9, 0.052, 0.012, -0.265, 0.2, 0.3, -0.42],
    [2.5, 0.035, -0.03, -0.27, 0.17, -0.24, 0.42],
    [3.02, 0.035, -0.035, -0.275, 0.15, -0.26, 0.42],
    [4],
  ] as Mark[],
  mag: [
    [0, 0, 0, 0],
    [0.36, 0, 0, 0],
    [0.74, 0, -0.2, 0],
    [1.08, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.16, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.46, 0, -0.205, 0],
    [1.68, 0, -0.045, 0],
    [1.84, 0, -0.04, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  magBare: [
    [0, 0, 0, 0],
    [0.32, 0, 0, 0],
    [0.62, 0, -0.2, 0],
    [0.7, -0.03, -0.23, 0.01, 0.1, 0, 0.2],
    [0.98, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.08, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.42, 0, -0.205, 0],
    [1.66, 0, -0.045, 0],
    [1.82, 0, -0.04, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 1.58, take: 'gun' },
    { t: 1.657, take: 'gun', off: [-0.009, -0.024, 0.02], open: 0.83 },
    { t: 1.893, take: 'foot', bow: [-0.045, -0.034, 0.003] },
    { t: 2.013, take: 'foot' },
    { t: 2.128, take: 'foot', off: [-0.034, -0.016, 0.006], open: 0.44 },
    { t: 2.304, take: 'gun', off: [-0.041, -0.027, -0.008], open: 0.74, bow: [-0.012, -0.028, -0.029] },
    { t: 2.455, take: 'gun' },
  ] as Key[],
  leftBare: [
    { t: 0, take: 'gun' },
    { t: 1.56, take: 'gun' },
    { t: 1.657, take: 'gun', off: [-0.009, -0.024, 0.02], open: 0.83 },
    { t: 1.893, take: 'foot', bow: [-0.045, -0.034, 0.003] },
    { t: 2.012, take: 'foot' },
    { t: 2.13, take: 'foot', off: [-0.017, -0.023, -0.015] },
    { t: 2.331, take: 'gun', off: [-0.042, -0.011, -0.019], open: 0.44, bow: [-0.033, -0.001, 0.008] },
    { t: 2.42, take: 'gun' },
  ] as Key[],
  right: [
    { t: 2.11, take: 'gun' },
    { t: 2.271, take: 'gun', off: [0.036, -0.028, 0.04], turn: [4, -9, 2], open: 0.95, bow: [-0.001, 0, -0.001] },
    { t: 2.427, take: 'bolt', off: [-0.001, 0.017, -0.016], open: 0.31, bow: [0.04, -0.007, 0.073] },
    { t: 2.57, take: 'bolt' },
    { t: 2.88, take: 'bolt' },
    { t: 2.946, take: 'bolt', off: [0.039, -0.034, 0.004], open: 0.64 },
    { t: 3.274, take: 'gun', off: [0.035, -0.006, 0.049], turn: [8, 0, 1], open: 0.97, bow: [0.055, 0.007, 0.04] },
    { t: 3.359, take: 'gun', bow: [0.005, -0.016, -0.003] },
  ] as Key[],
}

export const AGAIN = {
  gun: [...NET.gun.slice(0, -1), moved(2.58, NET.gun[5]), [3]] as Mark[],
  left: [
    ...NET.left.slice(0, 5),
    { t: 2.32, take: 'foot', off: [0, -0.055, 0.006], open: 0.3 },
    ...later(PALM, 2 + SECOND.smg),
    ...later(NET.left.slice(5), 0.52),
  ] as Key[],
  leftBare: [
    ...NET.leftBare,
    { t: 3.22, take: 'gun' },
    { t: 3.34, take: 'gun', off: NET.left[6].off, open: 0.74 },
    { t: 3.46, take: 'foot', off: NET.left[5].off, open: 0.44, bow: NET.left[6].bow },
    ...later(PALM, 3 + SECOND.smg),
    ...later(NET.leftBare.slice(5), 1.55),
  ] as Key[],
}

export const NETMENDER: readonly Cue[] = [
  { stage: 'out', at: FREED, what: 'drop', bare: true },
  { stage: 'end', at: SECOND.smg, what: 'knock', own: true },
]

export function netmender(n: Now, f: Frame): void {
  const t = clock(n),
    bare = n.empty,
    more = proud(n)
  let pull = caught(n)
  if (racks(n)) rackBolt(n, f, NET, [0, 0.004, -0.016, 0.05, 0, 0.05])
  else if (t >= 0) {
    if (n.calm) low(n, f)
    else lay(f, bare ? NET.gunBare : more ? AGAIN.gun : NET.gun, t, n.own)
    if (bare) f.arms?.toss(t, FREED, NET.falls, NET.turns, NET.gone)
    f.hide('mag', bare && t > FREED && t < 1.05)
    part(f, 'mag', bare ? NET.magBare : NET.mag, t)
    f.arms?.hand('left', bare ? (more ? AGAIN.leftBare : NET.leftBare) : more ? AGAIN.left : NET.left, t)
    if (bare) {
      f.arms?.hand('right', NET.right, t)
      pull = key(t, [2.58, 0], [2.84, 1], [2.88, 1], [2.95, 0])
    }
    touch(f, t, 0.36, 0.47, [0, -0.006, 0, -0.04, 0, -0.04])
    touch(f, t, 1.6, 0.53, [0, 0.004, 0.002, 0.02, 0, 0.03])
    touch(f, t, 1.98, bare ? 0.45 : 0.6, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
    if (bare) touch(f, t, 2.94, 0.37, [0, 0.004, -0.016, 0.05, 0, 0.05])
    if (more) touch(f, t, (bare ? 3 : 2) + SECOND.smg - 0.01, 0.4, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
  }
  spent(n, f)
  f.part('bolt', 0, 0, Math.max(slam(n, 0.068, 0.4), pull) * 0.06)
}
