import { CHARGE } from '../tuning.ts'
import type { SimCtx } from './context.ts'
import { Mode, type Drowned } from './drowned.ts'

const VIEW = {
  [Mode.Rise]: 'outside',
  [Mode.Approach]: 'outside',
  [Mode.Pull]: 'window',
  [Mode.Climb]: 'window',
  [Mode.Chase]: 'chase',
  [Mode.Stare]: 'chase',
  [Mode.Attack]: 'attack',
  [Mode.Stagger]: 'stagger',
  [Mode.Down]: 'stagger',
  [Mode.Up]: 'stagger',
  [Mode.Dying]: 'dying',
} as const

export interface Modes {
  enter: (z: Drowned, m: Mode) => void
  chase: (z: Drowned, fresh?: boolean) => void
  spent: (z: Drowned) => void
}

export function createModes(ctx: SimCtx): Modes {
  function spent(z: Drowned) {
    z.charging = false
    z.chargeAgain = ctx.now + CHARGE.again
    if (z.gait === 'sprint') z.gait = 'run'
  }

  function enter(z: Drowned, m: Mode) {
    if (z.charging && m !== Mode.Chase) spent(z)
    if (m !== Mode.Stagger) z.impact.stagger = false
    z.mode = m
    z.since = 0
    z.state = VIEW[m]
  }

  function chase(z: Drowned, fresh = false) {
    enter(z, Mode.Chase)
    z.wayAt = 0
    if (fresh) {
      z.markAt = ctx.now
      z.stareAt = ctx.now + 6 + ctx.random() * 14
    }
  }

  return { enter, chase, spent }
}
