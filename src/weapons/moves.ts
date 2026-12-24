// What the hands and the parts of each gun do: firing, working the action, reloading. Driven by the state of action.ts, so the picture
// can never say anything else than the numbers do. Each function writes how far a part is from its rest; the caller eases towards it.
import type { Pose } from './rig.ts'
import { smooth } from '../player/spring.ts'

export interface Now {
  /** Where in the reload, and 0..1 through that stage. */
  stage: string; part: number; empty: boolean
  /** Seconds since the last shot, and rounds in the gun. */
  since: number; mag: number; interval: number; cycle: number
}
/** Position then rotation of a part, from its rest. */
export type Offset = [number, number, number, number, number, number]
/** `part` adds up within one frame: the hand can let go of a magazine and reach for the bolt at once. */
export interface Frame { gun: Pose; part(name: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number): void; hide(name: string, on: boolean): void }

/** Through points in time, soft at each: key(t, [0, 0], [0.4, 1], [1, 0]). */
export function key(t: number, ...at: [number, number][]): number {
  if (t <= at[0][0]) return at[0][1]
  for (let i = 1; i < at.length; i++) if (t <= at[i][0]) { const [a, x] = at[i - 1], [b, y] = at[i]; return x + (y - x) * smooth((t - a) / (b - a)) }
  return at[at.length - 1][1]
}
/** There and back within the first `long` seconds after a shot. */
const slam = (n: Now, long: number, open = 0.3) => n.since >= long ? 0 : n.since < long * open ? 1 : 1 - (n.since - long * open) / (long * (1 - open))

/** Tips the whole gun for a reload: how far, over the stages. */
function tip(n: Now, f: Frame, to: Partial<Pose>) {
  const k = n.stage === 'out' || n.stage === 'open' ? key(n.part, [0, 0], [0.6, 1]) : n.stage === 'end' || n.stage === 'close' ? key(n.part, [0, 1], [0.25, 1], [1, 0]) : n.stage === 'none' ? 0 : 1
  for (const c in to) f.gun[c as keyof Pose] += to[c as keyof Pose]! * k
}

/** A magazine that is pulled out by the left hand and pushed in again. `home` is where the left hand rests, `at` the magazine. */
function magazine(n: Now, f: Frame, hand: [number, number, number], pull: [number, number, number]) {
  let gone = 0, reach = 0
  if (n.stage === 'out') { reach = key(n.part, [0, 0], [0.42, 1]); gone = key(n.part, [0.46, 0], [1, 1]) }
  else if (n.stage === 'in') { reach = 1; gone = key(n.part, [0.1, 1], [0.8, 0.1], [0.9, 0.1], [1, 0]) }
  else if (n.stage === 'rack') reach = key(n.part, [0, 1], [0.3, 0])
  else if (n.stage === 'end') reach = n.empty ? 0 : key(n.part, [0.1, 1], [0.8, 0])
  f.part('mag', pull[0] * gone, pull[1] * gone, pull[2] * gone, gone * 0.25)
  f.part('left', hand[0] * reach + pull[0] * gone, hand[1] * reach + pull[1] * gone, hand[2] * reach + pull[2] * gone, 0, 0, reach * -0.15)
  return reach
}
/** Rounds put in one at a time by the left hand. */
function rounds(n: Now, f: Frame, gate: [number, number, number]) {
  let away = 0, low = 0
  if (n.stage === 'open') { away = key(n.part, [0.1, 0], [1, 1]); low = away }
  else if (n.stage === 'each') { away = 1; low = key(n.part, [0, 1], [0.5, 0.06], [0.62, 0.06], [0.82, 0], [1, 0.85]) }
  else if (n.stage === 'close') { away = key(n.part, [0, 1], [0.55, 0]); low = key(n.part, [0, 1], [0.5, 0]) }
  const x = gate[0] - low * 0.05, y = gate[1] - low * 0.15, z = gate[2] + low * 0.05
  f.part('left', x * away, y * away, z * away, away * 0.2, 0, away * -0.5)
  f.hide('shell', !(n.stage === 'open' && n.part > 0.5 || n.stage === 'each' && n.part < 0.84))
  f.part('shell', -low * 0.05, -low * 0.15, low * 0.05)
}

export const MOVES: Record<string, (n: Now, f: Frame) => void> = {
  sidearm(n, f) {
    tip(n, f, { rz: 0.42, rx: 0.24, y: 0.035, x: -0.035 }); magazine(n, f, [0, -0.045, 0.02], [0, -0.24, 0.06])
    const pull = n.stage === 'rack' ? key(n.part, [0.1, 1], [0.35, 1.25], [0.5, 1.25], [0.62, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.075, 0.45), n.mag === 0 && n.stage !== 'end' ? 1 : 0, pull) * (n.stage === 'end' ? 0 : 1) * 0.034)
    if (n.stage === 'rack') { const k = key(n.part, [0, 0], [0.3, 1], [0.7, 1], [1, 0]); f.part('left', 0.01 * k, 0.12 * k, 0.02 * k + pull * 0.03) }
  },
  pump(n, f) {
    tip(n, f, { rz: 0.5, rx: 0.2, y: 0.05, x: -0.05, z: 0.02 }); rounds(n, f, [-0.005, 0.0, 0.29])
    // Back hard, forward softer. The gun rocks with it.
    const t = n.stage === 'close' ? n.part * 0.9 + 0.1 : n.since < 1.2 && n.stage === 'none' ? (n.since - n.cycle) / 0.36 : 2, k = key(t, [0, 0], [0.36, 1], [0.48, 1], [0.95, 0])
    f.part('pump', 0, 0, 0.088 * k); if (n.stage === 'none' || n.stage === 'close') f.part('left', 0, 0, 0.088 * k)
    f.gun.rx += k * 0.07; f.gun.rz += k * -0.06; f.gun.z += k * 0.014; f.gun.y -= k * 0.006
  },
  carbine(n, f) {
    tip(n, f, { rz: 0.46, rx: 0.2, y: 0.045, x: -0.04, z: 0.02 }); magazine(n, f, [0, -0.09, 0.2], [0, -0.24, 0.02])
    const pull = n.stage === 'rack' ? key(n.part, [0.2, 0], [0.5, 1], [0.6, 1], [0.7, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.35), pull) * 0.062)
    if (n.stage === 'rack') { const k = key(n.part, [0, 0], [0.22, 1], [0.74, 1], [1, 0]); f.part('left', -0.02 * k, 0.03 * k, 0.24 * k + pull * 0.05); f.gun.rz += -0.75 * k }
  },
  smg(n, f) {
    tip(n, f, { rz: 0.36, rx: 0.22, y: 0.04, x: -0.03 }); magazine(n, f, [0, -0.17, 0.13], [0, -0.26, 0.03])
    const pull = n.stage === 'rack' ? key(n.part, [0.2, 0], [0.5, 1], [0.6, 1], [0.7, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.068, 0.4), pull) * 0.06)
    if (n.stage === 'rack') { const k = key(n.part, [0, 0], [0.22, 1], [0.74, 1], [1, 0]); f.part('left', 0.0, 0.05 * k, 0.18 * k + pull * 0.05); f.gun.rz += -0.6 * k }
  },
  lever(n, f) {
    tip(n, f, { rz: -0.42, rx: 0.16, y: 0.05, x: -0.06, z: 0.02 }); rounds(n, f, [0.03, 0.03, 0.22])
    const t = n.stage === 'close' ? n.part : n.since < 1.2 && n.stage === 'none' ? (n.since - n.cycle) / 0.4 : 2, k = key(t, [0, 0], [0.4, 1], [0.5, 1], [0.95, 0])
    f.part('lever', 0, 0, 0, 0.95 * k); f.part('right', 0, -0.045 * k, -0.045 * k, 0.4 * k); f.part('hammer', 0, 0, 0, n.since < n.cycle ? -0.7 : k * 0.2)
    f.gun.rx += k * 0.13; f.gun.rz += k * 0.1; f.gun.y -= k * 0.012; f.gun.z += k * 0.02
  },
  lmg(n, f) {
    tip(n, f, { rz: 0.3, rx: 0.16, ry: -0.12, y: 0.05, x: -0.05, z: 0.03 })
    const open = n.stage === 'out' ? key(n.part, [0.15, 0], [0.4, 1]) : n.stage === 'in' ? 1 : n.stage === 'rack' ? 0 : n.stage === 'end' && !n.empty ? key(n.part, [0.1, 1], [0.3, 0]) : 0
    let gone = 0, reach = 0
    if (n.stage === 'out') { reach = key(n.part, [0.4, 0], [0.62, 1]); gone = key(n.part, [0.66, 0], [1, 1]) } else if (n.stage === 'in') { reach = key(n.part, [0, 1], [0.6, 1], [0.8, 1]); gone = key(n.part, [0.15, 1], [0.6, 0.06], [0.7, 0]) } else if (n.stage === 'rack') reach = key(n.part, [0, 1], [0.4, 0]); else if (n.stage === 'end') reach = n.empty ? 0 : key(n.part, [0.3, 1], [0.9, 0])
    const lid = n.stage === 'out' ? key(n.part, [0, 0], [0.14, 1], [0.38, 1], [0.6, 0]) : n.stage === 'in' ? key(n.part, [0.72, 0], [0.9, 1]) : n.stage === 'rack' ? key(n.part, [0, 1], [0.3, 0]) : n.stage === 'end' && !n.empty ? key(n.part, [0, 1], [0.32, 1], [0.6, 0]) : 0
    f.part('cover', 0, 0, 0, 1.15 * open); f.part('mag', -0.14 * gone, -0.26 * gone, 0.06 * gone, 0, 0, 0.4 * gone)
    f.part('left', -0.03 * reach - 0.14 * gone + 0.01 * lid, -0.05 * reach - 0.26 * gone + 0.18 * lid, 0.2 * reach + 0.06 * gone + 0.1 * lid)
    const pull = n.stage === 'rack' ? key(n.part, [0.25, 0], [0.5, 1], [0.6, 1], [0.7, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.4), pull) * 0.075)
    if (n.stage === 'rack') { const k = key(n.part, [0, 0], [0.22, 1], [0.72, 1], [1, 0]); f.part('right', 0.035 * k, 0.055 * k, -0.1 * k + pull * 0.075) }
    if (n.stage === 'none' && n.since < 0.12) f.part('mag', 0, slam(n, 0.1) * 0.003, 0, 0, 0, slam(n, 0.1) * 0.02)
  },
  harpoon(n, f) {
    tip(n, f, { rx: 0.34, ry: 0.32, y: 0.03, x: -0.05, z: 0.05 })
    // A new one from below, in over the muzzle, and pressed home.
    const away = n.stage === 'out' ? 1 : n.stage === 'in' ? key(n.part, [0.1, 1], [0.55, 0.42], [1, 0]) : 0, side = n.stage === 'out' ? 1 : n.stage === 'in' ? key(n.part, [0, 1], [0.5, 0]) : 0
    f.hide('round', n.mag === 0 && (n.stage === 'none' || n.stage === 'out')); f.part('round', -0.1 * side, -0.24 * side, -0.4 * away, -0.4 * side)
    const reach = n.stage === 'out' ? key(n.part, [0.1, 0], [1, 1]) : n.stage === 'in' ? 1 : n.stage === 'rack' ? key(n.part, [0, 1], [1, 0.6]) : n.stage === 'end' ? key(n.part, [0, n.empty ? 0.6 : 1], [0.7, 0]) : 0
    f.part('left', (-0.02 - 0.1 * side) * reach, (0.05 - 0.24 * side) * reach, (-0.2 - 0.34 * away) * reach)
    f.part('bolt', 0, 0, n.mag === 0 ? 0 : 0.03, 0)
  },
  flare(n, f) {
    tip(n, f, { rz: 0.25, rx: 0.12, y: 0.03, x: -0.03, z: 0.02 })
    const open = n.stage === 'out' ? key(n.part, [0.1, 0], [0.55, 1]) : n.stage === 'in' ? 1 : n.stage === 'end' ? key(n.part, [0.1, 1], [0.35, 0]) : 0
    f.part('barrel', 0, 0, 0, -0.95 * open); f.gun.rx += open * 0.3
    // The empty one falls out by itself, the new one comes with the hand.
    const out = n.stage === 'out' ? key(n.part, [0.5, 0], [1, 1]) : n.stage === 'in' ? key(n.part, [0.15, 1], [0.7, 0.12], [1, 0]) : 0
    f.part('shell', 0, n.stage === 'out' ? -out * 0.02 : -out * 0.1, out * 0.14); f.hide('shell', n.mag === 0 && (n.stage === 'none') || n.stage === 'out' && n.part > 0.97)
    const reach = n.stage === 'out' ? key(n.part, [0.3, 0], [1, 1]) : n.stage === 'in' ? 1 : n.stage === 'end' ? key(n.part, [0.3, 1], [0.9, 0]) : 0
    const low = n.stage === 'in' ? out : n.stage === 'end' ? 0 : 1
    f.part('left', -0.02 * reach, (0.06 - 0.09 * low) * reach, (0.02 + 0.06 * low) * reach)
    f.part('hammer', 0, 0, 0, n.since < 0.25 || n.mag === 0 ? -0.6 : 0)
  },
}
