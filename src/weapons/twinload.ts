// Gullscare. Position each rim from the same hinge as the bores, including
// during opening and closure. No independent springs on the cartridges.
import { smooth } from '../player/spring.ts'
import { SEAT, TWIN } from './gullscare.ts'
import type { Frame, Now } from './moves.ts'
import { through, type Key, type Mark } from './reach.ts'

export const UNLOCK = 0.14, EJECT = 0.65, LOCK = 0.7
const { swing, half, shellZ, axis, hinge } = TWIN
const mix = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
const pocket = [-0.185, -0.225, -0.062, -0.19, -0.2, 1.05] as const
const roll = 1.52
const round = [0, 0, 0, 0, 0, 0]

// First capture the nose, then slide the fingers back and press the rim home.
// A concealed round continues to locate the empty hand on its way back down.
export const GULL = {
  go: [
    { t: 0.52, take: 'gun' },
    { t: 0.63, take: 'gun', open: 0.72, off: [-0.011, -0.025, 0.024] },
    { t: 0.76, take: 'gun', open: 0.85, off: [-0.065, -0.085, 0.065] },
    { t: 1, take: 'shell', bow: [-0.028, -0.025, 0.01] },
  ] as Key[],
  feed: [
    { t: 0, take: 'shell' }, { t: 0.49, take: 'shell' },
    { t: 0.55, take: 'shell', off: [0, 0.0145, 0.0165] },
    { t: 0.59, take: 'shell', off: [0.0035, 0.0325, 0.01825] },
    { t: 0.64, take: 'shell', off: [0.0081, 0.0421, 0.0112] },
    { t: SEAT, take: 'shell', off: [0.0081, 0.0421, 0.0112] },
    { t: 0.77, take: 'shell', off: [0, 0.045, 0.03], open: 0.18 },
    { t: 0.88, take: 'shell', open: 0.24 },
    { t: 1, take: 'shell' },
  ] as Key[],
  back: [
    { t: 0, take: 'shell' },
    { t: 0.23, take: 'gun', off: [-0.071, -0.088, 0.063], open: 0.85, bow: [-0.048, -0.04, 0] },
    { t: 0.33, take: 'gun', off: [-0.011, -0.025, 0.024], open: 0.72 },
    { t: 0.43, take: 'gun' },
  ] as Key[],
}

function path(x: number) {
  const y = (z: number) => Math.cos(swing) * axis - Math.sin(swing) * (shellZ + z - hinge[2])
  const z = (d: number) => hinge[2] + Math.sin(swing) * axis + Math.cos(swing) * (shellZ + d - hinge[2])
  return [
    [0, ...pocket],
    [0.19, -0.143, 0.058, -0.071, -0.53, -0.27, 1.27],
    [0.31, -0.055, y(0.108), z(0.108), -0.77, -0.22, 1.48],
    [0.4, x, y(0.065), z(0.065), swing, 0, roll],
    [0.49, x, y(0.04), z(0.04), swing, 0, roll],
    [0.59, x, y(0.026), z(0.026), swing, 0, roll],
    [SEAT, x, y(0), z(0), swing, 0, roll],
    [0.74, x, y(0), z(0), swing, 0, roll],
    [0.84, -0.115, 0.076, -0.116, -0.48, -0.19, 1.4],
    [1, ...pocket],
  ] as Mark[]
}
const port = path(-half), starboard = path(half)

// Both moving instances and the hand reference share the GLB shell origin.
function place(f: Frame, name: string, x: number, y: number, z: number, rx: number, ry = 0, rz = 0) {
  const p = f.model?.parts.get('shell')?.home
  f.part(name, x - (p?.x ?? -0.03), y - (p?.y ?? -0.12), z - (p?.z ?? -0.08), rx, ry, rz)
}

function chamber(n: Now, f: Frame, angle: number, sign: number) {
  const name = sign < 0 ? 'port' : 'starboard'
  const fired = n.stage === 'open' && !!((n.spent ?? 0) & (sign < 0 ? 1 : 2))
  const full = n.mag >= (sign < 0 ? 2 : 1)
  const seated = n.stage === 'each' && n.part >= SEAT && n.mag === (sign < 0 ? 1 : 0)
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
  chamber(n, f, angle, -1); chamber(n, f, angle, 1)
  f.hide('shell', !loading || t >= SEAT)
  f.swap('left', 'pinch', loading)
  if (!opening && !closing && !loading) return

  const side = n.mag ? -1 : 1
  through(side < 0 ? port : starboard, loading ? t : 0, round)
  const [x, y, z, rx, ry, rz] = round
  place(f, 'shell', x, y, z, rx, ry, rz)
  if (f.arms) f.arms.hand('left', opening ? GULL.go : loading ? GULL.feed : GULL.back, t)
  else {
    // Rigid emergency glove. Take its palm all the way round the hinge.
    const away = opening ? mix(t, 0.52, 1) : closing ? 1 - mix(t, 0, 0.43) : 1
    const reach = -0.375 - hinge[2]
    f.part('left', -0.185 * away, -Math.sin(angle) * reach * (1 - away) - 0.203 * away,
      (Math.cos(angle) - 1) * reach * (1 - away) + 0.313 * away, angle * (1 - away))
    f.open('left', away)
    if (loading) place(f, 'pinch', x, y, z, rx, ry, rz)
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
