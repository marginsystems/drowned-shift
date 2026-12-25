// What the hands and the parts of each gun do: firing, working the action, reloading. Driven by the state of action.ts, so the picture
// can never say anything else than the numbers do. Each function writes how far a part is from its rest; the caller eases towards it.
import type { Pose } from './rig.ts'
import { smooth } from '../player/spring.ts'

export interface Now {
  /** Where in the reload, and 0..1 through that stage. */
  stage: string; part: number; empty: boolean
  /** Seconds since the last shot, and rounds in the gun. */
  since: number; mag: number; interval: number; cycle: number
  /** For how long after a shot the finger stays on the trigger. */
  held?: number
}
/** Position then rotation of a part, from its rest. */
export type Offset = [number, number, number, number, number, number]
/** `part` adds up within one frame: the hand can let go of a magazine and reach for the bolt at once. */
export interface Frame { gun: Pose; part(name: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number): void; hide(name: string, on: boolean): void
  /** A hand lets go and takes something else: one of the grips in grips.ts, `k` of the way there, held off it by x, y, z. A later one goes over an earlier one. */
  hold(hand: 'left' | 'right', grip: string, k: number, x?: number, y?: number, z?: number): void
  /** The fingers of a hand let go, `k` of the way. */
  open(hand: 'left' | 'right' | 'pinch', k: number): void
  /** Shows `other` in the place of `name`, or the other way round. A gun without `other` keeps `name`. */
  swap(name: string, other: string, on: boolean): void }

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
  const k = n.stage === 'out' || n.stage === 'open' ? key(n.part, [0, 0], [0.6, 1]) : n.stage === 'end' || n.stage === 'close' ? key(n.part, [0, 1], [n.empty && n.stage === 'end' ? 0.04 : 0.25, 1], [1, 0]) : n.stage === 'none' ? 0 : 1
  for (const c in to) f.gun[c as keyof Pose] += to[c as keyof Pose]! * k
}

/** While the left hand is away for the next magazine the gun does not hang in the air: the right hand turns its open side further to the eye
 *  and back again, and it rocks a little. `from` in 'out' to `to` in 'in'; `share`: how much of that time lies in 'out'. */
function alone(n: Now, f: Frame, from: number, to: number, share: number, size = 1) {
  const u = n.stage === 'out' ? (n.part - from) / (1 - from) * share : n.stage === 'in' ? share + n.part / to * (1 - share) : 0
  if (u <= 0 || u >= 1) return
  const k = Math.sin(u * Math.PI) * size, rock = Math.sin(u * Math.PI * 2) * k
  f.gun.rz -= 0.17 * k; f.gun.ry += 0.07 * k; f.gun.y += 0.012 * k; f.gun.x -= 0.006 * k; f.gun.rx += 0.06 * rock; f.gun.z += 0.008 * rock
}
/** A magazine and the left hand. `pull`: the way out. Each gun has its own way with it.
 *  drop: it falls out by itself while the hand is on its way for the next, and that goes home in one push.
 *  rock: pulled out, and the new one is hooked in at the front and swung back until it catches.
 *  slap: pulled out, slid in, and then the palm hits it from below. */
function magazine(n: Now, f: Frame, way: 'drop' | 'rock' | 'slap', pull: [number, number, number]) {
  // `under`: how far the hand has gone from the side of the magazine to its foot.
  let gone = 0, reach = 0, falls = 0, lean = 0, under = 0, palm = 0
  if (n.stage === 'out') {
    reach = way === 'drop' ? key(n.part, [0, 0], [1, 1]) : key(n.part, [0, 0], [0.42, 1]); gone = way === 'drop' ? reach : key(n.part, [0.46, 0], [1, 1])
    falls = way === 'drop' ? n.part * n.part : gone; lean = falls * 0.25
  } else if (n.stage === 'in') {
    reach = 1; falls = gone = way === 'drop' ? key(n.part, [0, 1], [0.7, 0.16], [0.86, 0.13], [1, 0]) : way === 'rock' ? key(n.part, [0, 1], [0.6, 0.12], [0.72, 0.05], [0.84, 0.05], [1, 0]) : key(n.part, [0, 1], [0.6, 0.12], [0.72, 0])
    lean = way === 'rock' ? key(n.part, [0, 0.25], [0.5, 0.3], [0.84, 0.3], [1, 0]) : gone * 0.25
    under = way === 'drop' ? key(n.part, [0.52, 0], [0.74, 1]) : way === 'slap' ? key(n.part, [0.56, 0], [0.78, 1]) : 0; palm = way === 'slap' ? key(n.part, [0.56, 0], [0.8, 1], [0.94, 0]) : 0
  }
  else if (n.stage === 'rack') reach = key(n.part, [0, 1], [0.3, 0])
  else if (n.stage === 'end') reach = n.empty ? 0 : key(n.part, [0.1, 1], [0.8, 0])
  f.part('mag', pull[0] * falls, pull[1] * falls, pull[2] * falls, lean)
  if (n.stage === 'rack' || n.stage === 'end') under = way === 'rock' ? 0 : 1
  f.hold('left', 'mag', reach * (1 - under)); f.hold('left', 'foot', reach * under, 0, -0.05 * palm, 0)
  alone(n, f, 0.6, 0.85, 0.2)
  // The pull takes the gun along, and it comes down to meet the new one.
  const down = n.stage === 'out' ? key(n.part, [0.4, 0], [0.56, 1], [0.8, 0]) : n.stage === 'in' ? key(n.part, [0.62, 0], [0.86, 0.8], [1, 0]) : 0
  f.gun.y -= 0.011 * down; f.gun.rx -= 0.035 * down
  return reach
}
type Three = [number, number, number]
/** Rounds put in one at a time by the left hand. `at`: from where it holds the gun to where it holds a round at the gate, and how it is turned
 *  there. `shell`: from the round's own place to the gate. `out`: from the gate to where the hand gets the next one. `push`: the last bit, by the hand. `into`: the same for the round, all the way in. */
function rounds(n: Now, f: Frame, at: { hand: Three; turn: Three; shell: Three; out: Three; push: Three; into: Three }) {
  let there = 0, away = 0, home = 0
  if (n.stage === 'open') { there = key(n.part, [0.05, 0], [1, 1]); away = there }
  else if (n.stage === 'each') { there = 1; away = key(n.part, [0, 1], [0.42, 0], [0.74, 0], [1, 1]); home = key(n.part, [0.42, 0], [0.62, 1], [0.8, 0]) }
  else if (n.stage === 'close') { there = key(n.part, [0, 1], [0.38, 0]); away = key(n.part, [0, 1], [0.4, 0]) }
  const { hand, turn, shell, out, push, into } = at, go = (i: number) => out[i] * away + push[i] * home
  f.part('left', hand[0] * there + go(0), hand[1] * there + go(1), hand[2] * there + go(2), turn[0] * there, turn[1] * there, turn[2] * there)
  // The hands change places out of the picture.
  f.swap('left', 'pinch', n.stage === 'each'); f.part('pinch', shell[0] + go(0), shell[1] + go(1), shell[2] + go(2))
  // The thumb pushes the round on, further than the hand goes. It stays in there when the thumb comes back, and is put away only once all of it is in.
  const sunk = n.stage === 'each' ? key(n.part, [0.42, 0], [0.6, 1]) : 0, lies = (i: number) => shell[i] + out[i] * away + into[i] * sunk
  f.hide('shell', !(n.stage === 'each' && n.part < 0.74)); f.part('shell', lies(0), lies(1), lies(2))
  f.open('left', there); f.open('pinch', n.stage === 'each' ? key(n.part, [0.5, 0], [0.72, 0.5], [1, 0]) : 0)
  return there
}
/** The pump and the lever after a shot, 0 shut and 1 open. On an empty gun it stays open, and shutting it is the end of the reload. */
function stroke(n: Now, long: number, wait: number): { open: number; rock: number } {
  const t = n.stage === 'close' ? (n.part - wait) / (1 - wait) : n.since < 1.2 && n.stage === 'none' ? (n.since - n.cycle) / long : 2, rock = key(t, [0, 0], [0.38, 1], [0.49, 1], [0.95, 0])
  if (n.stage === 'none' ? n.mag > 0 : !n.empty) return { open: rock, rock }
  return n.stage === 'close' ? { open: key(t, [0.3, 1], [0.95, 0]), rock: key(t, [0, 0], [0.3, 0.7], [0.95, 0]) } : { open: key((n.since - n.cycle) / long, [0, 0], [0.38, 1]), rock: n.stage === 'none' ? rock : 0 }
}

/** 0..1: the right hand off the grip and at the bolt. It lets the bolt run home at the very end of 'rack', and goes back in 'end'. */
const over = (n: Now) => n.stage === 'rack' ? key(n.part, [0, 0], [0.24, 1]) : n.stage === 'end' && n.empty ? key(n.part, [0, 1], [0.35, 0]) : 0
/** The right hand lets go of the grip and hooks the bolt. The gun rolls back for it, so that its right side comes into sight.
 *  `left`: how far the bolt has run away from the hand that let go of it. */
function reachOver(n: Now, f: Frame, left: number) {
  const k = over(n)
  if (k <= 0) return
  f.hold('right', 'bolt', k, 0, 0, left); f.gun.rz += 0.85 * k; f.gun.ry -= 0.3 * k; f.gun.y -= 0.02 * k
}

export const MOVES: Record<string, (n: Now, f: Frame) => void> = {
  sidearm(n, f) {
    // The foot of the grip swings up to the left, where the magazine is seen coming and going.
    tip(n, f, { rz: -0.62, ry: 0.4, rx: 0.34, y: 0.115, x: -0.05, z: -0.03 }); magazine(n, f, 'drop', [0, -0.24, 0.06])
    // Caught open by the last round: the thumb lets it go, with a flick of the wrist.
    const pull = n.stage === 'rack' ? key(n.part, [0.84, 1], [1, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.075, 0.45), n.mag === 0 && n.stage !== 'end' ? 1 : 0, pull) * (n.stage === 'end' ? 0 : 1) * 0.034)
    const flick = n.stage === 'rack' ? key(n.part, [0, 0], [0.8, 1], [1, 0.75]) : n.stage === 'end' && n.empty ? key(n.part, [0, 0.75], [0.3, 0]) : 0
    f.gun.rz += 0.5 * flick; f.gun.ry -= 0.16 * flick; f.gun.rx += 0.1 * flick; f.gun.y -= 0.03 * flick
  },
  pump(n, f) {
    // Rolled over, so that the gate in its belly looks at the shooter.
    tip(n, f, { rz: -0.85, ry: 0.5, rx: 0.12, x: -0.01, y: 0.045 })
    const there = rounds(n, f, { hand: [-0.006, -0.0465, 0.289], turn: [0, -0.5, 0], shell: [0.03, 0.091, -0.012], out: [-0.07, -0.16, 0.05], push: [0, 0.012, -0.03], into: [0, 0.036, -0.052] })
    // Back hard, forward softer. The gun rocks with it. After a reload the hand has to be back on it first.
    const { open, rock: k } = stroke(n, 0.36, 0.36)
    f.part('pump', 0, 0, 0.088 * open); f.part('left', 0, 0, 0.088 * open * (1 - there))
    f.gun.rx += k * 0.07; f.gun.rz += k * -0.06; f.gun.z += k * 0.014; f.gun.y -= k * 0.006
  },
  carbine(n, f) {
    tip(n, f, { rz: -0.78, ry: 0.62, rx: 0.2, x: -0.03, y: 0.1, z: -0.03 }); magazine(n, f, 'rock', [0, -0.24, 0.02])
    // Caught open by the last round. The hand draws it a little further, and it runs home.
    const pull = n.stage === 'rack' ? key(n.part, [0.26, 1], [0.6, 1.12], [0.86, 1.12], [1, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.35), n.mag === 0 && n.stage !== 'end' ? 1 : 0, pull) * 0.062)
    reachOver(n, f, n.stage === 'end' ? 0.069 : n.part > 0.86 ? (1.12 - pull) * 0.062 : 0)
  },
  smg(n, f) {
    tip(n, f, { rz: -0.72, ry: 0.62, rx: 0.22, x: -0.03, y: 0.12, z: -0.04 }); magazine(n, f, 'slap', [0, -0.26, 0.03])
    const pull = n.stage === 'rack' ? key(n.part, [0.24, 0], [0.56, 1], [0.86, 1], [1, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.068, 0.4), pull) * 0.06)
    reachOver(n, f, n.stage === 'end' ? 0.06 : n.part > 0.86 ? (1 - pull) * 0.06 : 0)
  },
  lever(n, f) {
    tip(n, f, { rz: -0.25, ry: 0.5, rx: 0.12, x: -0.01, y: 0.045 })
    rounds(n, f, { hand: [-0.055, -0.018, 0.2], turn: [0, -0.3, -0.6], shell: [0.007, 0.118, -0.031], out: [-0.15, -0.14, 0.05], push: [0.012, 0, -0.025], into: [0.0204, 0, -0.0425] })
    const { open, rock: k } = stroke(n, 0.4, 0)
    f.part('lever', 0, 0, 0, 0.95 * open); f.part('right', 0, -0.045 * open, -0.045 * open, 0.4 * open); f.part('hammer', 0, 0, 0, n.since < n.cycle ? -0.7 : open * 0.2)
    f.gun.rx += k * 0.13; f.gun.rz += k * 0.1; f.gun.y -= k * 0.012; f.gun.z += k * 0.02
  },
  lmg(n, f) {
    tip(n, f, { rz: -0.24, ry: 0.62, rx: 0.12, x: 0.01, y: 0.075 })
    const open = n.stage === 'out' ? key(n.part, [0.15, 0], [0.4, 1]) : n.stage === 'in' ? key(n.part, [0.88, 1], [1, 0]) : 0
    let gone = 0, reach = 0
    if (n.stage === 'out') { reach = key(n.part, [0.4, 0], [0.62, 1]); gone = key(n.part, [0.66, 0], [1, 1]) } else if (n.stage === 'in') { reach = key(n.part, [0.66, 1], [0.84, 0]); gone = key(n.part, [0.1, 1], [0.54, 0.06], [0.64, 0]) }
    const lid = n.stage === 'out' ? key(n.part, [0, 0], [0.14, 1], [0.24, 1], [0.44, 0]) : n.stage === 'in' ? key(n.part, [0.68, 0], [0.86, 1]) : n.stage === 'rack' ? key(n.part, [0, 1], [0.3, 0]) : n.stage === 'end' && !n.empty ? key(n.part, [0, 1], [0.12, 1], [0.4, 0]) : 0
    f.part('cover', 0, 0, 0, 1.15 * open); f.part('mag', -0.14 * gone, -0.26 * gone, 0.06 * gone, 0, 0, 0.4 * gone)
    // The fingers lift the lid by its front edge and let go: all the way up, the arm would be in the eye. An open hand shuts it from above.
    const shuts = n.stage === 'in' || n.stage === 'rack' || n.stage === 'end'; f.part('lid', 0, 0, 0, Math.min(1.15 * open, shuts ? 0.26 : 0.3))
    f.hold('left', 'lid', shuts ? 0 : lid); f.hold('left', 'box', reach); f.hold('left', 'shut', shuts ? lid : 0)
    const pull = n.stage === 'rack' ? key(n.part, [0.24, 0], [0.56, 1], [0.86, 1], [1, 0]) : 0, k = over(n)
    f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.4), pull) * 0.075); f.hold('right', 'bolt', k, 0, 0, n.stage === 'end' ? 0.075 : n.part > 0.86 ? (1 - pull) * 0.075 : 0)
    alone(n, f, 0.8, 0.45, 0.2, 0.75)
    if (n.stage === 'none' && n.since < 0.12) f.part('mag', 0, slam(n, 0.1) * 0.003, 0, 0, 0, slam(n, 0.1) * 0.02)
  },
  harpoon(n, f) {
    tip(n, f, { rx: 0.1, ry: 0.78, rz: -0.12, y: 0.045, x: 0.05, z: 0.1 })
    // A new one from below, in over the muzzle, and pressed home.
    const away = n.stage === 'out' ? 1 : n.stage === 'in' ? key(n.part, [0.1, 1], [0.55, 0.55], [1, 0]) : 0, side = n.stage === 'out' ? 1 : n.stage === 'in' ? key(n.part, [0, 1], [0.5, 0]) : 0
    f.hide('round', n.mag === 0 && (n.stage === 'none' || n.stage === 'out')); f.part('round', -0.1 * side, -0.24 * side, -0.26 * away, -0.4 * side)
    const reach = n.stage === 'out' ? key(n.part, [0.1, 0], [1, 1]) : n.stage === 'in' ? 1 : n.stage === 'rack' ? key(n.part, [0, 1], [1, 0.6]) : n.stage === 'end' ? key(n.part, [0, n.empty ? 0.6 : 1], [0.7, 0]) : 0
    f.hold('left', 'spear', reach)
    f.part('bolt', 0, 0, n.mag === 0 ? 0 : 0.03, 0)
  },
  flare(n, f) {
    tip(n, f, { rz: 0.25, rx: 0.12, y: 0.03, x: -0.03, z: 0.02 })
    const open = n.stage === 'out' ? key(n.part, [0.1, 0], [0.55, 1]) : n.stage === 'in' ? 1 : n.stage === 'end' ? key(n.part, [0.1, 1], [0.35, 0]) : 0
    f.part('barrel', 0, 0, 0, -0.95 * open); f.gun.rx += open * 0.3
    // The round lies in the barrel and swings with it: from there the way out is straight back.
    // The empty one jumps out by itself. The new one comes with the hand from below, over the breech, and down into it.
    const slide = n.stage === 'out' ? key(n.part, [0.5, 0], [1, 1]) * 0.16 : n.stage === 'in' ? key(n.part, [0.5, 1], [0.86, 0]) * 0.085 : 0, belt = n.stage === 'in' ? key(n.part, [0, 1], [0.5, 0]) : 0
    f.part('shell', -0.1 * belt, -0.181 * belt, slide - 0.116 * belt, n.stage === 'out' ? slide * -5 : 0)
    f.hide('shell', n.mag === 0 && n.stage === 'none' || n.stage === 'out' && n.part > 0.92)
    const reach = n.stage === 'out' ? key(n.part, [0.1, 0], [0.8, 1]) : n.stage === 'in' ? 1 : n.stage === 'end' ? key(n.part, [0, 1], [0.6, 0]) : 0
    // While the empty one jumps out, the hand is on its way to the next. The thumb pushes that down, the fingers close around the barrel, and the hand swings it shut.
    const low = n.stage === 'out' ? key(n.part, [0, 0], [0.12, 1]) : belt
    f.part('next', -0.1 * low, -0.181 * low, n.stage === 'in' ? slide - 0.116 * belt : -0.031 * low)
    const push = n.stage === 'in' ? key(n.part, [0.3, 0], [0.6, 1]) : n.stage === 'end' ? 1 : 0; f.hold('left', 'shell', reach * (1 - push)); f.hold('left', 'push', reach * push)
    f.part('hammer', 0, 0, 0, n.since < 0.25 || n.mag === 0 ? -0.6 : 0)
  },
}
