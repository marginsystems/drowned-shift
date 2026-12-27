// The reloads of the guns that the arms of reach.ts hold. moves.ts has those of all others, and what is the same for both.
//
// One clock runs through a whole reload, and everything is a mark on it: where the gun is before the eye, where its parts are, what each hand takes.
// The stages of action.ts drive the clock, so the picture can never say anything else than the numbers do.
import { FLUNG, ROLL, SAME, SHORT, TIP, TWIRL, beside, caught, fling, glance, key, over, proud, racks, slam, spent, stroke, thrown, type Cue, type Frame, type Now, type Own } from './moves.ts'
import { through, type Key, type Mark, type P } from './reach.ts'

/** One clock through a reload, one for each stage: out 0 to 1, in 1 to 2, rack 2 to 3 (only of an empty gun), end 3 to 4 (else 2 to 3). Rounds one by one: open 0 to 1, each 1 to 2 for every one of them, close 2 to 3. None: -1. */
const clock = (n: Now) => n.stage === 'none' ? -1 : n.stage === 'out' || n.stage === 'open' ? n.part : n.stage === 'in' || n.stage === 'each' ? 1 + n.part : n.stage === 'rack' || n.stage === 'close' ? 2 + n.part : (n.empty ? 3 : 2) + n.part
const AT = [0, 0, 0, 0, 0, 0]
/** The whole gun along its marks, which are places before the eye, and from the hip to the hip. No two reloads tip it by the same amount. */
function lay(f: Frame, marks: readonly Mark[], t: number, own: Own = SAME) {
  const [x, y, z, rx, ry, rz] = through(marks, t, AT, f.hip) as [number, number, number, number, number, number], g = f.gun, more = 1 + TIP * own.tip
  g.x += x; g.y += y; g.z += z; g.rx += rx * more; g.ry += ry * more; g.rz += rz * more + ROLL * own.roll * Math.min(1, Math.abs(rz) * 2)
}
/** With fewer flashes the gun goes down out of the picture, is loaded there and comes up again. Dark hands that go to and fro before a pale table are as many flashes for those who cannot take them. */
function low(n: Now, f: Frame) {
  const k = racks(n) ? over(n) : n.stage === 'out' || n.stage === 'open' ? key(n.part, [0, 0], [0.9, 1]) : n.stage === 'end' || n.stage === 'close' ? key(n.part, [0.3, 1], [1, 0]) : 1
  f.gun.y -= 0.5 * k; f.gun.rx -= 0.3 * k
}
function part(f: Frame, name: string, marks: readonly Mark[], t: number) { through(marks, t, AT); f.part(name, AT[0], AT[1], AT[2], AT[3], AT[4], AT[5]) }
/** The gun gives way under a hand, swings past its place and is still again. `at` on the clock, whose stage is `long` seconds. */
function touch(f: Frame, t: number, at: number, long: number, by: readonly number[]) {
  const s = (t - at) * long; if (s <= 0 || s > 0.5) return
  const k = Math.sin(s * 21) * Math.exp(-s * 9) * 1.75, g = f.gun; g.x += by[0]! * k; g.y += by[1]! * k; g.z += by[2]! * k; g.rx += by[3]! * k; g.ry += by[4]! * k; g.rz += by[5]! * k
}
/** When the thumb lets an empty magazine go: the gun is up by then, so that one sees it fall. */
const LET_GO = 0.85
export const TALLY = {
  /** A jam: the gun rolls to its side, the left hand comes over the slide, draws it and lets it run home. 'clear' is 0 to 1, 'back' 1 to 2. */
  gunJam: [[0], [0.42, 0.045, -0.05, -0.325, 0.12, 0.135, 0.39], [1.06, 0.045, -0.055, -0.33, 0.11, 0.115, 0.41], [2]] as Mark[],
  leftJam: [{ t: 0, take: 'gun' }, { t: 0.32, take: 'slide', off: [0.001, 0.047, -0.011], open: 0.8, bow: [-0.004, -0.031, -0.08] }, { t: 0.38, take: 'slide', open: 0.7 }, { t: 0.42, take: 'slide' }, { t: 0.86, take: 'slide' }, { t: 1, take: 'slide', off: [0.001, 0.026, 0.04], open: 0.8 }, { t: 1.2, take: 'slide', off: [-0.089, 0.051, 0.039], open: 0.8, way: 'off' }, { t: 1.55, take: 'gun', off: [-0.12, -0.06, 0.06], open: 0.6 }, { t: 2, take: 'gun' }] as Key[],
  falls: [0, -0.45, 0.11] as P, turns: [0.8, 0, 1.2] as P,
  gun: [[0], [0.95, 0.07, 0.032, -0.265, 0.21, 0.295, -0.58], [1.6, 0.07, 0.05, -0.255, 0.23, 0.335, -0.71], [2, 0.07, 0.042, -0.26, 0.21, 0.295, -0.63], [2.12, 0.07, 0.04, -0.26, 0.21, 0.295, -0.61], [3]] as Mark[],
  gunBare: [[0], [0.9, 0.07, 0.032, -0.265, 0.21, 0.295, -0.58], [1.55, 0.07, 0.05, -0.255, 0.23, 0.335, -0.71], [2, 0.07, 0.042, -0.26, 0.21, 0.295, -0.63], [2.58, 0.045, -0.05, -0.325, 0.12, 0.135, 0.39], [3.06, 0.045, -0.055, -0.33, 0.11, 0.115, 0.41], [4]] as Mark[],
  mag: [[0, 0, 0, 0], [0.8, 0, 0, 0], [1.08, 0, -0.1, 0.025], [1.34, -0.13, -0.24, 0.1, 0.3, 0, 0.4], [1.38, -0.13, -0.24, 0.1, 0.3, 0, 0.4], [1.6, 0, -0.112, 0.028], [1.72, 0, -0.05, 0.0125], [1.86, 0, -0.045, 0.011], [2, 0, 0, 0]] as Mark[],
  magBare: [[0, 0, 0, 0], [0.85, 0, 0, 0], [0.86, -0.16, -0.22, 0.12, 0.3, 0, 0.5], [1.14, -0.16, -0.22, 0.12, 0.3, 0, 0.5], [1.32, -0.06, -0.16, 0.06, 0.12, 0, 0.2], [1.54, 0, -0.112, 0.028], [1.69, 0, -0.05, 0.0125], [1.85, 0, -0.045, 0.011], [2, 0, 0, 0]] as Mark[],
  left: [{ t: 0, take: 'gun' }, { t: 0.78, take: 'mag', bow: [-0.04, -0.075, 0.02] }, { t: 1.62, take: 'mag' }, { t: 1.646, take: 'mag', off: [0.003, 0.004, -0.003], open: 0.51 }, { t: 1.869, take: 'foot', bow: [-0.016, -0.082, 0.031] }, { t: 2.18, take: 'foot' }, { t: 2.8, take: 'gun', bow: [-0.03, -0.02, 0.01] }] as Key[],
  away: [{ t: 0, take: 'gun' }, { t: 0.78, take: 'mag', bow: [-0.04, -0.075, 0.02] }, { t: 1.62, take: 'mag' }, { t: 1.646, take: 'mag', off: [0.003, 0.004, -0.003], open: 0.51 }, { t: 1.869, take: 'foot', bow: [-0.016, -0.082, 0.031] }, { t: 2.04, take: 'foot' }, { t: 2.2, take: 'gun', off: [-0.1, -0.12, 0.06], open: 0.6 }, { t: 2.7, take: 'gun', off: [-0.1, -0.12, 0.06], open: 0.6 }, { t: 3, take: 'gun' }] as Key[],
  around: [{ t: 0, take: 'gun' }, { t: 0.064, take: 'gun', off: [0.003, -0.005, 0.007], open: 0.9 }, { t: 0.147, take: 'twirl', off: [0.027, 0.007, 0.019], turn: [10.4, -8.7, -8.2], open: 0.16, bow: [0.011, 0.009, 0.023] }, { t: 0.76, take: 'twirl', off: [0.027, 0.007, 0.019], turn: [10.4, -8.7, -8.2], open: 0.16 },
    { t: 0.888, take: 'gun', off: [0.007, -0.001, 0.013], open: 0.85, bow: [-0.001, -0.013, 0.028] }, { t: 0.953, take: 'gun' }] as Key[],
  leftBare: [{ t: 0.1, take: 'gun' }, { t: LET_GO + 0.03, take: 'gun', off: [-0.14, -0.26, 0.1], open: 0.5 }, { t: 1.12, take: 'mag' }, { t: 1.58, take: 'mag' }, { t: 1.646, take: 'mag', off: [0.003, 0.004, -0.003], open: 0.51 }, { t: 1.869, take: 'foot', bow: [-0.016, -0.082, 0.031] }, { t: 2.05, take: 'foot' }, { t: 2.45, take: 'slide', off: [0.001, 0.047, -0.011], open: 0.8, bow: [-0.004, -0.031, -0.08] }, { t: 2.54, take: 'slide', open: 0.7 }, { t: 2.62, take: 'slide' }, { t: 2.93, take: 'slide' }, { t: 3, take: 'slide', off: [0.001, 0.026, 0.04], open: 0.8 }, { t: 3.094, take: 'slide', off: [-0.089, 0.051, 0.039], open: 0.8, way: 'off' }, { t: 3.3, take: 'gun', off: [-0.132, -0.001, -0.006], open: 0.8 }, { t: 3.66, take: 'gun' }] as Key[],
  awayBare: [{ t: 0.1, take: 'gun' }, { t: LET_GO + 0.03, take: 'gun', off: [-0.14, -0.26, 0.1], open: 0.5 }, { t: 1.12, take: 'mag' }, { t: 1.58, take: 'mag' }, { t: 1.646, take: 'mag', off: [0.003, 0.004, -0.003], open: 0.51 }, { t: 1.869, take: 'foot', bow: [-0.016, -0.082, 0.031] }, { t: 2.05, take: 'foot' }, { t: 2.45, take: 'slide', off: [0.001, 0.047, -0.011], open: 0.8, bow: [-0.004, -0.031, -0.08] }, { t: 2.54, take: 'slide', open: 0.7 }, { t: 2.62, take: 'slide' }, { t: 2.93, take: 'slide' }, { t: 3, take: 'slide', off: [0.001, 0.026, 0.04], open: 0.8 }, { t: 3.094, take: 'slide', off: [-0.089, 0.051, 0.039], open: 0.8, way: 'off' }, { t: 3.3, take: 'gun', off: [-0.12, -0.06, 0.06], open: 0.6 }, { t: 3.7, take: 'gun', off: [-0.1, -0.12, 0.06], open: 0.6 }, { t: 4, take: 'gun' }] as Key[],
}
export const GULL = {
  gun: [[0], [0.95, 0.08, 0.02, -0.24, 0.435, 0.495, -0.98], [2, 0.08, 0.02, -0.24, 0.435, 0.495, -0.98], [2.25, 0.08, 0.002, -0.235, 0.375, 0.425, -0.84], [3]] as Mark[],
  /** One shell: up from the pocket, nose first to the gate, forward into the tube. */
  shell: [[0, -0.09, -0.11, 0.11, 0.5, -0.1, 0], [0.34, 0.026, 0.066, 0.008, 0.3, 0, 0], [0.43, 0.03, 0.084, -0.012, 0.2, 0, 0], [0.6, 0.03, 0.118, -0.07], [0.7, 0.03, 0.118, -0.07], [1, -0.09, -0.11, 0.11, 0.5, -0.1, 0]] as Mark[],
  go: [{ t: 0.02, take: 'gun' }, { t: 0.18, take: 'gun', open: 0.85 }, { t: 0.52, take: 'gun', off: [-0.05, -0.08, 0.05], open: 0.85 }, { t: 1, take: 'shell' }] as Key[],
  feed: [{ t: 0, take: 'shell' }, { t: 0.45, take: 'shell' }, { t: 0.6, take: 'shell', off: [-0.024, 0.003, 0.014], open: 0.45 }, { t: 0.7, take: 'shell', off: [-0.012, -0.05, 0.045], open: 0.35 }, { t: 1, take: 'shell' }] as Key[],
  back: [{ t: 0, take: 'shell' }, { t: 0.24, take: 'gun', off: [-0.03, -0.045, 0.02], open: 0.85 }, { t: 0.33, take: 'gun', open: 0.85 }, { t: 0.42, take: 'gun' }] as Key[],
}

export const DRILLS: Record<string, (n: Now, f: Frame) => void> = {
  sidearm(n, f) {
    glance(n, f, 0.75)
    const t = clock(n), bare = n.empty; let open = Math.max(slam(n, 0.075, 0.45), n.mag === 0 ? 1 : 0, caught(n))
    if (racks(n)) {
      const j = n.part + (n.stage === 'back' ? 1 : 0); if (n.calm) low(n, f); else lay(f, TALLY.gunJam, j, n.own)
      f.arms?.hand('left', TALLY.leftJam, j); touch(f, j, 1, 0.3, [0, 0.006, -0.018, 0.09, 0, 0.05])
    } else if (t >= 0) {
      if (n.calm) low(n, f); else lay(f, bare ? TALLY.gunBare : TALLY.gun, t, n.own)
      // The thumb lets the old one go. An empty one falls, one with rounds in it slides into the other hand, which takes it away.
      if (bare) f.arms?.toss(t, LET_GO, TALLY.falls, TALLY.turns)
      f.hide('mag', bare && t > LET_GO && t < 1.17); part(f, 'mag', bare ? TALLY.magBare : TALLY.mag, t)
      f.arms?.hand('left', proud(n) ? bare ? TALLY.awayBare : TALLY.away : bare ? TALLY.leftBare : TALLY.left, t)
      touch(f, t, 0.52, 0.2, [0, 0.006, 0, 0.05, 0, 0.06]); touch(f, t, 1.78, 0.62, [0, -0.004, 0.003, -0.03, 0, 0.05]); touch(f, t, 1.985, bare ? 0.4 : 0.55, [0, 0.016, 0.004, 0.09, 0.02, -0.05])
      if (bare) { open = key(t, [2.6, 1], [2.86, 1.1], [2.93, 1.1], [3, 0]); touch(f, t, 2.98, 0.53, [0, 0.006, -0.018, 0.09, 0, 0.05]) }
    }
    if (n.stage === 'end' && proud(n) && !n.calm) {
      // Once around the finger, at arm's length. The other hand stays out of the way of it.
      const k = key(n.part, [0, 0], [0.2, 1], [0.76, 1], [1, 0])
      f.spin(key(n.part, [TWIRL, 0], [0.76, Math.PI * 2])); f.arms?.hand('right', TALLY.around, n.part); f.gun.y += 0.035 * k; f.gun.x -= 0.03 * k; f.gun.z -= 0.12 * k; f.gun.ry += 0.3 * k
    }
    spent(n, f); f.part('bolt', 0, 0, Math.min(open, 1.1) * 0.034)
  },
  pump(n, f) {
    const t = clock(n), solo = n.stage === 'close' && proud(n) && !n.calm, { open, rock } = solo ? { open: thrown(n), rock: 0 } : stroke(n, 0.36, 0.36), far = 0.088 * open * (1 - (1 - SHORT) * beside(n)), k = rock * (1 - beside(n)); if (solo) fling(n, f, 0.55)
    f.hide('shell', true)
    if (t >= 0) {
      if (n.calm) low(n, f); else lay(f, GULL.gun, n.stage === 'each' ? 1 : t, n.own)
      if (n.stage === 'each') { f.hide('shell', n.part > 0.6); part(f, 'shell', GULL.shell, n.part); touch(f, n.part, 0.36, 0.46, [0, 0.004, -0.002, 0.015, 0, 0.03]); touch(f, n.part, 0.56, 0.46, [0, 0.009, -0.008, 0.035, 0.01, 0.05]); f.arms?.hand('left', GULL.feed, n.part) }
      else { part(f, 'shell', GULL.shell, 0); f.arms?.hand('left', n.stage === 'open' ? GULL.go : GULL.back, n.part) }
    }
    f.part('pump', 0, 0, far)
    f.gun.rx += k * 0.035; f.gun.rz += k * -0.03; f.gun.z += k * 0.014; f.gun.y -= k * 0.006
  },
}
/** What can be heard in between, as CUES in moves.ts. */
export const DRILLED: Record<string, readonly Cue[]> = { sidearm: [{ stage: 'out', at: LET_GO, what: 'drop', bare: true }, { stage: 'end', at: TWIRL, what: 'spin', own: true }], pump: FLUNG }
