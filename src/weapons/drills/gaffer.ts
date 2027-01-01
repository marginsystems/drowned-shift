import { SECOND, low, proud, type Frame, type Now } from '../moves.ts'
import type { Key, Mark } from '../reach.ts'
import { clock, lay, part, touch } from './clock.ts'

const RAMS: readonly Key[] = [
  { t: 0, take: 'gun' },
  { t: 0.4, take: 'gun', off: [-0.03, -0.05, 0], open: 1 },
  { t: 1.1, take: 'spear' },
  { t: 2.05, take: 'spear' },
  { t: 2.17, take: 'spear', open: 0.76 },
  { t: 2.4, take: 'spear', off: [0.03, -0.019, 0.079], open: 1, bow: [-0.03, -0.046, 0] },
]

export const GAFF = {
  gun: [
    [0],
    [0.95, 0.095, -0.03, -0.17, 0.17, 0.66, -0.12],
    [1.5, 0.095, -0.03, -0.17, 0.17, 0.66, -0.12],
    [1.92, 0.095, -0.028, -0.15, 0.15, 0.64, -0.1],
    [2.5, 0.095, -0.034, -0.165, 0.13, 0.6, -0.1],
    [4],
  ] as Mark[],
  round: [
    [1, -0.16, -0.46, 0.06, 0.6, 0.2, 0],
    [1.13, -0.16, -0.46, 0.06, 0.6, 0.2, 0],
    [1.48, 0, 0, -0.16],
    [1.6, 0, 0, -0.125],
    [1.9, 0, 0, 0],
    [4, 0, 0, 0],
  ] as Mark[],
  left: [...RAMS, { t: 3.3, take: 'gun', off: [-0.03, -0.05, 0], open: 1 }, { t: 3.8, take: 'gun' }] as Key[],

  clap: [
    ...RAMS,
    { t: 3.24, take: 'gun', off: [-0.05, -0.05, 0], open: 1 },
    { t: 3 + SECOND.harpoon, take: 'gun', open: 0.4, way: 'blow' },
    { t: 3.7, take: 'gun' },
  ] as Key[],
}

export function gaffer(n: Now, f: Frame): void {
  const at = clock(n),
    t = n.empty || at < 2 ? at : at + 1
  if (t >= 0) {
    if (n.calm) low(n, f)
    else lay(f, GAFF.gun, t, n.own)
    f.arms?.hand('left', proud(n) ? GAFF.clap : GAFF.left, t)
    part(f, 'round', GAFF.round, Math.max(1, t))
    touch(f, t, 1.88, 1, [0, 0.004, 0.018, 0.05, 0, 0.03])
    if (proud(n)) touch(f, t, 3 + SECOND.harpoon - 0.01, 0.3, [0.012, 0, 0, 0, -0.04, 0.09])
  }
  f.hide('round', n.mag === 0 && (n.stage === 'none' || (t >= 0 && t < 1.1)))
  f.part('bolt', 0, 0, n.mag === 0 ? 0 : 0.03)
}
