import { SECOND, caught, key, low, proud, racks, slam, spent, type Frame, type Now } from '../moves.ts'
import type { Key, Mark } from '../reach.ts'
import { clock, lay, part, rackBolt, touch } from './clock.ts'

const TILTS: readonly Mark[] = [
  [0],
  [0.34, 0.085, -0.055, -0.29, 0.3, 0.55, -0.32],
  [0.8, 0.085, -0.06, -0.285, 0.3, 0.57, -0.36],
  [1.25, 0.085, -0.045, -0.28, 0.32, 0.55, -0.4],
  [1.66, 0.085, -0.055, -0.29, 0.3, 0.55, -0.32],
  [2, 0.085, -0.06, -0.29, 0.28, 0.5, -0.28],
]

const LOAD: readonly Key[] = [
  { t: 0, take: 'gun' },
  { t: 0.063, take: 'gun', off: [-0.008, -0.042, -0.026], open: 1, bow: [-0.001, -0.018, -0.079] },
  { t: 0.2, take: 'gun', off: [-0.146, -0.01, 0.101], open: 1, bow: [-0.014, -0.133, -0.032] },
  { t: 0.303, take: 'cover', off: [-0.013, 0.093, -0.029], open: 1, bow: [-0.074, 0.038, -0.022] },
  { t: 0.37, take: 'cover' },
  { t: 0.58, take: 'cover' },
  { t: 0.615, take: 'cover', off: [-0.003, 0.025, -0.006], open: 0.15, bow: [-0.002, -0.002, -0.009] },
  { t: 0.65, take: 'cover', off: [-0.025, 0.088, -0.046], open: 0.82, bow: [0.015, -0.043, 0.006] },
  { t: 0.696, take: 'cover', off: [-0.168, 0.014, -0.011], open: 1, bow: [0.022, -0.064, 0.04] },
  { t: 0.789, take: 'box', off: [-0.071, -0.077, -0.033], open: 0.86, bow: [-0.053, 0, 0] },
  { t: 0.84, take: 'box', off: [0.052, -0.036, -0.011], open: 0.16, bow: [-0.035, 0.02, -0.009] },
  { t: 0.87, take: 'box' },
  { t: 1.61, take: 'box' },
  { t: 1.65, take: 'box', off: [-0.009, -0.054, 0.003], open: 0.71, bow: [0.017, -0.005, -0.022] },
  { t: 1.68, take: 'box', off: [-0.05, -0.061, -0.011], open: 1, bow: [-0.015, -0.04, 0.015] },
  { t: 1.796, take: 'cover', off: [-0.065, 0.1, 0.03], open: 0.95, bow: [-0.16, -0.012, 0.018] },
  { t: 1.87, take: 'cover' },
  { t: 2, take: 'cover' },
]

export const HORN = {
  gunJam: [
    [0],
    [0.42, 0.035, -0.055, -0.26, 0.12, -0.2, 0.4],
    [1.06, 0.035, -0.06, -0.265, 0.1, -0.22, 0.4],
    [2],
  ] as Mark[],
  rack: [
    [0, 2.06],
    [0.42, 2.57],
    [0.86, 2.88],
    [2, 3.4],
  ] as [number, number][],
  gun: [...TILTS, [3]] as Mark[],
  gunBare: [
    ...TILTS,
    [2.5, 0.035, -0.055, -0.26, 0.12, -0.2, 0.4],
    [3.02, 0.035, -0.06, -0.265, 0.1, -0.22, 0.4],
    [4],
  ] as Mark[],

  lid: [
    [0],
    [0.37, 0, 0, 0, 0],
    [0.47, 0, 0, 0, 0.35],
    [0.58, 0, 0, 0, 0.95],
    [0.64, 0, 0, 0, 0.93],
    [1.87, 0, 0, 0, 0.93],
    [1.93, 0, 0, 0, 0.6],
    [1.99, 0, 0, 0, 0],
    [4, 0, 0, 0, 0],
  ] as Mark[],
  box: [
    [0, 0, 0, 0],
    [0.87, 0, 0, 0],
    [1, -0.075, -0.03, 0.01, 0, 0, 0.1],
    [1.15, -0.19, -0.34, 0.09, 0.2, 0, 0.4],
    [1.19, -0.19, -0.34, 0.09, 0.2, 0, 0.4],
    [1.42, -0.075, -0.05, 0.015, 0, 0, 0.1],
    [1.54, -0.035, 0, 0, 0, 0, 0.03],
    [1.61, 0, 0, 0],
    [4, 0, 0, 0],
  ] as Mark[],
  left: [
    ...LOAD,
    { t: 2.075, take: 'cover', off: [-0.004, 0.087, -0.051], open: 0.77, bow: [0, 0.04, 0.025] },
    { t: 2.217, take: 'gun', off: [-0.139, -0.045, 0.063], open: 0.62, bow: [0.008, 0.026, 0.036] },
    { t: 2.388, take: 'gun', off: [-0.006, -0.156, 0.017], open: 1, bow: [-0.17, 0.085, 0.009] },
    { t: 2.48, take: 'gun' },
  ] as Key[],

  leftBare: [
    ...LOAD,
    { t: 2.18, take: 'cover', off: [-0.004, 0.087, -0.051], open: 0.77, bow: [-0.0063, 0.067, 0] },
    { t: 2.51, take: 'gun', off: [-0.143, -0.046, 0.063], open: 0.62, bow: [0, 0.026, 0.036] },
    { t: 2.92, take: 'gun', off: [-0.006, -0.156, 0.017], open: 1, bow: [-0.17, 0.085, 0.009] },
    { t: 3.06, take: 'gun' },
  ] as Key[],
  right: [
    { t: 2.06, take: 'gun' },
    { t: 2.13, take: 'gun', off: [0.015, -0.006, 0.006], open: 0.6 },
    { t: 2.29, take: 'gun', off: [0.079, -0.038, 0.006], open: 1, bow: [0.019, -0.012, -0.03] },
    { t: 2.48, take: 'bolt', off: [0.042, 0.01, 0.004], open: 0.93, bow: [0.05, 0.05, 0.05] },
    { t: 2.57, take: 'bolt' },
    { t: 2.88, take: 'bolt' },
    { t: 2.99, take: 'gun', off: [0.115, 0.068, -0.014], open: 1, bow: [0.009, 0.045, -0.065] },
    { t: 3.296, take: 'gun', off: [0.036, 0.008, 0.023], open: 1, bow: [0.029, -0.066, 0.016] },
    { t: 3.4, take: 'gun' },
  ] as Key[],
}

export const HORN_AGAIN = {
  left: [
    ...HORN.left.slice(0, -1),
    { t: 2 + SECOND.lmg, take: 'gun', open: 0.4, way: 'blow' },
    { t: 2.7, take: 'gun' },
  ] as Key[],
  leftBare: [
    ...HORN.leftBare.slice(0, -1),
    { t: 3.02, take: 'gun' },
    { t: 3.12, take: 'gun', off: [-0.006, -0.036, 0.004], open: 0.9 },
    { t: 3.32, take: 'gun', off: [-0.006, -0.11, 0.012], open: 1 },
    { t: 3 + SECOND.lmg, take: 'gun', open: 0.4, way: 'blow' },
    { t: 3.7, take: 'gun' },
  ] as Key[],
}

export function foghorn(n: Now, f: Frame): void {
  const t = clock(n),
    bare = n.empty,
    more = proud(n)
  let pull = caught(n)
  if (racks(n)) rackBolt(n, f, HORN, [0, 0.004, -0.014, 0.05, 0, 0.04])
  else if (t >= 0) {
    if (n.calm) low(n, f)
    else lay(f, bare ? HORN.gunBare : HORN.gun, t, n.own)
    if (!n.calm) part(f, 'cover', HORN.lid, t)
    part(f, 'mag', HORN.box, t)
    f.arms?.hand('left', (more ? HORN_AGAIN : HORN)[bare ? 'leftBare' : 'left'], t)
    if (bare) {
      f.arms?.hand('right', HORN.right, t)
      pull = Math.max(pull, key(t, [2.58, 0], [2.84, 1], [2.88, 1], [2.95, 0]))
    }

    touch(f, t, 0.57, 1.55, [0, -0.003, 0.006, 0.03, 0, 0.02])
    touch(f, t, 0.88, 1.55, [0.004, 0.006, 0, 0.02, 0, 0.05])
    touch(f, t, 1.6, 1.55, [0.008, 0.003, 0, 0.01, 0.01, 0.05])
    touch(f, t, 1.985, bare ? 0.55 : 1.3, [0, -0.012, 0.003, -0.05, 0, 0.02])
    if (bare) touch(f, t, 2.94, 0.55, [0, 0.004, -0.014, 0.05, 0, 0.04])
    if (more) touch(f, t, (bare ? 3 : 2) + SECOND.lmg - 0.01, 1.3, [0, -0.01, 0.003, -0.05, 0, 0.02])
  }

  spent(n, f)
  if (bare && t > 0 && t < 1.17) f.hide('ammo', true)
  f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.4), pull) * 0.075)
  if (n.stage === 'none' && n.since < 0.12 && !n.calm)
    f.part('mag', 0, slam(n, 0.1) * 0.003, 0, 0, 0, slam(n, 0.1) * 0.02)
}
