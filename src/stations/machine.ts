import machine from './machine.json'

export const GATE = machine
const {
    slat: SLAT,
    bar: BAR,
    drum: DRUM,
    guide: GUIDE,
    chain: CHAIN,
    teeth: TEETH,
    motor: MOTOR,
    brake: BRAKE,
    run: RUN,
  } = GATE,
  TURN = 2 * Math.PI,
  G = 9.81

export const wheel = (teeth: number): number => CHAIN.pitch / (2 * Math.sin(Math.PI / teeth))
const box = TEETH.box.reduce((k, [a, b]) => (k * b) / a, 1)

export const RATIO = { box, all: (box * TEETH.big) / TEETH.small }

export const HINGES = SLAT.count + 1

export const radius = (b: number): number => DRUM.first + (SLAT.layer * b) / TURN

export const LAID: Float64Array = (() => {
  const a = new Float64Array(HINGES)
  for (let i = 1; i < HINGES; i++) {
    const o = a[i - 1],
      r = radius(o)
    let b = o + SLAT.pitch / r
    for (let k = 0; k < 8; k++) {
      const q = radius(b)
      b += (SLAT.pitch - Math.sqrt(r * r + q * q - 2 * r * q * Math.cos(b - o))) / q
    }
    a[i] = b
  }
  return a
})()

const MZ = GUIDE.z - DRUM.z,
  MY = GUIDE.y - DRUM.y,
  MD = Math.hypot(MZ, MY),
  MA = Math.atan2(MY, MZ) + TURN
const leaves = (r: number) => MA - Math.acos(r / MD)
const FIRST = leaves(radius(0))

const angle = (i: number, turn: number) => FIRST - turn + LAID[i]

function taut(turn: number, z: Float64Array, y: Float64Array): number {
  let b = turn
  for (let k = 0; k < 4; k++) b = turn + leaves(radius(b)) - FIRST
  const r = radius(b),
    a = leaves(r),
    tz = DRUM.z + r * Math.cos(a),
    ty = DRUM.y + r * Math.sin(a),
    far = Math.sqrt(MD * MD - r * r),
    dz = (GUIDE.z - tz) / far,
    dy = (GUIDE.y - ty) / far,
    p2 = SLAT.pitch * SLAT.pitch
  let i = 0
  for (; i < HINGES && LAID[i] <= b; i++) {
    const q = radius(LAID[i]),
      w = angle(i, turn)
    z[i] = DRUM.z + q * Math.cos(w)
    y[i] = DRUM.y + q * Math.sin(w)
  }
  const on = i
  for (let s = 0; i < HINGES; i++) {
    const oz = z[i - 1],
      oy = y[i - 1]
    if (s < far) {
      const ez = oz - tz,
        ey = oy - ty,
        along = ez * dz + ey * dy
      s = along + Math.sqrt(Math.max(0, p2 - (ez * ez + ey * ey - along * along)))
      if (s < far) {
        z[i] = tz + dz * s
        y[i] = ty + dy * s
        continue
      }
    }
    z[i] = GUIDE.z
    y[i] = oy - Math.sqrt(Math.max(0, p2 - (oz - GUIDE.z) ** 2))
  }
  return on
}
const Z = new Float64Array(HINGES),
  Y = new Float64Array(HINGES)

const hangs = (turn: number) => {
  taut(turn, Z, Y)
  return Y[HINGES - 1] - BAR.h
}
const find = (lift: number) => {
  let a = LAID[2],
    b = LAID[HINGES - 1]
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2
    if (hangs(m) < lift) a = m
    else b = m
  }
  return (a + b) / 2
}

const STANDING = Math.round((GUIDE.y - BAR.h) / SLAT.pitch)
export const LOOSE = STANDING * SLAT.play

export const SHUT = find(-LOOSE)

export const REST = SHUT - FIRST

export interface Moment {
  drum: number
  motor: number

  lift: number

  lag: number

  slack: number

  brake: number
  contact: number

  strain: number
}
export type Heard = 'contactor' | 'motor' | 'chain' | 'free' | 'slat' | 'off' | 'stop'
const RATE = 240,
  LAST = 6
interface Film {
  rows: number
  of: Record<keyof Moment, Float32Array>
  heard: { t: number; what: Heard }[]
  still: number
  speeds: { motor: number; drum: number; curtain: number }
}

function film(): Film {
  const rows = LAST * RATE + 1,
    make = () => new Float32Array(rows),
    of = {
      drum: make(),
      motor: make(),
      lift: make(),
      lag: make(),
      slack: make(),
      brake: make(),
      contact: make(),
      strain: make(),
    },
    heard: Film['heard'] = []

  const N = 6000,
    end = LAID[HINGES - 1],
    cell = (end - SHUT + 0.2) / N,
    table = new Float64Array(N + 1)
  for (let i = 0; i <= N; i++) table[i] = hangs(SHUT - 0.1 + i * cell)
  const reach = (d: number) => {
      const u = Math.min(N - 1.001, (d + 0.1) / cell),
        i = Math.floor(u)
      return table[i] + (table[i + 1] - table[i]) * (u - i)
    },
    pull = (d: number) => (reach(d + 0.012) - reach(d - 0.012)) / 0.024
  const small = wheel(TEETH.small) / RATIO.box,
    big = wheel(TEETH.big),
    sub = 20,
    dt = 1 / (RATE * sub),
    slat = SLAT.mass * G
  let drum = 0,
    wd = 0,
    motor = 0,
    wm = 0,
    lift = 0,
    v = 0,
    on = false,
    off = false,
    stuck = true,
    tight = false,
    held = 0,
    hung = -1,
    gaveWay = 0,
    bit = 0,
    sticks = 0,
    torn = 0,
    still = LAST,
    stopped = false,
    top = 0,
    lag = 0,
    vl = 0
  const say = (t: number, what: Heard) => heard.push({ t, what })
  say(0, 'contactor')
  for (let n = 0; n < rows * sub; n++) {
    const t = n * dt
    if (n % sub === 0) {
      const i = n / sub,
        slack = Math.max(0, Math.min(CHAIN.slack, CHAIN.slack - (motor * small - drum * big)))
      of.drum[i] = drum
      of.motor[i] = motor
      of.lift[i] = lift
      of.lag[i] = lag
      of.slack[i] = slack
      of.brake[i] = 1 - bit
      of.strain[i] = stuck ? sticks : 0
      of.contact[i] = off ? Math.max(0, 1 - (t - held) / 0.02) : Math.min(1, t / 0.02)
    }
    if (!on && !off && t >= RUN.late) {
      on = true
      say(t, 'motor')
    }

    const slip = (MOTOR.sync - wm) / MOTOR.sync,
      torque = on ? (2 * MOTOR.pull * slip * MOTOR.slip) / (slip * slip + MOTOR.slip * MOTOR.slip) : 0
    bit = off ? Math.min(1, Math.max(0, (t - held - BRAKE.late) / 0.02)) : Math.max(0, 1 - Math.max(0, t - 0.03) / 0.03)

    const ahead = motor * small - drum * big,
      fast = wm * small - wd * big
    const T =
      ahead > CHAIN.slack
        ? Math.max(0, CHAIN.stiff * (ahead - CHAIN.slack) + CHAIN.damp * fast)
        : ahead < 0
          ? Math.min(0, CHAIN.stiff * ahead + CHAIN.damp * fast)
          : 0
    if (!tight && T > 0) {
      tight = true
      say(t, 'chain')
    }

    const up = reach(drum),
      arm = pull(drum),
      gives = up - lift,
      count = Math.max(0, (GUIDE.y - BAR.h - lift) / SLAT.pitch),
      mass = BAR.mass + count * SLAT.mass

    const room = count * SLAT.play,
      F =
        gives > 0
          ? Math.max(0, RUN.stiff * gives + RUN.damp * (arm * wd - v))
          : gives < -room && !stuck && lift > 0
            ? Math.min(0, RUN.stiff * (gives + room) + RUN.damp * (arm * wd - v))
            : 0,
      loose = Math.min(1, Math.max(0, 1 + (up - Math.max(lift, 0)) / LOOSE)),
      load = F !== 0 ? F : loose * count * slat

    const drags =
        RUN.drag * (1 + 0.45 * Math.sin(lift * 23 + 1) + 0.35 * Math.sin(lift * 61) + 0.2 * Math.sin(lift * 137 + 2)),
      way = Math.tanh(v * 60)

    if (hung < 0 && lift > RUN.catch.lift && !gaveWay) hung = lift
    let hook = 0
    if (hung >= 0) {
      hook = Math.max(0, RUN.catch.stiff * (lift - hung) + 300 * v)
      const more = (Math.max(0, hook - RUN.catch.holds) / RUN.catch.creep) * dt
      hung += more
      gaveWay += more
      if (gaveWay > RUN.catch.most) {
        hung = -1
        hook = 0
        say(t, 'slat')
      }
    }
    const want =
        hung >= 0
          ? Math.min(RUN.catch.lag, (hook / RUN.catch.holds) * RUN.catch.lag)
          : stuck
            ? RUN.sticks.deep * torn
            : 0,
      firm = hung >= 0 || stuck
    vl += ((want - lag) * (firm ? 6000 : 2600) - vl * (firm ? 150 : 16)) * dt
    lag += vl * dt

    if (stuck) {
      const more = F - mass * G - RUN.sticks.holds
      sticks = Math.min(1, F / (mass * G + RUN.sticks.holds))
      torn += (Math.max(0, more) / RUN.sticks.creep / RUN.sticks.deep) * dt
      lift = (RUN.sticks.deep / 2) * torn
      v = Math.max(0, more) / RUN.sticks.creep / 2
      if (torn >= 1) {
        stuck = false
        say(t, 'free')
      }
    } else {
      v += ((F - mass * G - drags * way - hook) / mass) * dt
      lift += v * dt
      if (lift < 0) {
        lift = 0
        v = 0
      }
    }

    const J = DRUM.inertia + (LAID[HINGES - 1] ? (SLAT.count - count) * SLAT.mass * 0.014 : 0),
      grip = bit * BRAKE.torque + 0.35
    wd += ((T * big - load * arm - 1.5 * Math.tanh(wd * 20)) / J) * dt
    drum += wd * dt
    const back = T * small,
      push = torque - back * (back * wm > 0 ? 1 / MOTOR.good : MOTOR.good)

    const free = wm + (push / MOTOR.inertia) * dt,
      most = (grip / MOTOR.inertia) * dt
    wm = Math.abs(free) <= most ? 0 : free - Math.sign(free) * most
    motor += wm * dt
    if (on && lift >= RUN.limit) {
      on = false
      off = true
      held = t
      say(t, 'off')
    }
    if (off && !stopped && wm === 0) {
      stopped = true
      say(t, 'stop')
    }
    if (off) {
      top = Math.abs(v) > 0.004 || Math.abs(wd) > 0.03 ? t : top
      still = top
    }
  }
  const mid = Math.round(3.05 * RATE),
    rate = (k: 'motor' | 'drum' | 'lift') => (of[k][mid + 24] - of[k][mid - 24]) / (48 / RATE)
  return { rows, of, heard, still, speeds: { motor: rate('motor'), drum: rate('drum'), curtain: rate('lift') } }
}

export const FILM = film()
export const HEARD: readonly { t: number; what: Heard }[] = FILM.heard
export const when = (what: Heard): number => HEARD.find(h => h.what === what)!.t

export const STILL = FILM.still

export const OPEN = FILM.of.lift[FILM.rows - 1]
const KEYS = ['drum', 'motor', 'lift', 'lag', 'slack', 'brake', 'contact', 'strain'] as const

export function moment(t: number, out: Moment): Moment {
  const u = Math.min(FILM.rows - 1.001, Math.max(0, t) * RATE),
    i = Math.floor(u),
    f = u - i
  for (const k of KEYS) {
    const a = FILM.of[k]
    out[k] = a[i] + (a[i + 1] - a[i]) * f
  }
  return out
}

export const lifted = (t: number): number => {
  const u = Math.min(FILM.rows - 1.001, Math.max(0, t) * RATE),
    i = Math.floor(u),
    a = FILM.of.lift
  return a[i] + (a[i + 1] - a[i]) * (u - i)
}

export function hinges(m: Pick<Moment, 'drum' | 'lift'>, z: Float64Array, y: Float64Array): number {
  const last = HINGES - 1,
    foot = BAR.h + m.lift,
    close = SLAT.pitch - SLAT.play
  let turn = SHUT + m.drum,
    on = 0,
    first = 0
  for (let n = 0; n < 6; n++) {
    on = taut(turn, z, y)
    first = on
    while (first < last && z[first] !== GUIDE.z) first++
    const loose = foot - y[last],
      room = Math.max(0, last - first) * SLAT.play * 0.96,
      off = loose < 0 ? loose : Math.max(0, loose - room)
    if (Math.abs(off) < 1e-6) break
    turn += off / radius(turn)
  }
  for (let i = first; i <= last; i++) y[i] = Math.max(y[i], foot + (last - i) * close)
  return on
}

export const DRIVE = (() => {
  const R = wheel(TEETH.big),
    r = wheel(TEETH.small),
    dz = MOTOR.z - DRUM.z,
    long = CHAIN.links * CHAIN.pitch - CHAIN.slack
  let c = 0.5
  for (let i = 0; i < 40; i++) {
    const a = Math.asin((R - r) / c)
    c += (long - (2 * c * Math.cos(a) + R * (Math.PI + 2 * a) + r * (Math.PI - 2 * a))) / 2
  }
  const y = DRUM.y - Math.sqrt(c * c - dz * dz)
  return { R, r, c, y, z: MOTOR.z, lean: Math.asin((R - r) / c), down: Math.atan2(y - DRUM.y, dz) }
})()

export interface Axle {
  y: number
  z: number
}

export function roller(u: number, slack: number, out: Axle): Axle {
  const { R, r, c, lean, down } = DRIVE,
    all = CHAIN.links,
    p = CHAIN.pitch,
    straight = c * Math.cos(lean),
    a1 = down + Math.PI / 2 - lean,
    a2 = down - Math.PI / 2 + lean

  const s1 = straight + slack,
    w1 = r * (Math.PI - 2 * lean),
    s2 = straight + CHAIN.slack - slack
  let s = (((u % all) + all) % all) * p
  const line = (f: number, a: number, forth: boolean, loose: number) => {
    const g = forth ? f : 1 - f,
      ny = Math.sin(a),
      nz = Math.cos(a),
      by = DRUM.y + R * ny,
      bz = DRUM.z + R * nz,
      ey = DRIVE.y + r * ny,
      ez = DRIVE.z + r * nz

    const deep = Math.sqrt(4 * loose * straight) / Math.PI,
      k = ((deep * Math.PI) / straight) ** 2 / 4,
      all = 1 + k
    let h = g
    for (let i = 0; i < 4; i++)
      h -= (h * all - (k * Math.sin(4 * Math.PI * h)) / (4 * Math.PI) - g * all) / (all - k * Math.cos(4 * Math.PI * h))
    const bow = deep * Math.sin(Math.PI * h) ** 2
    out.y = by + (ey - by) * h + ny * bow
    out.z = bz + (ez - bz) * h + nz * bow
  }
  if (s < s1) {
    line(s / s1, a1, true, slack)
    return out
  }
  s -= s1
  if (s < w1) {
    const a = a1 - s / r
    out.y = DRIVE.y + r * Math.sin(a)
    out.z = DRIVE.z + r * Math.cos(a)
    return out
  }
  s -= w1
  if (s < s2) {
    line(s / s2, a2, false, CHAIN.slack - slack)
    return out
  }
  s -= s2
  const a = a2 - s / R
  out.y = DRUM.y + R * Math.sin(a)
  out.z = DRUM.z + R * Math.cos(a)
  return out
}
