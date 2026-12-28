// The two stops of the action. A moving part hits the back of its track, then it brings a round forward and hits home.
// Both blows go into the same springs as the shot, never into the player's aim.
import type { Now } from './moves.ts'
import type { Blow, Model } from './rig.ts'
import type { createRecoil } from './recoil.ts'

/** Seconds from the start of a stroke, speeds at contact (m/s back, rad/s up and roll). On a hand-worked gun the
 *  stroke starts before the case leaves. On the self-loaders, bolt is its full travel in metres (docs/GUNS.md). */
interface Cycle {
  rear: number; home: number; back: Blow; forward: Blow
  bolt?: number; staysOpen?: boolean
}
const hand = (seconds: number, back: Blow, forward: Blow): Cycle => ({
  staysOpen: true, rear: 0.38 * seconds, home: 0.95 * seconds, back, forward,
})
const CYCLE: Record<string, Cycle> = {
  // The bright, broad side of the shotgun must not flash past a dark wall a second time. Keep the stroke mostly along the barrel.
  pump: hand(0.36, [0.4, -0.28, -0.56], [-0.52, 0.15, 0.56]),
  lever: hand(0.4, [0.28, 0.58, 0.62], [-0.4, -0.88, -0.7]),
  sidearm: { bolt: 0.034, rear: 0.025, home: 0.075, staysOpen: true, back: [0.2, 0.84, -0.22], forward: [-0.23, -1.06, 0.3] },
  carbine: { bolt: 0.062, rear: 0.029, home: 0.1, staysOpen: true, back: [0.23, 0.46, -0.3], forward: [-0.29, -0.59, 0.28] },
  smg: { bolt: 0.06, rear: 0.022, home: 0.068, back: [0.16, 0.38, -0.46], forward: [-0.19, -0.45, 0.42] },
  lmg: { bolt: 0.075, rear: 0.033, home: 0.1, back: [0.34, 0.61, 0.55], forward: [-0.32, -0.54, -0.45] },
}

/** The case leaves near the back of the stroke. Keep the cue, the fire rate and the timing of a queued reload. */
export function pullAt(id: string, eject = 0) {
  const c = CYCLE[id]
  return c && !c.bolt ? eject - c.rear : 0
}

/** Keep the travel in moves/drills. The slide is already opening as the case leaves. It slows against the spring,
 *  holds at the stop for a moment, then picks up speed on the way home. A caught bolt stays half open. */
export function slide(model: Model, n: Now) {
  const c = CYCLE[model.root.name]
  if (!c || n.calm || n.stage !== 'none') return
  if (!c.bolt) {
    // The hammer rides back with the bolt instead of jumping from down to cocked on the very first movement.
    const hammer = model.parts.get('hammer'), lever = model.parts.get('lever')
    if (hammer && lever && n.since >= n.cycle && n.since < n.cycle + c.rear) hammer.want[3] -= 0.7 * (1 - lever.want[3] / 0.95)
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

/** Split a frame at each stop, including a slow frame which spans both. Pausing, drawing twice or switching guns
 *  never delivers the same blow twice. */
export function createCycle(recoil: ReturnType<typeof createRecoil>) {
  let active: Cycle | undefined, opened = false, scale = 0
  function hit([z, up, roll]: Blow) { recoil.jolt(z * scale, up * scale, roll * scale) }
  return {
    clear() { active = undefined },
    fire(id: string, share: number) {
      // At 840 rpm the bolt can seat and the next shot leave between the same two pictures.
      if (active && opened) hit(active.forward)
      active = CYCLE[id]; opened = false; scale = share
    },
    step(n: Now, dt: number) {
      if (n.calm || n.stage !== 'none') active = undefined
      while (active) {
        const after = n.since - n.cycle - (opened ? active.home : active.rear)
        if (after < 0) break
        if (dt > after) { recoil.step(dt - after); dt = after }
        hit(opened ? active.forward : active.back)
        if (opened || n.jam || n.mag === 0 && active.staysOpen) active = undefined
        opened = true
      }
      recoil.step(dt)
    },
  }
}
