// What a shot does to the gun in the hands, link by link: the gun goes back, that turns it up in the wrists, and that pushes the shoulder. Each link gets
// its share later than the one before and comes back slower, so they peak one after another and nothing stops all at once.
import { Spring, lerp } from '../player/spring.ts'

/** How a gun kicks through the arms. The first line is the gun, the others say what follows. */
export interface Chain {
  /** Back, up and roll of one shot, and how stiff the wrists are. */
  back: number
  up: number
  roll: number
  hz: number
  damp: number
  /** The share of climb and roll that comes only through the wrists, and how late, in seconds. */
  late: number
  lag: number
  /** What the shoulder does, at its furthest: metres back and up, radians up and roll. How fast it comes back, and how late it gets the blow. */
  shoulder: { back: number; lift: number; up: number; roll: number; hz: number; lag: number }
  /** How far behind the grip the gun turns, in metres: at the butt of a long gun, so that the grip goes up with the muzzle. In the wrist of a pistol: 0. */
  butt: number
}

/** The springs are stepped this finely, so that the motion is the same at any frame rate. */
const FINE = 1 / 240
/** Shot after shot, none is quite like the last one. Shares of the roll and of the way to the side, one after another. */
const VARY = [1, 0.7, 1.2, 0.85, 1.1, 0.65, 0.95, 1.25, 0.75] as const

export function createRecoil() {
  const back = new Spring(6, 0.55),
    climb = new Spring(5, 0.5),
    twist = new Spring(4.5, 0.5),
    side = new Spring(5, 0.5),
    push = new Spring(2.4, 1),
    heel = new Spring(2.4, 1)
  const springs = [back, climb, twist, side, push, heel] as const
  // What is still on its way to a link, as speed that it is going to get. `n`: the number of the shot.
  const wait = { climb: 0, twist: 0, push: 0, heel: 0 },
    kept = new Float64Array(springs.length * 2 + 4)
  let lag = 0.02,
    slow = 0.05,
    gain = 1,
    n = 0

  /** What comes through to the next link in this time: half of it before the springs move and half after, or a slow picture would be a little ahead. */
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

  const me = {
    /** Where all of it has the gun now: metres back and up, radians up, to the side and of roll. */
    z: 0,
    y: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    /** Another gun in the hands, or, if it is `still` the same one, other numbers for it: then what a shot has set going goes on. */
    take(k: Chain, still = false) {
      if (still) hold()
      back.hz = k.hz
      back.damp = climb.damp = twist.damp = k.damp
      climb.hz = k.hz * 0.85
      twist.hz = side.hz = k.hz * 0.8
      side.damp = 0.5
      push.hz = heel.hz = k.shoulder.hz
      lag = k.lag
      slow = k.shoulder.lag
      // How far the shoulder goes for a blow of 1, so that the numbers of a gun are the way it really goes.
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
    /** `give` and `rise`: how much of the way back and of the climb this shot has, `more`: how much it had if it threw the gun all the way.
     *  `yaw`: how far the view goes to the side with it. */
    fire(k: Chain, give: number, rise: number, yaw: number, more = give) {
      const v = VARY[n++ % VARY.length]!,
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
      // A shot that finds the gun pinned back is one the shoulder takes: it feels more of it than one sees at the barrel.
      wait.push += gain * lerp(give, more, 0.45)
      wait.heel += gain * give * (yaw >= 0 ? 1 : -1) * v
    },
    jolt(z: number, up: number, roll: number) {
      back.v += z
      climb.v += up
      twist.v += roll
    },
    /** The shoulder has nothing to push against any more. */
    drop() {
      wait.push = wait.heel = 0
      push.v -= push.x * 36
    },
    step,
    /** Puts the pose together. Behind the sights the shoulder only pushes: what turns the gun or lifts it would take them out of line. */
    show(k: Chain, aimed: number) {
      const s = k.shoulder,
        p = push.x,
        free = 1 - aimed
      this.z = back.x + s.back * p * (1 - 0.5 * aimed)
      this.rx = climb.x + s.up * p * free
      this.ry = side.x
      this.rz = twist.x + s.roll * heel.x * free
      this.y = (this.rx * k.butt + s.lift * p) * free
    },
    /** The pose a frame from now, and all springs back where they were: whoever asks for the muzzle in a shot gets it where the next frame shows it. */
    ahead(dt: number, k: Chain, aimed: number) {
      hold()
      step(dt)
      this.show(k, aimed)
      putBack()
    },
    rest,
    /** A new run: its shots differ from each other the way those of the last one did. */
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
