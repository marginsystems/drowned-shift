import type { Model, Pose } from './assemble.ts'
import { smooth } from '../player/spring.ts'
import type { Reach } from './reach.ts'
import { breakOpen, UNLOCK, EJECT, LOCK, RELEASE } from './twinload.ts'

export interface Now {
  edgeLock?: number

  stage: string
  part: number
  empty: boolean

  since: number
  mag: number
  interval: number
  cycle: number

  spent?: number

  pair?: boolean

  jam?: boolean

  held?: number

  aimed?: number
  level?: number

  tuck?: number | undefined

  calm?: boolean

  lit?: boolean

  cutting?: boolean

  resumed?: boolean

  own?: Own
}

export interface Own {
  tip: number
  roll: number
  x: number
  y: number
  pace: number
}
export const SAME: Own = { tip: 0, roll: 0, x: 0, y: 0, pace: 0 }

export const TIP = 0.1,
  ROLL = 0.06
const ROUND = 0.02,
  PACE = 0.4

export function differ(n: number, out: Own, whole = true): Own {
  const at = (i: number) => {
    const s = Math.sin(n * 12.9898 + i * 78.233) * 43758.5453
    return (s - Math.floor(s)) * 2 - 1
  }
  if (whole) {
    out.tip = at(1)
    out.roll = at(2)
  }
  out.x = at(3)
  out.y = at(4)
  out.pace = at(5)
  return out
}

export const paced = (part: number, own: Own): number => part + PACE * own.pace * part * (1 - part)

const bow = (gone: number) => 4 * gone * (1 - gone) * ROUND

export const proud = (n: Now): boolean => (n.level ?? 0) > 0

export interface Cue {
  stage: string
  at: number
  what: Handled
  bare?: boolean
  own?: boolean
}
type Handled = 'drop' | 'knock' | 'spin' | 'throw'

export const SECOND = { smg: 0.54, carbine: 0.52, lmg: 0.56, harpoon: 0.5 },
  TWIRL = 0.16,
  SHUT = 0.56,
  SNAPS = 0.44
const TOSSED = 0.34,
  SHUT_BARE = 0.54
const DROP: Cue = { stage: 'out', at: TOSSED, what: 'drop', bare: true },
  knock = (at: number): Cue => ({ stage: 'end', at, what: 'knock', own: true })
export const FLUNG: Cue[] = [
  { stage: 'close', at: SHUT, what: 'throw', own: true, bare: false },
  { stage: 'close', at: SHUT_BARE, what: 'throw', own: true, bare: true },
]
export const CUES: Record<string, readonly Cue[]> = {
  sidearm: [{ stage: 'end', at: TWIRL, what: 'spin', own: true }],
  carbine: [DROP, knock(SECOND.carbine)],
  smg: [DROP, knock(SECOND.smg)],
  lmg: [knock(SECOND.lmg)],
  harpoon: [knock(SECOND.harpoon)],
  lever: FLUNG,
  flare: [{ stage: 'end', at: SNAPS, what: 'throw', own: true }],
  pump: [
    { stage: 'open', at: UNLOCK, what: 'knock' },
    { stage: 'open', at: EJECT, what: 'drop' },
    { stage: 'each', at: RELEASE, what: 'spin' },
    { stage: 'close', at: LOCK, what: 'throw' },
  ],
}

export type Offset = [number, number, number, number, number, number]

export interface Frame {
  gun: Pose
  aspect?: number
  hip?: readonly number[]
  out?: number | undefined
  arms?: Reach | null
  model?: Model | null
  part(name: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number): void
  hide(name: string, on: boolean): void

  hold(hand: 'left' | 'right', grip: string, k: number, x?: number, y?: number, z?: number): void

  open(hand: 'left' | 'right' | 'pinch', k: number): void

  spin(angle: number): void

  swap(name: string, other: string, on: boolean): void
}

export function key(t: number, ...at: [number, number][]): number {
  if (t <= at[0][0]) return at[0][1]
  for (let i = 1; i < at.length; i++)
    if (t <= at[i][0]) {
      const [a, x] = at[i - 1],
        [b, y] = at[i]
      return x + (y - x) * smooth((t - a) / (b - a))
    }
  return at[at.length - 1][1]
}

export const slam = (n: Now, long: number, open = 0.3): number =>
  n.since >= long ? 0 : n.since < long * open ? 1 : 1 - (n.since - long * open) / (long * (1 - open))

function tip(n: Now, f: Frame, to: Partial<Pose>, differs = 1) {
  if (n.calm) {
    if (n.stage !== 'none') low(n, f)
    return
  }

  const k = racks(n)
    ? over(n)
    : n.stage === 'out' || n.stage === 'open'
      ? key(n.part, [0, 0], [0.6, 1])
      : n.stage === 'end' || n.stage === 'close'
        ? key(n.part, [0, 1], [n.empty && n.stage === 'end' ? 0.04 : 0.25, 1], [1, 0])
        : n.stage === 'none'
          ? 0
          : 1
  const own = n.own ?? SAME
  for (const c in to) f.gun[c as keyof Pose] += to[c as keyof Pose]! * k * (1 + TIP * own.tip * differs)
  f.gun.rz += ROLL * own.roll * k * differs
}

function alone(n: Now, f: Frame, from: number, to: number, share: number, size = 1) {
  const u =
    n.stage === 'out'
      ? ((n.part - from) / (1 - from)) * share
      : n.stage === 'in'
        ? share + (n.part / to) * (1 - share)
        : 0
  if (u <= 0 || u >= 1) return
  const k = Math.sin(u * Math.PI) * size,
    rock = Math.sin(u * Math.PI * 2) * k
  f.gun.rz -= 0.17 * k
  f.gun.ry += 0.07 * k
  f.gun.y += 0.012 * k
  f.gun.x -= 0.006 * k
  f.gun.rx += 0.06 * rock
  f.gun.z += 0.008 * rock
}

export function glance(n: Now, f: Frame, size = 1): void {
  if (n.mag > 0 || (!n.empty && n.stage !== 'none') || (n.stage !== 'none' && n.stage !== 'out')) return
  const was = key(n.since, [0.14, 0], [0.3, 1], [0.8, 1], [1.3, 0]),
    k =
      (n.stage === 'none'
        ? was
        : Math.max(was * key(n.part, [0.05, 1], [0.7, 0]), key(n.part, [0, 0], [0.24, 0.6], [0.7, 0]))) *
      (1 - (n.aimed ?? 0)) *
      size
  f.gun.rz += 0.42 * k
  f.gun.ry += 0.2 * k
  f.gun.rx += 0.1 * k
  f.gun.y += 0.02 * k
  f.gun.x -= 0.02 * k
}

function magazine(n: Now, f: Frame, way: 'drop' | 'rock' | 'slap', pull: Three, toss: Three) {
  let gone = 0,
    reach = 0,
    flown = -1,
    lean = 0,
    under = 0,
    palm = 0
  if (n.stage === 'out') {
    if (n.empty && way !== 'drop') {
      reach = key(n.part, [0.04, 0], [0.9, 1])
      gone = key(n.part, [0, 0], [0.4, 1])
      flown = Math.min(1, Math.max(0, (n.part - TOSSED) / 0.56))
      const flick = key(n.part, [0.1, 0], [0.52, 1], [1, 0]),
        back = key(n.part, [0, 0], [0.18, 1], [0.52, 0])
      f.gun.rz -= 0.4 * flick - 0.12 * back
      f.gun.ry += 0.14 * flick
      f.gun.x -= 0.02 * flick
      f.gun.y += 0.012 * flick
    } else {
      reach = key(n.part, [0, 0], [0.5, 1])
      gone = key(n.part, [0.5, 0], [1, 1])
    }
    lean = gone * 0.25
  } else if (n.stage === 'in') {
    reach = 1
    gone =
      way === 'drop'
        ? key(n.part, [0, 1], [0.7, 0.16], [0.86, 0.13], [1, 0])
        : way === 'rock'
          ? key(n.part, [0, 1], [0.6, 0.12], [0.72, 0.05], [0.84, 0.05], [1, 0])
          : key(n.part, [0, 1], [0.6, 0.12], [0.72, 0])
    lean = way === 'rock' ? key(n.part, [0, 0.25], [0.5, 0.3], [0.84, 0.3], [1, 0]) : gone * 0.25
    under = way === 'drop' ? key(n.part, [0.52, 0], [0.74, 1]) : way === 'slap' ? key(n.part, [0.56, 0], [0.78, 1]) : 0
    palm = way === 'slap' ? key(n.part, [0.56, 0], [0.8, 1], [0.94, 0]) : 0
  } else if (n.stage === 'rack') reach = key(n.part, [0, 1], [0.36, 0])
  else if (n.stage === 'end' && way === 'slap' && proud(n)) {
    reach = n.empty ? key(n.part, [0, 0], [0.34, 1], [0.6, 1], [0.98, 0]) : key(n.part, [0.6, 1], [0.98, 0])
    palm = key(n.part, [0.04, 0], [0.32, 1], [0.44, 1], [SECOND.smg, 0])
    const felt = key(n.part, [0.52, 0], [0.58, 1], [0.86, 0])
    f.gun.y += 0.012 * felt
    f.gun.rx += 0.03 * felt
  } else if (n.stage === 'end')
    reach = n.empty || way === 'drop' ? 0 : proud(n) ? key(n.part, [0, 1], [0.24, 0]) : key(n.part, [0.1, 1], [0.8, 0])
  const own = n.own ?? SAME,
    x = pull[0] * gone + own.x * bow(gone),
    y = pull[1] * gone + own.y * bow(gone),
    z = pull[2] * gone

  f.part('next', x, y, z, lean)
  if (flown >= 0 && flown < 1)
    f.part(
      'mag',
      toss[0] * flown * flown,
      pull[1] * 1.5 * flown + toss[1] * flown * flown,
      pull[2] * flown + toss[2] * flown * flown,
      1.1 * flown * flown,
      0,
      1.7 * flown * flown,
    )
  else f.part('mag', x, y, z, lean)
  f.hide('mag', flown >= 1)
  spent(n, f)
  if (n.stage === 'rack' || n.stage === 'end') under = way === 'rock' ? 0 : 1
  f.hold('left', 'mag', reach * (1 - under))
  f.hold('left', 'foot', reach * under, 0, -0.05 * palm, 0)
  alone(n, f, 0.6, 0.85, 0.2)

  const down =
    n.stage === 'out'
      ? key(n.part, [0.4, 0], [0.56, 1], [0.8, 0])
      : n.stage === 'in'
        ? key(n.part, [0.62, 0], [0.86, 0.8], [1, 0])
        : 0
  f.gun.y -= 0.011 * down
  f.gun.rx -= 0.035 * down
  return reach
}

export const spent = (n: Now, f: Frame): void =>
  f.hide('ammo', n.mag === 0 && (n.stage === 'none' || n.stage === 'out'))

type Three = [number, number, number]
interface ByOne {
  hand: Three
  turn: Three
  shell: Three
  out: Three
  push: Three
  into: Three
}

function rounds(n: Now, f: Frame, at: ByOne) {
  let there = 0,
    away = 0,
    home = 0
  if (n.stage === 'open') {
    there = key(n.part, [0.05, 0], [1, 1])
    away = there
  } else if (n.stage === 'each') {
    there = 1
    away = key(n.part, [0, 1], [0.42, 0], [0.74, 0], [1, 1])
    home = key(n.part, [0.42, 0], [0.62, 1], [0.8, 0])
  } else if (n.stage === 'close') {
    there = proud(n) ? key(n.part, [0.6, 1], [0.96, 0]) : key(n.part, [0, 1], [0.38, 0])
    away = proud(n) ? key(n.part, [0.6, 1], [0.98, 0]) : key(n.part, [0, 1], [0.4, 0])
  }
  const { hand, turn, shell, out, push, into } = at,
    own = n.own ?? SAME,
    bx = own.x * bow(away),
    by = own.y * bow(away),
    off = (i: number) => (i === 0 ? bx : i === 1 ? by : 0),
    go = (i: number) => out[i] * away + push[i] * home + off(i)
  f.part(
    'left',
    hand[0] * there + go(0),
    hand[1] * there + go(1),
    hand[2] * there + go(2),
    turn[0] * there,
    turn[1] * there,
    turn[2] * there,
  )

  f.swap('left', 'pinch', n.stage === 'each')
  f.part('pinch', shell[0] + go(0), shell[1] + go(1), shell[2] + go(2))

  const sunk = n.stage === 'each' ? key(n.part, [0.42, 0], [0.6, 1]) : 0,
    lies = (i: number) => shell[i] + out[i] * away + into[i] * sunk + off(i)
  f.hide('shell', !(n.stage === 'each' && n.part < 0.74))
  f.part('shell', lies(0), lies(1), lies(2))
  f.open('left', there)
  f.open('pinch', n.stage === 'each' ? key(n.part, [0.5, 0], [0.72, 0.5], [1, 0]) : 0)
  return there
}

export function stroke(n: Now, long: number, wait: number): { open: number; rock: number } {
  const t =
      n.stage === 'close'
        ? (n.part - wait) / (1 - wait)
        : n.since < 1.2 && n.stage === 'none'
          ? (n.since - n.cycle) / long
          : 2,
    rock = n.calm && n.stage === 'none' ? 0 : key(t, [0, 0], [0.38, 1], [0.49, 1], [0.95, 0])
  if (n.stage === 'none' ? n.mag > 0 : !n.empty) return { open: rock, rock }
  return n.stage === 'close'
    ? { open: key(t, [0.3, 1], [0.95, 0]), rock: key(t, [0, 0], [0.3, 0.7], [0.95, 0]) }
    : { open: key((n.since - n.cycle) / long, [0, 0], [0.38, 1]), rock: n.stage === 'none' ? rock : 0 }
}

const beside = (n: Now): number => (n.stage === 'none' ? (n.tuck ?? 0) : 0)

const thrown = (n: Now): number =>
  n.empty ? key(n.part, [0.34, 1], [SHUT_BARE, 0]) : key(n.part, [0.1, 0], [0.3, 1], [0.38, 1], [SHUT, 0])
export function fling(n: Now, f: Frame, size: number): void {
  const k = key(n.part, [0, 0], [0.16, -0.12], [0.48, 1], [0.95, 0]) * size
  f.gun.rx += 0.16 * k
  f.gun.y += 0.018 * k
  f.gun.z -= 0.02 * k
}

function blow(n: Now, at: number) {
  const on = n.stage === 'end' && proud(n)
  HIT.there = on ? key(n.part, [at - 0.38, 0], [at - 0.05, 1], [at + 0.08, 1], [at + 0.44, 0]) : 0
  HIT.back = on ? key(n.part, [at - 0.42, 0], [at - 0.2, 1], [at - 0.1, 1], [at, 0]) : 0
  HIT.felt = on ? key(n.part, [at - 0.02, 0], [at + 0.04, 1], [at + 0.3, 0]) : 0
  return HIT
}
const HIT = { there: 0, back: 0, felt: 0 }

function slap(n: Now, f: Frame, at: number) {
  const { there, back, felt } = blow(n, at),
    own = n.own ?? SAME
  f.hold('left', 'slap', there, -0.045 * back, 0.012 * own.y, 0.02 * own.x)
  f.gun.x += 0.012 * felt
  f.gun.rz += 0.1 * felt
  f.gun.ry -= 0.04 * felt
}

const over = (n: Now): number =>
  n.stage === 'rack'
    ? key(n.part, [0, 0], [0.3, 1])
    : n.stage === 'end' && n.empty
      ? key(n.part, [0, 1], [0.35, 0])
      : n.stage === 'clear'
        ? key(n.part, [0, 0], [REACHED, 1])
        : n.stage === 'back'
          ? key(n.part, [0, 1], [1, 0])
          : 0
export const racks = (n: Now): boolean => n.stage === 'clear' || n.stage === 'back'

export function low(n: Now, f: Frame): void {
  const k = racks(n)
    ? over(n)
    : n.stage === 'out' || n.stage === 'open'
      ? key(n.part, [0, 0], [0.9, 1])
      : n.stage === 'end' || n.stage === 'close'
        ? key(n.part, [0.3, 1], [1, 0])
        : 1
  f.gun.y -= 0.5 * k
  f.gun.z += (f.out ?? 0) * k
  f.gun.rx -= 0.3 * k
}

const CAUGHT = 0.5,
  REACHED = 0.42,
  LETS_GO = 0.86

export const caught = (n: Now): number =>
  n.stage === 'clear'
    ? key(n.part, [REACHED, CAUGHT], [0.74, 1], [LETS_GO, 1], [1, 0])
    : !n.jam
      ? 0
      : n.stage === 'out'
        ? key(n.part, [0.5, CAUGHT], [0.7, 0])
        : CAUGHT

export function workLever(n: Now, f: Frame, open: number, rock: number): void {
  const k = rock * (1 - beside(n))
  f.part('lever', 0, 0, 0, 0.95 * open)
  f.part('bolt', 0, 0, n.calm ? 0 : 0.02 * open)
  f.part('hammer', 0, 0, 0, n.since < n.cycle ? -0.7 : open * 0.2)
  f.gun.rx += k * 0.13
  f.gun.rz += k * 0.1
  f.gun.y -= k * 0.012
  f.gun.z += k * 0.02
}

const ran = (n: Now) => (n.stage === 'back' ? 1 : n.stage === 'clear' && n.part > LETS_GO ? 1 - caught(n) : 0)

function reachOver(n: Now, f: Frame, left: number) {
  const k = over(n)
  if (k <= 0) return
  f.hold('right', 'bolt', k, 0, 0, left)
  f.gun.rz += 0.85 * k
  f.gun.ry -= 0.3 * k
  f.gun.y -= 0.02 * k
}

export const tallySlide = (n: Now): number =>
  n.stage === 'rack'
    ? key(n.part, [0.6, n.empty ? 1 : 0], [0.82, 1.22], [0.92, 1.22], [1, 0])
    : Math.max(slam(n, 0.075, 0.45), n.mag === 0 && n.stage !== 'end' ? 1 : 0, caught(n))

export const MOVES: Record<string, (n: Now, f: Frame) => void> = {
  sidearm(n, f) {
    tip(n, f, { rz: -0.62, ry: 0.4, rx: 0.34, y: 0.115, x: -0.05, z: -0.03 })
    magazine(n, f, 'drop', [0, -0.24, 0.06], [-0.14, 0.02, -0.05])
    glance(n, f, 0.75)
    f.part('bolt', 0, 0, tallySlide(n) * 0.034)
    const phase = n.stage === 'rack' ? n.part : n.stage === 'end' ? 1 + n.part : 0
    const slide = key(phase, [0.36, 0], [0.62, 1], [0.84, 1], [1.12, 0])
    f.hold('left', 'slide', racks(n) ? over(n) : slide, 0, 0, ran(n) * 0.034)
    const flick = racks(n)
      ? over(n)
      : (n.stage === 'rack'
          ? key(n.part, [0, 0], [0.8, 1], [1, 0.75])
          : n.stage === 'end'
            ? key(n.part, [0, 0.75], [0.3, 0])
            : 0) * (proud(n) ? 0.4 : 1)
    f.gun.rz += 0.5 * flick
    f.gun.ry -= 0.16 * flick
    f.gun.rx += 0.1 * flick
    f.gun.y -= 0.03 * flick
    if (n.stage !== 'end' || !proud(n)) return

    const away = key(n.part, [0, 0], [0.2, 1], [0.7, 1], [1, 0]),
      k = key(n.part, [0, 0], [0.26, 1], [0.74, 1], [1, 0])
    f.spin(key(n.part, [TWIRL, 0], [0.86, Math.PI * 2]))
    f.hold('right', 'twirl', k)
    f.part('left', -0.16 * away, -0.2 * away, 0.06 * away)
    f.open('left', away)
    f.gun.y += 0.035 * k
    f.gun.x -= 0.03 * k
    f.gun.z -= 0.24 * k
    f.gun.ry += 0.3 * k
  },
  pump(n, f) {
    breakOpen(n, f)
    if (n.calm && n.stage !== 'none') low(n, f)
  },
  carbine(n, f) {
    tip(n, f, { rz: -0.78, ry: 0.62, rx: 0.2, x: -0.03, y: 0.1, z: -0.03 })
    magazine(n, f, 'rock', [0, -0.24, 0.02], [-0.16, 0, -0.06])
    glance(n, f, 0.25)
    slap(n, f, SECOND.carbine)

    const pull = n.stage === 'rack' ? key(n.part, [0.3, 1], [0.6, 1.12], [0.86, 1.12], [1, 0]) : 0
    f.part(
      'bolt',
      0,
      0,
      Math.max(slam(n, 0.1, 0.35), n.mag === 0 && n.stage !== 'end' ? 1 : 0, pull, caught(n)) * 0.062,
    )
    reachOver(n, f, racks(n) ? ran(n) * 0.062 : n.stage === 'end' ? 0.069 : n.part > 0.86 ? (1.12 - pull) * 0.062 : 0)
  },
  smg(n, f) {
    tip(n, f, { rz: -0.72, ry: 0.62, rx: 0.22, x: -0.03, y: 0.12, z: -0.04 })
    magazine(n, f, 'slap', [0, -0.26, 0.03], [-0.16, 0, -0.06])
    const pull = n.stage === 'rack' ? key(n.part, [0.3, 0], [0.6, 1], [0.86, 1], [1, 0]) : 0
    f.part('bolt', 0, 0, Math.max(slam(n, 0.068, 0.4), pull, caught(n)) * 0.06)
    reachOver(n, f, racks(n) ? ran(n) * 0.06 : n.stage === 'end' ? 0.06 : n.part > 0.86 ? (1 - pull) * 0.06 : 0)
  },
  lever(n, f) {
    tip(n, f, { rz: -0.25, ry: 0.5, rx: 0.12, x: -0.01, y: 0.045 })
    rounds(n, f, {
      hand: [-0.055, -0.018, 0.2],
      turn: [0, -0.3, -0.6],
      shell: [0.007, 0.118, -0.031],
      out: [-0.15, -0.14, 0.05],
      push: [0.012, 0, -0.025],
      into: [0.0204, 0, -0.0425],
    })
    const solo = n.stage === 'close' && proud(n),
      { open, rock } = solo ? { open: thrown(n), rock: 0 } : stroke(n, 0.4, 0)
    if (solo) fling(n, f, 1.15)
    workLever(n, f, open, rock)
    f.part('right', 0, -0.045 * open, -0.045 * open, 0.4 * open)
  },
  lmg(n, f) {
    tip(n, f, { rz: -0.24, ry: 0.62, rx: 0.12, x: 0.01, y: 0.075 }, 0.35)
    const open =
      n.stage === 'out' ? key(n.part, [0.15, 0], [0.4, 1]) : n.stage === 'in' ? key(n.part, [0.88, 1], [1, 0]) : 0
    let gone = 0,
      reach = 0
    if (n.stage === 'out') {
      reach = key(n.part, [0.4, 0], [0.62, 1])
      gone = key(n.part, [0.66, 0], [1, 1])
    } else if (n.stage === 'in') {
      reach = key(n.part, [0.66, 1], [0.84, 0])
      gone = key(n.part, [0.1, 1], [0.54, 0.06], [0.64, 0])
    }
    const lid =
        n.stage === 'out'
          ? key(n.part, [0, 0], [0.14, 1], [0.24, 1], [0.44, 0])
          : n.stage === 'in'
            ? key(n.part, [0.68, 0], [0.86, 1])
            : n.stage === 'rack'
              ? key(n.part, [0, 1], [0.3, 0])
              : n.stage === 'end' && !n.empty
                ? proud(n)
                  ? key(n.part, [0.64, 1], [1, 0])
                  : key(n.part, [0.08, 1], [0.4, 0])
                : 0,
      own = n.own ?? SAME
    f.part('cover', 0, 0, 0, 1.15 * open)
    f.part('mag', -0.14 * gone + own.x * bow(gone), -0.26 * gone + own.y * bow(gone), 0.06 * gone, 0, 0, 0.4 * gone)

    const shuts = n.stage === 'in' || n.stage === 'rack' || n.stage === 'end'
    f.part('lid', 0, 0, 0, Math.min(1.15 * open, shuts ? 0.26 : 0.3))
    f.hold('left', 'lid', shuts ? 0 : lid)
    f.hold('left', 'box', reach)
    const pull = n.stage === 'rack' ? key(n.part, [0.3, 0], [0.6, 1], [0.86, 1], [1, 0]) : 0,
      k = over(n)
    f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.4), pull, caught(n)) * 0.075)
    f.hold(
      'right',
      'bolt',
      k,
      0,
      0,
      racks(n) ? ran(n) * 0.075 : n.stage === 'end' ? 0.075 : n.part > 0.86 ? (1 - pull) * 0.075 : 0,
    )
    alone(n, f, 0.8, 0.45, 0.2, 0.75)
    spent(n, f)

    const blows = blow(n, SECOND.lmg)
    f.hold('left', 'shut', shuts ? Math.max(lid, blows.there) : 0, 0, 0.025 * blows.back, 0.02 * own.x * blows.there)
    if (n.stage === 'none' && n.since < 0.12 && !n.calm)
      f.part('mag', 0, slam(n, 0.1) * 0.003, 0, 0, 0, slam(n, 0.1) * 0.02)
  },
  harpoon(n, f) {
    tip(n, f, { rx: 0.1, ry: 0.78, rz: -0.12, y: 0.045, x: 0.05, z: 0.1 })

    const away = n.stage === 'out' ? 1 : n.stage === 'in' ? key(n.part, [0.1, 1], [0.55, 0.55], [1, 0]) : 0,
      side = n.stage === 'out' ? 1 : n.stage === 'in' ? key(n.part, [0, 1], [0.5, 0]) : 0,
      own = n.own ?? SAME
    f.hide('round', n.mag === 0 && (n.stage === 'none' || n.stage === 'out'))
    f.part('round', -0.1 * side + own.x * bow(side), -0.24 * side + own.y * bow(side), -0.26 * away, -0.4 * side)
    const reach =
      n.stage === 'out'
        ? key(n.part, [0.1, 0], [1, 1])
        : n.stage === 'in'
          ? 1
          : n.stage === 'rack'
            ? key(n.part, [0, 1], [1, 0.6])
            : n.stage === 'end'
              ? key(n.part, [0, n.empty ? 0.6 : 1], [proud(n) ? 0.3 : 0.7, 0])
              : 0
    f.hold('left', 'spear', reach)
    slap(n, f, SECOND.harpoon)
    f.part('bolt', 0, 0, n.mag === 0 ? 0 : 0.03, 0)
  },
  flare(n, f) {
    tip(n, f, { rz: 0.25, rx: 0.12, y: 0.03, x: -0.03, z: 0.02 })
    const flick = n.stage === 'end' && proud(n),
      own = n.own ?? SAME,
      open =
        n.stage === 'out'
          ? key(n.part, [0.1, 0], [0.55, 1])
          : n.stage === 'in'
            ? 1
            : n.stage === 'end'
              ? flick
                ? key(n.part, [0.3, 1], [SNAPS, 0])
                : key(n.part, [0.1, 1], [0.35, 0])
              : 0
    f.part('barrel', 0, 0, 0, -0.95 * open)
    f.gun.rx += open * 0.3

    if (flick) {
      const k = key(n.part, [0.04, 0], [0.26, -1], [0.46, 1], [0.9, 0])
      f.gun.rx += 0.4 * k
      f.gun.y += 0.04 * k
      f.gun.rz -= 0.25 * k
      f.gun.z -= 0.02 * k
    }

    const slide =
        n.stage === 'out'
          ? key(n.part, [0.5, 0], [1, 1]) * 0.16
          : n.stage === 'in'
            ? key(n.part, [0.5, 1], [0.86, 0]) * 0.085
            : 0,
      belt = n.stage === 'in' ? key(n.part, [0, 1], [0.5, 0]) : 0
    const x = own.x * bow(belt),
      y = own.y * bow(belt)
    f.part('shell', -0.1 * belt + x, -0.181 * belt + y, slide - 0.116 * belt, n.stage === 'out' ? slide * -5 : 0)
    f.hide('shell', (n.mag === 0 && n.stage === 'none') || (n.stage === 'out' && n.part > 0.92))
    const reach =
      n.stage === 'out'
        ? key(n.part, [0.1, 0], [0.8, 1])
        : n.stage === 'in'
          ? 1
          : n.stage === 'end'
            ? key(n.part, [0, 1], [flick ? 0.24 : 0.6, 0])
            : 0

    const down = n.stage === 'out' ? key(n.part, [0, 0], [0.12, 1]) : belt
    f.part('next', -0.1 * down + x, -0.181 * down + y, n.stage === 'in' ? slide - 0.116 * belt : -0.031 * down)
    const push = n.stage === 'in' ? key(n.part, [0.3, 0], [0.6, 1]) : n.stage === 'end' ? 1 : 0
    f.hold('left', 'shell', reach * (1 - push))
    f.hold('left', 'push', reach * push)
    f.part('hammer', 0, 0, 0, n.since < 0.25 || n.mag === 0 ? -0.6 : 0)
  },
}
