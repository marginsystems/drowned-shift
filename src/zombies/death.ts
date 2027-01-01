// How a dead one goes down. The points of fall.ts are only weight: here is what still holds them up for a moment. The soles stay where they stand, the hips have a
// height that only ever sinks, and when they get too far from the feet the hind foot is put down in front of them: a stumble. Then the legs give way, each time in
// another manner. No allocation while it runs, no dice but those that choose().
import * as THREE from 'three'
import type { World } from '../contract.ts'
import type { Fall } from './fall.ts'
import { long } from './motion.ts'
import { P, THICK } from './points.ts'
import { DEATH } from './tuning.ts'

export const Way = { Weight: 0, Drop: 1, Stumble: 2, Knees: 3, Spin: 4, Fold: 5, Thrown: 6 } as const
export type Way = (typeof Way)[keyof typeof Way]
export const WAYS = ['weight', 'drop', 'stumble', 'knees', 'spin', 'fold', 'thrown'] as const
/** What there is to know about a death: where it was hit, how fast it goes (m/s), whether the shot came from behind, and whether nobody else is up. */
export interface Case {
  part: 'head' | 'arm' | 'chest' | 'belly' | 'leg'
  going: number
  behind: boolean
  last: boolean
}
const W = new Float32Array(5)
/** Which way it takes. dice: 0..1. before: the two ways before this one. */
export function choose(c: Case, dice: number, before: ArrayLike<number>): Way {
  const t = DEATH.chance[c.part]
  for (let i = 0; i < 5; i++) W[i] = t[i]
  if (c.going > DEATH.fast) {
    W[Way.Stumble - 1] *= 2.2
    W[Way.Knees - 1] *= 0.5
  }
  if (c.behind) {
    W[Way.Stumble - 1] *= 1.5
    W[Way.Fold - 1] *= 0.3
  }
  if (c.last) W[Way.Drop - 1] *= 0.4
  if (before[0] === before[1] && before[0] >= Way.Drop && before[0] <= Way.Fold) W[before[0] - 1] = 0
  let all = 0
  for (let i = 0; i < 5; i++) all += W[i]
  let at = dice * all
  for (let i = 0; i < 5; i++) {
    at -= W[i]
    if (at < 0) return (i + 1) as Way
  }
  return Way.Drop
}

const V = new THREE.Vector3(),
  D = new THREE.Vector3(),
  DOWN = new THREE.Vector3(0, -1, 0)
const FEET = [P.footL, P.footR],
  CORE = [P.pelvis, P.thighL, P.thighR],
  UPPER = [P.chest, P.neck, P.top, P.armL, P.armR, P.foreL, P.foreR, P.handL, P.handR],
  ARMS = [P.armL, P.armR],
  HIGH = [P.pelvis, P.chest, P.top],
  TRUNK = [P.pelvis, P.chest, P.neck, P.armL, P.armR, P.thighL, P.thighR]
/** Adds speed, in m/s, to a point. */
function kick(f: Fall, i: number, x: number, y: number, z: number, dt: number) {
  const k = i * 3
  f.o[k] -= x * dt
  f.o[k + 1] -= y * dt
  f.o[k + 2] -= z * dt
}
/** After begin() of fall.ts. face: which way it looks (x, z). dir: which way the shot goes. side: 1 or -1, more: 0..1, both from the dice. */
export function start(
  f: Fall,
  way: Way,
  faceX: number,
  faceZ: number,
  dirX: number,
  dirZ: number,
  side: number,
  more: number,
  floor: number,
  dt: number,
) {
  const x = f.x,
    s = f.size
  f.way = way
  f.legs = 0
  f.steps = 0
  f.gave = 0
  f.over = 0
  f.low = 0
  f.rest = 0
  f.loose = 1
  f.hold = f.turn = 0
  f.ground = floor
  f.swing.fill(-2)
  const across = faceZ * dirX - faceX * dirZ,
    along = faceX * dirX + faceZ * dirZ
  if (Math.abs(across) > 0.35) side = Math.sign(across) // it goes over on the side away from the shot
  f.faceX = faceX
  f.faceZ = faceZ
  f.side = side
  f.goX = dirX
  f.goZ = dirZ
  f.tall = f.hip = x[1] - floor
  if (way === Way.Weight) return // all of it, or a body from the pool goes over as the one before it did
  f.over = more < DEATH.side ? -side : 0
  more = more < DEATH.side ? more / DEATH.side : (more - DEATH.side) / (1 - DEATH.side)
  if (way === Way.Thrown) {
    const up = Math.min(DEATH.off, (long(x[3] - f.o[3], 0, x[5] - f.o[5]) / dt) * 0.35)
    for (let i = 0; i < 18; i++)
      kick(f, i, 0, i === P.footL || i === P.footR || i === P.toeL || i === P.toeR ? up * 2 : up, 0, dt)
    return
  }
  const vx = (x[0] - f.o[0]) / dt,
    vz = (x[2] - f.o[2]) / dt
  const v = long(vx, vz, 0) || 1e-3
  // Which way it goes: on with its own speed, and with the shot. Standing still it goes with the shot alone.
  let gx = vx + dirX * 0.6,
    gz = vz + dirZ * 0.6
  const g = long(gx, gz, 0) || 1
  f.goX = gx /= g
  f.goZ = gz /= g
  for (let i = 0; i < 2; i++) {
    const k = FEET[i] * 3
    for (let n = 0; n < 6; n++) f.stand[i * 6 + n] = x[k + n]
    tread(f, i, Math.max(x[k + 4] - x[k + 1], floor + THICK[P.toeL] * s - x[k + 1]))
    f.swing[i] = x[k + 1] - floor > 0.17 * s || x[k + 4] - floor > (THICK[P.toeL] + 0.025) * s ? -2 : -1
  } // in the air with one of them, it is put down first
  if (way === Way.Drop) {
    // The knees fold, and everything above comes straight down.
    for (const i of [P.calfL, P.calfR]) kick(f, i, faceX * 1.3, 0, faceZ * 1.3, dt)
    for (const i of CORE) kick(f, i, -vx * 0.35, -0.9, -vz * 0.35, dt)
    kick(f, P.top, faceX * side * 0.3, 0, faceZ * side * 0.3, dt)
    return
  }
  f.legs = 1
  f.steps = way === Way.Stumble ? 1 + (v > DEATH.fast ? 1 : 0) + (more > 0.55 ? 1 : 0) : way === Way.Spin ? 1 : 0
  f.hold =
    way === Way.Stumble
      ? DEATH.most
      : way === Way.Spin
        ? 0.34 + 0.14 * more
        : way === Way.Fold
          ? 0.5 + 0.2 * more
          : 0.55 + 0.3 * more
  for (let i = 0; i < 2; i++)
    if (f.swing[i] < -1) {
      f.swing[i] = 0
      aim(f, i, v, null)
    }
  f.turn = way === Way.Spin ? side * (DEATH.spin[0] + (DEATH.spin[1] - DEATH.spin[0]) * more) : 0
  if (way === Way.Spin)
    for (let i = 0; i < 18; i++) {
      const k = i * 3,
        up = Math.min(1, Math.max(0, (x[k + 1] - floor) / (1.35 * s))),
        w = f.turn * up * up,
        rx = x[k] - x[0],
        rz = x[k + 2] - x[2]
      kick(f, i, rz * w, 0, -rx * w, dt)
    }
  if (way === Way.Fold) {
    for (const i of UPPER) kick(f, i, faceX * 1.1 - vx * 0.4, -0.2, faceZ * 1.1 - vz * 0.4, dt)
    for (const i of CORE) kick(f, i, -faceX * 0.7 - vx * 0.5, 0, -faceZ * 0.7 - vz * 0.5, dt)
  }
  if (way === Way.Knees) {
    // From its knees it tips to the front, to a side, or back onto its heels.
    for (let i = 0; i < 18; i++) kick(f, i, -vx * 0.45, 0, -vz * 0.45, dt)
    const a = f.over || Math.abs(across) > 0.7 ? 0.95 : DEATH.tip,
      b = (1 - a) * (along < -0.5 && more > 0.55 ? -1 : 1)
    f.goX = faceX * b + faceZ * side * a
    f.goZ = faceZ * b - faceX * side * a
  }
}
/** The toes of a foot that stands are so far above its ankle, or below, and the sole is as long as it is. */
function tread(f: Fall, i: number, up: number) {
  const g = f.stand,
    a = i * 6,
    l = f.sole * f.size,
    dx = g[a + 3] - g[a],
    dz = g[a + 5] - g[a + 2],
    n = long(dx, dz, 0),
    own = n > 0.1 * l,
    k = Math.sqrt(Math.max(0, l * l - up * up))
  up = Math.max(-l, Math.min(l, up))
  g[a + 3] = g[a] + (own ? dx / n : f.faceX) * k
  g[a + 4] = g[a + 1] + up
  g[a + 5] = g[a + 2] + (own ? dz / n : f.faceZ) * k
}
/** The toes of a foot in the air, so far on its way: from where they pointed to flat and ahead, the shorter way round, which for one behind the body is past straight down. flat: how far they are above the ankle then. */
function swing(f: Fall, i: number, e: number, flat: number) {
  const x = f.x,
    g = f.stand,
    a = i * 6,
    l = f.sole * f.size,
    L = P.thighL * 3,
    R = P.thighR * 3,
    out = (i ? -1 : 1) * DEATH.splay
  let lx = x[L] - x[R],
    lz = x[L + 2] - x[R + 2]
  const n = 1 / (long(lx, lz, 0) || 1)
  lx *= n
  lz *= n
  const k = Math.sqrt(l * l - flat * flat) / l / Math.sqrt(1 + out * out),
    tx = (lx * out - lz) * k,
    ty = flat / l,
    tz = (lz * out + lx) * k
  let ux = f.from[a + 3] - f.from[a],
    uy = f.from[a + 4] - f.from[a + 1],
    uz = f.from[a + 5] - f.from[a + 2]
  const m = 1 / (long(ux, uy, uz) || 1)
  ux *= m
  uy *= m
  uz *= m
  const all = Math.acos(Math.max(-1, Math.min(1, ux * tx + uy * ty + uz * tz))),
    sin = Math.sin(all),
    p = sin > 0.02 ? Math.sin(all * (1 - e)) / sin : 1 - e,
    q = sin > 0.02 ? Math.sin(all * e) / sin : e
  g[a + 3] = g[a] + (ux * p + tx * q) * l
  g[a + 5] = g[a + 2] + (uz * p + tz * q) * l
  tread(f, i, Math.max((uy * p + ty * q) * l, f.ground + THICK[P.toeL] * f.size - g[a + 1]))
}
/** Where a foot in the air comes down: in front of the hips, by so much more as they are faster, and never through a wall. */
function aim(f: Fall, i: number, v: number, world: Pick<World, 'ray'> | null) {
  const x = f.x,
    s = f.size,
    out = (i ? -1 : 1) * 0.09 * s,
    a = i * 6
  let far = Math.min(0.5 * s, 0.12 + v * DEATH.step * 0.95)
  if (world) {
    V.set(x[0], f.ground + 0.35, x[2])
    D.set(f.goX, 0, f.goZ)
    const h = world.ray(V, D, far + 0.15)
    if (h) far = Math.max(0, h.distance - 0.15)
  }
  f.to[i * 3] = x[0] + f.goX * far + f.faceZ * out
  f.to[i * 3 + 2] = x[2] + f.goZ * far - f.faceX * out
  f.to[i * 3 + 1] = f.ground + f.ankle * s
  if (world) {
    const h = world.ray(V.set(f.to[i * 3], f.ground + 0.5, f.to[i * 3 + 2]), DOWN, 1.2)
    if (h) f.to[i * 3 + 1] = h.point.y + f.ankle * s
  }
  for (let n = 0; n < 6; n++) f.from[a + n] = x[FEET[i] * 3 + n]
}
/** The legs let go. What tips it over is in which way it was leaning already, and a little to the side. */
function give(f: Fall, dt: number) {
  f.legs = 0
  f.gave = f.time
  for (let i = 0; i < 2; i++) if (f.swing[i] >= 0) f.swing[i] = -2
  const s = f.side,
    fx = f.faceX,
    fz = f.faceZ
  if (f.way === Way.Knees) for (const i of UPPER) kick(f, i, f.goX * 1.1, 0, f.goZ * 1.1, dt)
  if (f.way === Way.Fold) for (const i of UPPER) kick(f, i, fz * s * 0.9, 0, -fx * s * 0.9, dt)
}
/** The back still holds the chest up, that way and so far over (radians), as hard as w. */
function back(f: Fall, gx: number, gz: number, lean: number, w: number) {
  const x = f.x,
    o = f.o,
    k = P.chest * 3,
    l = long(x[k] - x[0], x[k + 1] - x[1], x[k + 2] - x[2]),
    n = (Math.sin(lean) * l) / (long(gx, gz, 0) || 1)
  const ex = (x[0] + gx * n - x[k]) * w,
    ey = Math.max(0, x[1] + l * Math.cos(lean) - x[k + 1]) * w,
    ez = (x[2] + gz * n - x[k + 2]) * w
  x[k] += ex
  x[k + 1] += ey
  x[k + 2] += ez
  o[k] += ex * 0.8
  o[k + 1] += ey * 0.8
  o[k + 2] += ez * 0.8
}
/** How far a foot stands in front of the hips. */
function ahead(f: Fall, i: number) {
  return (f.stand[i * 6] - f.x[0]) * f.goX + (f.stand[i * 6 + 2] - f.x[2]) * f.goZ
}
/** Before the links are drawn tight, once a step. */
export function carry(f: Fall, world: Pick<World, 'ray'>, dt: number) {
  const x = f.x,
    o = f.o,
    s = f.size,
    t = f.time
  if (f.legs <= 0) {
    // A sole holds on until the hips are down, or the leg or the foot is stretched, and not for long.
    for (let i = 0; i < 2; i++)
      if (f.swing[i] === -1) {
        const a = i * 6,
          k = FEET[i] * 3
        if (
          t - f.gave > DEATH.stands ||
          x[1] - f.ground < 0.4 * s ||
          Math.abs(long(x[k] - x[k + 3], x[k + 1] - x[k + 4], x[k + 2] - x[k + 5]) - f.sole * s) > 0.2 * f.sole * s ||
          long(x[0] - f.stand[a], x[1] - f.stand[a + 1], x[2] - f.stand[a + 2]) > (f.thigh + f.shin) * 1.06 * s
        )
          f.swing[i] = -2
      }
    // Nobody dead stays on knees and forehead: the hips tip over to a side.
    if (Math.min(x[4], x[1] + 0.12 * s) - f.ground < 0.45 * s) f.low += dt
    const less = Math.max(0, 1 - f.low / 0.9)
    // Nor does it sit: with the hips down the trunk goes on to where it leans.
    if (f.low > 0.1 && x[4] - f.ground > 0.3 * s) {
      const c = P.chest * 3
      let lx = x[c] - x[0],
        lz = x[c + 2] - x[2],
        l = long(lx, lz, 0)
      if (l < 0.02) {
        lx = f.faceZ * f.side
        lz = -f.faceX * f.side
        l = 1
      }
      const w = (DEATH.slump * f.loose * dt * dt) / l
      for (const i of UPPER) {
        const k = i * 3
        x[k] += lx * w
        x[k + 2] += lz * w
      }
    }
    if (!less) return
    const rest = x[1] - f.ground - THICK[P.pelvis] * s
    if (f.way !== Way.Thrown && rest > 0.05 && x[4] - f.ground < 0.55 * s) {
      const w = DEATH.slump * f.loose * dt * dt * f.side * less
      for (const i of CORE) {
        const k = i * 3
        x[k] += f.faceZ * w
        x[k + 2] -= f.faceX * w
      }
    }
    // Over one shoulder: that one goes down first, and the hips turn with it.
    const h = x[4] - f.ground
    if (f.over && h < 1.05 * s) {
      const l = P.armL * 3,
        r = P.armR * 3,
        up = (x[l + 1] - x[r + 1]) / (long(x[l] - x[r], x[l + 1] - x[r + 1], x[l + 2] - x[r + 2]) || 1),
        d =
          Math.max(-1, Math.min(1, ((Math.abs(up) > 0.2 ? Math.sign(up) : f.over) - up) * 3)) *
          DEATH.roll *
          (h < 0.4 * s ? less : 0.6)
      for (let n = 0; n < 2; n++) {
        const w = n ? 0.6 : 1,
          a = (n ? P.thighL : P.armL) * 3 + 1,
          b = (n ? P.thighR : P.armR) * 3 + 1
        x[a] += d * w
        x[b] -= d * w
        o[a] += d * w * 0.5
        o[b] -= d * w * 0.5
      }
    }
    return
  }
  const vx = (x[0] - o[0]) / dt,
    vz = (x[2] - o[2]) / dt,
    v = long(vx, vz, 0)
  if (v > 0.4 && f.way !== Way.Knees) {
    f.goX += (vx / v - f.goX) * 0.15
    f.goZ += (vz / v - f.goZ) * 0.15
    const l = long(f.goX, f.goZ, 0) || 1
    f.goX /= l
    f.goZ /= l
  }
  if (t > f.hold) {
    give(f, dt)
    return
  }
  // How high the hips are: a stumble sinks from step to step, the others go down to the knees.
  const kneel = f.way === Way.Knees || f.way === Way.Fold,
    low = f.thigh * s + THICK[P.calfL] * s,
    u = Math.min(1, Math.max(0, (t - 0.06) / DEATH.kneel)),
    want = kneel
      ? f.tall + (Math.min(f.tall, low) - f.tall) * u * u * (3 - 2 * u)
      : f.tall * (1 - (DEATH.sink * t) / DEATH.most)
  f.hip = Math.min(f.hip, want)
  const up = f.ground + f.hip - x[1]
  for (const i of CORE) {
    const k = i * 3 + 1,
      d = Math.max(-0.03, Math.min(0.03, up * 0.5))
    x[k] += d
    o[k] += d * 0.75
  }
  if (kneel) {
    // The knees go forward and the hips come to rest above them.
    const m = (f.stand[3] + f.stand[9]) / 2,
      n = (f.stand[5] + f.stand[11]) / 2,
      g = u * f.shin * s * 0.85,
      dx = m + f.faceX * g - x[0],
      dz = n + f.faceZ * g - x[2]
    for (const i of CORE) {
      const k = i * 3
      x[k] += dx * 0.09
      x[k + 2] += dz * 0.09
      o[k] += dx * 0.07
      o[k + 2] += dz * 0.07
    }
    if (f.way === Way.Knees) {
      back(f, f.goX, f.goZ, 0.12 + (0.5 * t) / f.hold, 0.12 * (1 - (0.6 * t) / f.hold))
    } else back(f, f.faceX, f.faceZ, 0.5 + 0.9 * Math.min(1, t / f.hold), 0.14) // over the wound
    return
  }
  // It falls forward over its feet, and they come after.
  if (f.way === Way.Stumble) {
    const lean = DEATH.lean[0] + (DEATH.lean[1] - DEATH.lean[0]) * Math.min(1, t / 0.6),
      a = Math.max(0, DEATH.pace - v) * 0.05
    back(f, f.goX, f.goZ, lean, 0.22 * (1 - (0.6 * t) / f.hold))
    for (const i of CORE) {
      const k = i * 3
      o[k] -= f.goX * a * dt
      o[k + 2] -= f.goZ * a * dt
    }
  }
  // The feet. A step when the hips are past the front foot, or a leg is stretched.
  let air = -1
  for (let i = 0; i < 2; i++) if (f.swing[i] >= 0) air = i
  if (air < 0) {
    const a = ahead(f, 0),
      b = ahead(f, 1),
      hind = a < b ? 0 : 1
    if (Math.max(a, b) < -0.05 * s || Math.min(a, b) < -0.42 * s) {
      if (f.steps <= 0) {
        give(f, dt)
        return
      }
      f.steps--
      f.swing[hind] = 0
      aim(f, hind, v, world)
      air = hind
    }
  }
  if (air >= 0) {
    const n = (f.swing[air] = Math.min(1, f.swing[air] + dt / DEATH.step)),
      e = n * n * (3 - 2 * n),
      a = air * 6,
      b = air * 3,
      high = Math.sin(Math.PI * n) * DEATH.high * s
    // On the way down the sole turns flat, from as steep as it was, and to where the hips look: behind a runner the toes point down and back.
    const g = f.stand
    for (let k = 0; k < 3; k++) g[a + k] = f.from[a + k] + (f.to[b + k] - f.from[a + k]) * e
    g[a + 1] += high
    swing(f, air, e, (THICK[P.toeL] - f.ankle) * s)
    if (n >= 1) {
      f.swing[air] = -1
      for (const i of CORE) {
        const k = i * 3
        o[k] += (x[k] - o[k]) * 0.2
        o[k + 2] += (x[k + 2] - o[k + 2]) * 0.2
      }
    }
  }
}
/** Between the rounds that draw the links tight: soles stay where they stand, also while the legs give way. Of one that goes to its knees only the toes do. */
export function hold(f: Fall) {
  const x = f.x,
    toes = f.way === Way.Knees || f.way === Way.Fold
  for (let i = 0; i < 2; i++) {
    if (f.swing[i] < -1) continue
    const k = FEET[i] * 3,
      a = i * 6
    for (let n = toes ? 3 : 0; n < 6; n++) x[k + n] = f.stand[a + n]
  }
}
/** What hold() holds of each foot, for legs(). */
export function held(f: Fall) {
  if (f.way < 0) return 0
  const n = (f.swing[0] >= -1 ? 1 : 0) | (f.swing[1] >= -1 ? 2 : 0)
  return f.way === Way.Knees || f.way === Way.Fold ? n << 2 : n
}
/** Flesh does not slide and does not roll like a barrel. What lies on the floor holds on to it, and a trunk that has come down on its side stays there if it is not far over. Once a step, after all else. */
export function grip(f: Fall) {
  const x = f.x,
    o = f.o,
    s = f.size,
    props = f.low > 0 && x[1] - f.ground > (THICK[P.pelvis] + 0.06) * s // hips that rest on the knees: those slip away from under them
  const hx = x[0] - x[9],
    hz = x[2] - x[11],
    out = props && f.low > 0.12 ? (DEATH.slip * f.loose) / (long(hx, hz, 0) || 1) : 0
  for (let i = 0; i < 18; i++) {
    const k = i * 3
    if (props && f.loose > 0.5 && i >= P.thighL) {
      if (i !== P.thighL && i !== P.thighR) {
        x[k] += hx * out
        x[k + 2] += hz * out
        o[k] += hx * out
        o[k + 2] += hz * out
      }
      continue
    }
    const over = x[k + 1] - f.floor[i] - THICK[i] * s
    if (
      over > 0.012 ||
      f.floor[i] < -1e8 ||
      (f.swing[i === P.footR || i === P.toeR ? 1 : 0] >= 0 && i >= P.footL && i !== P.thighR && i !== P.calfR)
    )
      continue
    const dx = x[k] - o[k],
      dz = x[k + 2] - o[k + 2],
      d = long(dx, dz, 0)
    if (d < 1e-6) continue
    const back = Math.min(d, DEATH.grip * (i < 4 ? 1 : 0.8)) / d
    x[k] -= dx * back
    x[k + 2] -= dz * back
  }
  // How far over the trunk is: the height between the shoulders, as a share of their distance. At 1 it lies on its side.
  const l = P.armL * 3,
    r = P.armR * 3,
    up = Math.abs(x[l + 1] - x[r + 1]) / (long(x[l] - x[r], x[l + 1] - x[r + 1], x[l + 2] - x[r + 2]) || 1),
    chest = x[P.chest * 3 + 1] - f.ground
  // Nor does an arm hold it up like a post: the hand slips away outwards and the elbow folds.
  if (f.low > 0.05 && f.loose > 0 && chest > (up > 0.6 ? 0.29 : 0.2) * s)
    for (const a of ARMS) {
      const k = a * 3,
        h = k + 6,
        e = k + 3
      if (x[k + 1] - f.ground < 0.27 * s || x[h + 1] - f.floor[a + 2] - THICK[a + 2] * s > 0.02) continue
      const dx = x[h] - x[3],
        dz = x[h + 2] - x[5],
        n = (DEATH.slip * 1.5 * f.loose) / (long(dx, dz, 0) || 1)
      x[h] += dx * n
      x[h + 2] += dz * n
      o[h] += dx * n
      o[h + 2] += dz * n
      x[e + 1] -= 0.003 * f.loose
      x[e] += dx * n * 0.5
      x[e + 2] += dz * n * 0.5
    }
  // Nothing lifts the dead: the links push a folded body apart like a spring, and it would turn heels over head.
  if (f.way !== Way.Thrown || f.low > 0)
    for (let i = 0; i < 18; i++) {
      const k = i * 3 + 1,
        up = x[k] - o[k],
        most = i <= P.neck || i === P.thighL || i === P.thighR ? DEATH.rise[0] : DEATH.rise[1]
      if (up > most) o[k] = x[k] - most
    }
  const c = P.chest * 3
  if (x[c + 1] - f.floor[P.chest] > 0.3 * s || f.floor[P.chest] < -1e8) return
  if (up < 0.55) return
  const w = Math.min(1, (up - 0.55) / 0.2) * DEATH.lies
  for (const i of TRUNK) {
    const k = i * 3
    brake(x, o, k, w)
  }
}
/** Once its trunk is on something it comes to rest: all of it moves less and less. Else limbs that lie on each other push for seconds. Last of all in a step. */
export function settle(f: Fall, dt: number) {
  const x = f.x,
    o = f.o
  let down = f.borne
  for (const i of TRUNK)
    if (x[i * 3 + 1] - f.floor[i] - THICK[i] * f.size < 0.05 && f.floor[i] > -1e8) {
      down = true
      break
    }
  f.rest = down
    ? f.rest +
      (!f.borne && f.legs <= 0 && f.time < 1.7 && x[1] - f.floor[P.pelvis] > DEATH.sits * f.size ? dt * 0.2 : dt)
    : 0
  const u = Math.min(1, Math.max(0, (f.rest - DEATH.rest[0]) / (DEATH.rest[1] - DEATH.rest[0])))
  f.loose = 1 - u * u * (3 - 2 * u)
  if (!u) return
  const left = 0.1 + 0.9 * f.loose
  for (let k = 0; k < 54; k++) x[k] = o[k] + (x[k] - o[k]) * left
}
/** Takes so much of its way in this step from a point, and never turns it round. */
function brake(x: Float32Array, o: Float32Array, k: number, much: number) {
  const a = x[k] - o[k],
    b = x[k + 1] - o[k + 1],
    c = x[k + 2] - o[k + 2],
    d = long(a, b, c)
  if (d < 1e-7) return
  const g = Math.min(d, much) / d
  x[k] -= a * g
  x[k + 1] -= b * g
  x[k + 2] -= c * g
}
/** What is still up keeps its distance from the player, who may stand in the way. */
export function apart(f: Fall, p: { x: number; y: number; z: number }, far: number) {
  const x = f.x,
    o = f.o
  if (x[4] - p.y < 0.6 || x[4] - p.y > 2.4) return
  let dx = 0,
    dz = 0
  for (const i of HIGH) {
    const k = i * 3
    let ax = x[k] - p.x,
      az = x[k + 2] - p.z,
      d = long(ax, az, 0)
    if (d < 1e-3) {
      ax = -f.faceX * 1e-3
      az = -f.faceZ * 1e-3
      d = 1e-3 /* right on top of you: backwards */
    }
    if (d < far) {
      const q = ((far - d) / d) * 0.3
      if (Math.abs(ax * q) > Math.abs(dx)) dx = ax * q
      if (Math.abs(az * q) > Math.abs(dz)) dz = az * q
    }
  }
  if (dx || dz)
    for (let i = 0; i < 18; i++) {
      const k = i * 3
      if (f.legs > 0 && i >= P.footL && (i === P.footL || i === P.toeL || i === P.footR || i === P.toeR)) continue
      x[k] += dx
      x[k + 2] += dz
      o[k] += dx * 0.9
      o[k + 2] += dz * 0.9
    }
}
