import type { Now } from './moves.ts'
import type { Blow, Model } from './assemble.ts'
import type { Recoil } from './recoil.ts'

interface Cycle {
  rear: number
  home: number
  back: Blow
  forward: Blow
  bolt?: number
  staysOpen?: boolean
}

interface CycleBlows {
  fire(id: string, share: number): void
  step(n: Now, dt: number): void
  clear(): void
}

const hand = (seconds: number, back: Blow, forward: Blow): Cycle => ({
  staysOpen: true,
  rear: 0.38 * seconds,
  home: 0.95 * seconds,
  back,
  forward,
})
const CYCLE: Record<string, Cycle> = {
  lever: hand(0.4, [0.28, 0.58, 0.62], [-0.4, -0.88, -0.7]),
  sidearm: {
    bolt: 0.034,
    rear: 0.025,
    home: 0.075,
    staysOpen: true,
    back: [0.27, 1.1, -0.3],
    forward: [-0.32, -1.38, 0.4],
  },
  carbine: {
    bolt: 0.062,
    rear: 0.029,
    home: 0.1,
    staysOpen: true,
    back: [0.23, 0.46, -0.3],
    forward: [-0.29, -0.59, 0.28],
  },
  smg: { bolt: 0.06, rear: 0.022, home: 0.068, back: [0.16, 0.38, -0.46], forward: [-0.19, -0.45, 0.42] },
  lmg: { bolt: 0.075, rear: 0.033, home: 0.1, back: [0.34, 0.61, 0.55], forward: [-0.32, -0.54, -0.45] },
}

export function pullAt(id: string, eject = 0): number {
  const c = CYCLE[id]
  return c && !c.bolt ? eject - c.rear : 0
}

export function slide(model: Model, n: Now): void {
  const c = CYCLE[model.root.name]
  if (!c || n.calm || n.stage !== 'none') return
  if (!c.bolt) {
    const hammer = model.parts.get('hammer'),
      lever = model.parts.get('lever')
    if (hammer && lever && n.since >= n.cycle && n.since < n.cycle + c.rear)
      hammer.want[3] -= 0.7 * (1 - lever.want[3] / 0.95)
    return
  }
  if (n.since >= c.home) return
  const bolt = model.parts.get('bolt')
  if (!bolt) return
  if (n.since < c.rear) bolt.want[2] *= 1 - 0.42 * (1 - n.since / c.rear) ** 2
  else if (!n.jam && !(n.mag === 0 && c.staysOpen)) {
    bolt.want[2] *= 1 + 0.75 * (1 - bolt.want[2] / c.bolt)
  }
}

export function createCycle(recoil: Recoil): CycleBlows {
  let active: Cycle | undefined,
    opened = false,
    scale = 0
  function hit([z, up, roll]: Blow) {
    recoil.jolt(z * scale, up * scale, roll * scale)
  }
  return {
    clear() {
      active = undefined
    },
    fire(id, share) {
      if (active && opened) hit(active.forward)
      active = CYCLE[id]
      opened = false
      scale = share
    },
    step(n, dt) {
      if (n.calm || n.stage !== 'none') active = undefined
      while (active) {
        const after = n.since - n.cycle - (opened ? active.home : active.rear)
        if (after < 0) break
        if (dt > after) {
          recoil.step(dt - after)
          dt = after
        }
        hit(opened ? active.forward : active.back)
        if (opened || n.jam || (n.mag === 0 && active.staysOpen)) active = undefined
        opened = true
      }
      recoil.step(dt)
    },
  }
}
