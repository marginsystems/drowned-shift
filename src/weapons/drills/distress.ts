import { SNAPS, low, proud, type Frame, type Now } from '../moves.ts'
import type { Key, Mark, P } from '../reach.ts'
import { clock, lay, part, touch } from './clock.ts'

const TIPPED: readonly Mark[] = [
  [0],
  [0.4, 0.05, -0.06, -0.24, 0.45, 0.35, 0.35],
  [1.4, 0.05, -0.062, -0.24, 0.44, 0.35, 0.33],
  [2, 0.05, -0.066, -0.238, 0.42, 0.34, 0.32],
  [3.02, 0.05, -0.066, -0.238, 0.42, 0.34, 0.32],
]
const OPENS: readonly Mark[] = [
  [0, 0, 0, 0, 0],
  [0.08, 0, 0, 0, 0],
  [0.36, 0, 0, 0, -1.02],
  [0.46, 0, 0, 0, -0.95],
]
const FETCH: readonly Key[] = [
  { t: 0, take: 'gun' },
  { t: 0.173, take: 'gun', off: [-0.051, -0.048, -0.006], open: 0.27, bow: [-0.002, 0.023, -0.055] },
  { t: 0.422, take: 'gun', off: [-0.168, -0.265, 0.096], open: 0.25, bow: [0.038, -0.047, -0.004] },
  { t: 0.66, take: 'shell' },
  { t: 1.5, take: 'shell' },
]

export const CALL = {
  out: 0.44,
  flies: [-0.25, 1.75, 0.35] as P,
  turns: [-9, 0, 2] as P,
  gun: [...TIPPED, [3.36, 0.06, -0.085, -0.21, 0.24, 0.24, 0.16], [4]] as Mark[],

  flick: [
    ...TIPPED,
    [3.24, 0.055, -0.09, -0.225, 0.08, 0.3, 0.4],
    [3.45, 0.06, -0.05, -0.23, 0.5, 0.25, 0.05],
    [4],
  ] as Mark[],
  barrel: [...OPENS, [3.16, 0, 0, 0, -0.95], [3.38, 0, 0, 0, 0], [4, 0, 0, 0, 0]] as Mark[],
  barrelFlick: [...OPENS, [3.27, 0, 0, 0, -0.95], [3 + SNAPS, 0, 0, 0, 0], [4, 0, 0, 0, 0]] as Mark[],

  shell: [
    [0, 0, 0, 0],
    [0.36, 0, 0, 0],
    [0.5, 0, 0, 0.09],
    [0.54, -0.2, -0.27, 0.02, 0.5, 0.3, 0],
    [0.66, -0.2, -0.27, 0.02, 0.5, 0.3, 0],
    [1.1, -0.05, 0, 0.1, 0.15, 0.1, 0],
    [1.42, 0, 0, 0.082],
    [1.68, 0, 0, 0.034],
    [1.94, 0, 0, 0],
    [4, 0, 0, 0],
  ] as Mark[],
  left: [
    ...FETCH,
    { t: 1.698, take: 'shell', off: [-0.029, 0.016, -0.015], open: 1, bow: [0.005, 0.012, 0.069] },
    { t: 2, take: 'barrel', off: [-0.124, 0.075, 0.058], open: 0.6, bow: [-0.037, -0.022, -0.058] },
    { t: 3, take: 'barrel', off: [-0.124, 0.075, 0.058], open: 0.6 },
    { t: 3.118, take: 'barrel', off: [-0.035, -0.016, 0.006], open: 1, bow: [-0.08, -0.049, -0.007] },
    { t: 3.16, take: 'barrel' },
    { t: 3.39, take: 'barrel' },
    { t: 3.5, take: 'barrel', off: [-0.05, -0.03, 0.01], open: 0.8 },
    { t: 3.7, take: 'gun', off: [-0.055, -0.04, 0], open: 0.7 },
    { t: 3.86, take: 'gun' },
  ] as Key[],

  away: [
    ...FETCH,
    { t: 1.7, take: 'shell', off: [-0.012, 0.034, 0.024], open: 0.7 },
    { t: 2, take: 'shell', off: [-0.03, 0.055, 0.04], open: 0.7 },
    { t: 3, take: 'shell', off: [-0.03, 0.055, 0.04], open: 0.7 },
    { t: 3.14, take: 'shell', off: [-0.09, 0.06, 0.05], open: 0.8 },
    { t: 3.45, take: 'gun', off: [-0.12, -0.05, 0.02], open: 0.9, bow: [-0.05, 0, 0] },
    { t: 3.7, take: 'gun', off: [-0.055, -0.04, 0], open: 0.6 },
    { t: 3.84, take: 'gun' },
  ] as Key[],
}

export function distress(n: Now, f: Frame): void {
  const t = clock(n),
    more = proud(n)
  if (t >= 0) {
    if (n.calm) low(n, f)
    else lay(f, more ? CALL.flick : CALL.gun, t, n.own)
    part(f, 'barrel', more ? CALL.barrelFlick : CALL.barrel, t)
    part(f, 'shell', CALL.shell, t)
    f.arms?.hand('left', more ? CALL.away : CALL.left, t)
    if (!n.calm) f.arms?.toss(t, CALL.out, CALL.flies, CALL.turns)

    touch(f, t, 0.35, 0.55, [0, -0.008, 0.004, -0.05, 0, 0.02])
    touch(f, t, 1.93, 0.31, [0, -0.004, 0, -0.02, 0, 0])
    touch(f, t, more ? 2.99 + SNAPS : 3.37, 0.59, [0, 0.008, 0.004, 0.06, 0, -0.03])
  }
  f.hide('shell', (n.mag === 0 && n.stage === 'none') || (t >= CALL.out && t < 0.66))
  f.part('hammer', 0, 0, 0, n.since < 0.25 || n.mag === 0 ? -0.6 : 0)
}
