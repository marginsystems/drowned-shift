import { SHUT, fling, key, low, proud, stroke, workLever, type Frame, type Now } from '../moves.ts'
import type { Key, Mark } from '../reach.ts'
import { clock, lay, part, touch } from './clock.ts'

export const LONG = {
  gun: [[0], [0.95, 0.075, 0.0, -0.25, 0.2, 0.5, -0.3], [2, 0.075, 0.0, -0.25, 0.2, 0.5, -0.3], [3]] as Mark[],
  shell: [
    [0, -0.12, -0.1, 0.09, 0.3, -0.3, 0],
    [0.34, -0.014, 0.101, -0.026, 0.351, -0.294, 0],
    [0.43, -0.001, 0.115, -0.036, 0.125, -0.157, 0],
    [0.62, 0.027, 0.118, -0.074],
    [0.7, 0.027, 0.118, -0.074],
    [1, -0.12, -0.1, 0.09, 0.3, -0.3, 0],
  ] as Mark[],
  go: [
    { t: 0.02, take: 'gun' },
    { t: 0.1, take: 'gun', off: [-0.01, -0.01, 0], open: 0.5 },
    { t: 0.18, take: 'gun', off: [-0.02, -0.02, 0], open: 0.85 },
    { t: 0.52, take: 'gun', off: [-0.05, -0.08, 0.05], open: 0.85 },
    { t: 1, take: 'shell' },
  ] as Key[],
  back: [
    { t: 0, take: 'shell' },
    { t: 0.24, take: 'gun', off: [-0.03, -0.045, 0.02], open: 0.85 },
    { t: 0.33, take: 'gun', off: [-0.01, -0.01, 0], open: 0.5 },
    { t: 0.42, take: 'gun' },
  ] as Key[],

  feed: [
    { t: 0, take: 'shell' },
    { t: 0.4, take: 'shell' },
    { t: 0.53, take: 'shell', off: [-0.003, -0.021, 0.011], open: 0.08 },
    { t: 0.6, take: 'shell', off: [0.001, -0.017, 0.01], open: 0.08 },
    { t: 0.68, take: 'shell', off: [-0.022, -0.06, 0.046], open: 0.54 },
    { t: 1, take: 'shell' },
  ] as Key[],
}

export function longshoreman(n: Now, f: Frame): void {
  const t = clock(n),
    solo = n.stage === 'close' && proud(n) && !n.calm

  let open = 0,
    rock = 0
  if (solo) {
    open = key(n.part, [0.1, 0], [0.3, 1], [0.38, 1], [SHUT, 0])
    fling(n, f, 1.15)
  } else if (n.stage === 'close') open = rock = key((n.part - 0.14) / 0.86, [0, 0], [0.38, 1], [0.49, 1], [0.95, 0])
  else if (n.stage === 'open') open = n.empty ? key(n.part, [0.12, 1], [0.62, 0]) : 0
  else if (t < 0) ({ open, rock } = stroke(n, 0.4, 0))
  f.hide('shell', true)
  if (t >= 0) {
    if (n.calm) low(n, f)
    else lay(f, LONG.gun, n.stage === 'each' ? 1 : t, n.own)
    if (n.stage === 'each') {
      f.hide('shell', n.part > 0.62)
      part(f, 'shell', LONG.shell, n.part)
      touch(f, n.part, 0.36, 0.42, [0.003, 0, -0.002, 0, 0.03, 0.02])
      touch(f, n.part, 0.57, 0.42, [0.006, 0, -0.007, 0.01, 0.05, 0.03])
      f.arms?.hand('left', LONG.feed, n.part)
    } else {
      part(f, 'shell', LONG.shell, 0)
      f.arms?.hand('left', n.stage === 'open' ? LONG.go : LONG.back, n.part)
    }
  }
  workLever(n, f, open, rock)
}
