// Gullscare. Position each rim from the same hinge as the bores, including
// during opening and closure. No independent springs on the cartridges.
import { smooth } from '../player/spring.ts'
import { SEAT, TWIN } from './gullscare.ts'
import type { Frame, Now } from './moves.ts'
import { through, type Key, type Mark } from './reach.ts'

export const UNLOCK = 0.14, EJECT = 0.65, RELEASE = 0.38, LOCK = 0.7
const { swing, half, shellZ, axis, hinge } = TWIN
const mix = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
const roll = Math.PI / 2
const pocket = [-0.185, -0.225, -0.062, -0.19, -0.2, 1.05] as const
const round = [0, 0, 0, 0, 0, 0]

// Uncurl through the flick. The palm follows through while the shells are
// already in flight, then turns back down for another pickup or the fore-end.
function toss(take: 'shell' | 'pair') {
  const go: Key[] = [
    { t: 0.52, take: 'gun' },
    { t: 0.63, take: 'gun', open: 0.72, off: [-0.011, -0.025, 0.024] },
    { t: 0.76, take: 'gun', open: 0.85, off: [-0.065, -0.085, 0.065] },
    { t: 1, take, bow: [-0.028, -0.025, 0.01] },
  ]
  const feed: Key[] = [
    { t: 0, take }, { t: RELEASE, take },
    { t: 0.45, take, open: 0.38 },
    { t: 0.55, take, open: 0.66 },
    { t: 0.69, take, open: 0.52 },
    { t: 0.86, take, open: 0.34 },
    { t: 1, take },
  ]
  const back: Key[] = [
    { t: 0, take },
    { t: 0.23, take: 'gun', off: [-0.071, -0.088, 0.063], open: 0.85, bow: [-0.048, -0.04, 0] },
    { t: 0.33, take: 'gun', off: [-0.011, -0.025, 0.024], open: 0.72 },
    { t: 0.43, take: 'gun' },
  ]
  return { go, feed, back }
}
export const GULL = toss('shell'), PAIR = toss('pair')

// Two curves meet at the release. Share the first follow-through mark as
// well so the interpolation gives both the same velocity at the fingertips.
const windup: Mark[] = [
  [0, ...pocket],
  [0.18, -0.165, 0.051, -0.054, -0.49, -0.24, 1.28],
  [0.29, -0.14, 0.104, -0.039, -0.92, -0.53, 1.7],
  [RELEASE, -0.088, 0.146, -0.069, -0.74, -0.42, 1.48],
  [0.43, -0.055, 0.151, -0.086, -0.64, -0.32, 1.43],
]
const follow: Mark[] = [
  ...windup,
  [0.51, -0.055, 0.157, -0.082, -0.39, -0.21, 1.32],
  [0.64, -0.094, 0.124, -0.072, -0.36, -0.14, 1.24],
  [0.83, -0.163, -0.018, -0.057, -0.33, -0.19, 1.15],
  [1, ...pocket],
]
function flight(x: number): Mark[] {
  // Line up before the nose reaches the lip. The last stretch is strictly
  // along the bore and slows to a stop with the brass flush.
  const along = (t: number, travel: number): Mark => {
    const d = shellZ - hinge[2] + travel, c = Math.cos(swing), s = Math.sin(swing)
    return [t, x, c * axis - s * d, hinge[2] + s * axis + c * d, swing, 0, roll]
  }
  return [...windup, along(0.54, 0.097), along(0.57, 0.077), along(0.66, 0.018), along(SEAT, 0)]
}
const port = flight(-half), starboard = flight(half)

// Both moving instances and the hand reference share the GLB shell origin.
function place(f: Frame, name: string, x: number, y: number, z: number, rx: number, ry = 0, rz = 0) {
  const p = f.model?.parts.get(name)?.home
  f.part(name, x - (p?.x ?? -0.03), y - (p?.y ?? -0.12), z - (p?.z ?? -0.08), rx, ry, rz)
}

function chamber(n: Now, f: Frame, angle: number, sign: number) {
  const name = sign < 0 ? 'port' : 'starboard'
  const fired = n.stage === 'open' && !!((n.spent ?? 0) & (sign < 0 ? 1 : 2))
  const full = n.mag >= (sign < 0 ? 2 : 1)
  const seated = n.stage === 'each' && n.part >= SEAT && (n.pair || n.mag === (sign < 0 ? 1 : 0))
  f.hide(name, !(full || seated || fired))
  // Extract straight along the bore until the crimp clears the rim, then
  // the cases tumble apart. A live round never comes up with them.
  const air = fired ? Math.max(0, n.part - EJECT) * 0.58 : 0
  const d = shellZ - hinge[2] + (fired ? 0.009 * mix(n.part, 0.58, EJECT) : 0) + air * (sign < 0 ? 2.65 : 2.95)
  const fly = Math.max(0, air - 0.019), s = Math.sin(angle), c = Math.cos(angle)
  place(f, name, sign * (half + fly * 0.81), c * axis - s * d + fly * (1.92 - 4.9 * fly),
    hinge[2] + s * axis + c * d, angle - fly * 14, sign * fly * 8, roll + sign * fly * 17)
}

export function breakOpen(n: Now, f: Frame) {
  const t = n.part, opening = n.stage === 'open', loading = n.stage === 'each', closing = n.stage === 'close'
  const bend = opening ? mix(t, 0.2, 0.6) : loading ? 1 : closing ? 1 - mix(t, 0.43, LOCK) : 0
  const latch = opening ? mix(t, UNLOCK, 0.24) : loading ? 1 : closing ? 1 - mix(t, LOCK, 0.79) : 0
  const angle = swing * bend
  f.part('pump', 0, 0, 0, angle)
  f.part('lever', 0, 0, 0, 0, latch * TWIN.turn)
  if (opening) {
    const a = latch * TWIN.turn
    // Come up around the stock before sweeping the lever across.
    const out = 1 - mix(t, 0.075, UNLOCK) + mix(t, 0.26, 0.37)
    f.arms?.thumb(0.008 + 0.059 * Math.sin(a) + 0.03 * out, 0.0555 + 0.008 * out, TWIN.lever[2] + 0.059 * Math.cos(a),
      mix(t, 0, UNLOCK) * (1 - mix(t, 0.26, 0.5)))
  }
  const loose = loading && t < SEAT, both = loose && n.pair
  if (!both) chamber(n, f, angle, -1)
  chamber(n, f, angle, 1)
  f.hide('shell', !loose)
  f.swap('left', 'pinch', loading)
  if (!opening && !closing && !loading) return

  const side = n.mag ? -1 : 1
  if (loose) {
    through(side < 0 ? port : starboard, t, round)
    const [x, y, z, rx, ry, rz] = round
    place(f, 'shell', x, y, z, rx, ry, rz)
    if (both) {
      // Rotate the second shell's local offset with the first. At the lip
      // the two axes are exactly a chamber spacing apart, parallel to X.
      const gap = 2 * half, a = -gap * Math.sin(rz), b = gap * Math.cos(rz), h = -a * Math.sin(ry)
      f.hide('port', false)
      place(f, 'port', x + a * Math.cos(ry), y + b * Math.cos(rx) - h * Math.sin(rx),
        z + b * Math.sin(rx) + h * Math.cos(rx), rx, ry, rz)
    }
  }
  through(follow, loading ? t : 0, round)
  const [x, y, z, rx, ry, rz] = round
  place(f, 'cast', x, y, z, rx, ry, rz)
  const stroke = n.pair ? PAIR : GULL
  if (f.arms) f.arms.hand('left', opening ? stroke.go : loading ? stroke.feed : stroke.back, t)
  else {
    // Rigid emergency glove. Take its palm all the way round the hinge.
    const away = opening ? mix(t, 0.52, 1) : closing ? 1 - mix(t, 0, 0.43) : 1
    const reach = -0.375 - hinge[2]
    f.part('left', -0.185 * away, -Math.sin(angle) * reach * (1 - away) - 0.203 * away,
      (Math.cos(angle) - 1) * reach * (1 - away) + 0.313 * away, angle * (1 - away))
    f.open('left', away)
    if (loading) { place(f, 'pinch', x, y, z, rx, ry, rz); f.open('pinch', mix(t, RELEASE, 0.54)) }
  }
  if (n.calm) return
  // Draw the breech in beneath the eye, then lift it back through the
  // closing stroke. Keep the two rims clear of the top of the receiver.
  const k = opening ? mix(t, 0, 0.65) : closing ? 1 - mix(t, 0.36, 1) : 1
  const snap = closing ? mix(t, 0.42, LOCK) * (1 - mix(t, LOCK, 0.96)) : 0
  const push = loading ? Math.sin(Math.PI * t) ** 2 : 0
  const tuck = n.tuck ?? 0, g = f.gun
  g.x -= 0.125 * k - 0.004 * push * side
  g.y += (0.023 + tuck * 0.035) * k - 0.004 * push
  g.z += (0.009 - tuck * 0.276) * k - 0.005 * push
  g.rx += (0.48 - tuck * 0.62 + (n.own?.tip ?? 0) * 0.025) * k - 0.025 * push + 0.07 * snap
  g.ry -= 0.82 * k
  g.rz += (0.705 - tuck * 0.12 + (n.own?.roll ?? 0) * 0.04) * k + 0.03 * push * side + ((n.level ?? 0) ? 0.115 : 0.03) * snap
}
