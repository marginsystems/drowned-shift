import { Spring, lerp } from '../player/spring.ts'

interface Push {
  back: number
  lift: number
  up: number
  roll: number
  hz: number
  lag: number
}

export interface Chain {
  back: number
  up: number
  roll: number
  hz: number
  damp: number

  late: number
  lag: number

  shoulder: Push

  butt: number
}

export interface Recoil {
  z: number
  y: number
  rx: number
  ry: number
  rz: number
  take(k: Chain, still?: boolean): void
  fire(k: Chain, give: number, rise: number, yaw: number, more?: number): void
  jolt(this: void, z: number, up: number, roll: number): void
  drop(): void
  step(dt: number): void
  show(k: Chain, aimed: number): void
  ahead(dt: number, k: Chain, aimed: number): void
  rest(): void
  anew(): void
}

const FINE = 1 / 240

const VARY = [1, 0.7, 1.2, 0.85, 1.1, 0.65, 0.95, 1.25, 0.75] as const

export function createRecoil(): Recoil {
  const back = new Spring(6, 0.55),
    climb = new Spring(5, 0.5),
    twist = new Spring(4.5, 0.5),
    side = new Spring(5, 0.5),
    push = new Spring(2.4, 1),
    heel = new Spring(2.4, 1)
  const springs = [back, climb, twist, side, push, heel] as const

  const wait = { climb: 0, twist: 0, push: 0, heel: 0 },
    kept = new Float64Array(springs.length * 2 + 4)
  let lag = 0.02,
    slow = 0.05,
    gain = 1,
    n = 0

  function pass(a: number, b: number) {
    climb.v += wait.climb * a
    twist.v += wait.twist * a
    push.v += wait.push * b
    heel.v += wait.heel * b
  }
  function fine(dt: number) {
    const a = 1 - Math.exp(-dt / lag),
      b = 1 - Math.exp(-dt / slow)
    pass(a / 2, b / 2)
    for (const s of springs) s.step(dt)
    pass(a / 2, b / 2)
    wait.climb *= 1 - a
    wait.twist *= 1 - a
    wait.push *= 1 - b
    wait.heel *= 1 - b
  }
  function step(dt: number) {
    const parts = Math.max(1, Math.ceil(dt / FINE - 1e-6))
    for (let i = 0; i < parts; i++) fine(dt / parts)
  }
  function rest() {
    for (const s of springs) s.rest()
    wait.climb = wait.twist = wait.push = wait.heel = 0
  }

  const me: Recoil = {
    z: 0,
    y: 0,
    rx: 0,
    ry: 0,
    rz: 0,

    take(k, still = false) {
      if (still) hold()
      back.hz = k.hz
      back.damp = climb.damp = twist.damp = k.damp
      climb.hz = k.hz * 0.85
      twist.hz = side.hz = k.hz * 0.8
      side.damp = 0.5
      push.hz = heel.hz = k.shoulder.hz
      lag = k.lag
      slow = k.shoulder.lag

      rest()
      wait.push = 1
      let most = 0
      for (let t = 0; t < 0.6; t += FINE) {
        fine(FINE)
        most = Math.max(most, push.x)
      }
      gain = 1 / most
      rest()
      if (still) putBack()
      this.show(k, 0)
    },

    fire(k, give, rise, yaw, more = give) {
      const v = VARY[n++ % VARY.length],
        up = k.up * 17 * rise,
        roll = k.roll * 24 * (yaw >= 0 ? 1 : -1) * give * v
      back.x += k.back * 0.65 * give
      back.v += k.back * 14 * give
      climb.x += k.up * 0.45 * rise
      climb.v += up * (1 - k.late)
      wait.climb += up * k.late * 1.35
      twist.v += roll * (1 - k.late)
      wait.twist += roll * k.late * 1.35
      side.v += yaw * 13 * side.hz * give * v

      wait.push += gain * lerp(give, more, 0.45)
      wait.heel += gain * give * (yaw >= 0 ? 1 : -1) * v
    },
    jolt(z, up, roll) {
      back.v += z
      climb.v += up
      twist.v += roll
    },

    drop() {
      wait.push = wait.heel = 0
      push.v -= push.x * 36
    },
    step,

    show(k, aimed) {
      const s = k.shoulder,
        p = push.x,
        free = 1 - aimed
      this.z = back.x + s.back * p * (1 - 0.5 * aimed)
      this.rx = climb.x + s.up * p * free
      this.ry = side.x
      this.rz = twist.x + s.roll * heel.x * free
      this.y = (this.rx * k.butt + s.lift * p) * free
    },

    ahead(dt, k, aimed) {
      hold()
      step(dt)
      this.show(k, aimed)
      putBack()
    },
    rest,

    anew() {
      rest()
      n = 0
    },
  }
  function keep(s: Spring, i: number) {
    kept[i * 2] = s.x
    kept[i * 2 + 1] = s.v
  }
  function restore(s: Spring, i: number) {
    s.x = kept[i * 2]!
    s.v = kept[i * 2 + 1]!
  }
  function hold() {
    springs.forEach(keep)
    kept[12] = wait.climb
    kept[13] = wait.twist
    kept[14] = wait.push
    kept[15] = wait.heel
  }
  function putBack() {
    springs.forEach(restore)
    wait.climb = kept[12]!
    wait.twist = kept[13]!
    wait.push = kept[14]!
    wait.heel = kept[15]!
  }
  return me
}
