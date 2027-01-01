// The reloads of the guns that the arms of reach.ts hold. moves.ts has those of all others, and what is the same for both.
//
// One clock runs through a whole reload, and everything is a mark on it: where the gun is before the eye, where its parts are, what each hand takes.
// The stages of action.ts drive the clock, so the picture can never say anything else than the numbers do.
export { GULL } from './twinload.ts'
import {
  MOVES,
  CUES,
  FLUNG,
  ROLL,
  SAME,
  SECOND,
  SHUT,
  TIP,
  TWIRL,
  beside,
  caught,
  fling,
  glance,
  key,
  low,
  proud,
  racks,
  slam,
  SNAPS,
  spent,
  stroke,
  tallySlide,
  type Cue,
  type Frame,
  type Now,
  type Own,
} from './moves.ts'
import { through, type Key, type Mark, type P } from './reach.ts'

/** One clock through a reload, one for each stage: out 0 to 1, in 1 to 2, rack 2 to 3 (only of an empty gun), end 3 to 4 (else 2 to 3). Rounds one by one: open 0 to 1, each 1 to 2 for every one of them, close 2 to 3. None: -1. */
const clock = (n: Now) =>
  n.stage === 'none'
    ? -1
    : n.stage === 'out' || n.stage === 'open'
      ? n.part
      : n.stage === 'in' || n.stage === 'each'
        ? 1 + n.part
        : n.stage === 'rack' || n.stage === 'close'
          ? 2 + n.part
          : (n.empty ? 3 : 2) + n.part
const AT = [0, 0, 0, 0, 0, 0]
/** The whole gun along its marks, which are places before the eye, and from the hip to the hip. No two reloads tip it by the same amount. */
function lay(f: Frame, marks: readonly Mark[], t: number, own: Own = SAME) {
  const [x, y, z, rx, ry, rz] = through(marks, t, AT, f.hip) as [number, number, number, number, number, number],
    g = f.gun,
    more = 1 + TIP * own.tip
  g.x += x
  g.y += y
  g.z += z
  g.rx += rx * more
  g.ry += ry * more
  g.rz += rz * more + ROLL * own.roll * Math.min(1, Math.abs(rz) * 2)
}
function part(f: Frame, name: string, marks: readonly Mark[], t: number) {
  through(marks, t, AT)
  f.part(name, AT[0], AT[1], AT[2], AT[3], AT[4], AT[5])
}
/** The gun gives way under a hand, swings past its place and is still again. `at` on the clock, whose stage is `long` seconds. */
function touch(f: Frame, t: number, at: number, long: number, by: readonly number[]) {
  const s = (t - at) * long
  if (s <= 0 || s > 0.5) return
  const k = Math.sin(s * 21) * Math.exp(-s * 9) * 1.75,
    g = f.gun
  g.x += by[0]! * k
  g.y += by[1]! * k
  g.z += by[2]! * k
  g.rx += by[3]! * k
  g.ry += by[4]! * k
  g.rz += by[5]! * k
}
// The heel of the open glove receives the magazine and presses it home.
const heel = {
  take: 'mag',
  off: [0.0039, -0.0073, -0.0183],
  turn: [-16.5, 19, -12.3],
  fingers: [0.18, 0.56, 0.6, 1, 0.64],
} as const
export const TALLY = {
  /** A jam: the gun rolls to its side, the left hand comes over the slide, draws it and lets it run home. 'clear' is 0 to 1, 'back' 1 to 2. */
  gunJam: [
    [0],
    [0.42, 0.045, -0.05, -0.325, 0.12, 0.135, 0.39],
    [1.06, 0.045, -0.055, -0.33, 0.11, 0.115, 0.41],
    [2],
  ] as Mark[],
  leftJam: [
    { t: 0, take: 'gun' },
    { t: 0.07, take: 'gun', off: [-0.028, -0.019, -0.015], open: 0.64 },
    { t: 0.16, take: 'gun', off: [-0.095, 0.013, 0.005], open: 1 },
    { t: 0.27, take: 'slide', off: [-0.03, 0.085, 0.036], open: 0.83 },
    { t: 0.36, take: 'slide', off: [0.012, 0.074, 0.036], open: 0.83 },
    { t: 0.42, take: 'slide' },
    { t: 0.86, take: 'slide' },
    { t: 0.98, take: 'slide', off: [-0.026, 0.065, 0.024], open: 0.76 },
    { t: 1.2, take: 'slide', off: [-0.108, 0.061, -0.018], open: 0.38, way: 'off' },
    { t: 1.55, take: 'gun', off: [-0.121, -0.084, -0.025], open: 0.98 },
    { t: 2, take: 'gun' },
  ] as Key[],
  // One continuous roll to reveal the well. Then present the side of the
  // slide so the support hand and the travel of the top are both readable.
  gun: [
    [0],
    [0.78, 0.07, 0.064, -0.38, 0.14, 0.21, -0.78],
    [1.16, 0.066, 0.08, -0.4, 0.16, 0.24, -0.86],
    [1.45, 0.076, 0.082, -0.4, 0.16, 0.33, -0.91],
    [1.71, 0.068, 0.084, -0.397, 0.17, 0.24, -0.87],
    [2, 0.053, 0.062, -0.38, 0.15, 0.18, -0.63],
    [2.53, -0.018, -0.021, -0.376, -0.09, -0.48, 0.51],
    [2.81, -0.034, -0.023, -0.394, -0.07, -0.54, 0.55],
    [3.05, -0.026, -0.028, -0.39, -0.09, -0.36, 0.49],
    [4],
  ] as Mark[],
  // Bring the base out 60 mm into the open palm, then pause for the
  // fingers to close. Reverse that handoff on the way into the well.
  mag: [
    [0],
    [1],
    [1.065, 0, -0.06, 0.01344],
    [1.175, 0, -0.06, 0.01344],
    [1.3, 0, -0.114, 0.0255],
    [1.44, 0.145, -0.315, 0.067, 0.18, -0.15, 0.12],
    [1.48, 0.145, -0.315, 0.067, 0.18, -0.15, 0.12],
    // Show the brass in the fresh magazine, then straighten for the well.
    [1.595, -0.009, -0.19, 0.041, 0.63, -0.14, -0.24],
    [1.64, -0.018, -0.169, 0.032, 0.55, -0.095, -0.19],
    [1.71, 0, -0.114, 0.0255],
    [1.8, 0, -0.06, 0.01344],
    [1.9, 0, -0.06, 0.01344],
    [2],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 0.18, take: 'gun', off: [-0.038, -0.02, -0.015], open: 0.64 },
    { t: 0.38, take: 'gun', off: [-0.076, -0.052, -0.019], open: 0.85 },
    // Meet the base with an open palm. Rock onto the side to draw, then
    // unroll the fingers before pushing home so they clear the other hand.
    {
      t: 0.73,
      take: 'mag',
      off: [-0.035, -0.075, 0.008],
      turn: [-9, 9, -11],
      bow: [-0.024, -0.047, 0.012],
      fingers: [0.84, 0.78, 0.64, 0.49, 0.82],
      pads: [0.53, 0.41, 0.26, 0.18, 0.63],
    },
    { t: 1, ...heel },
    { t: 1.065, ...heel },
    { t: 1.175, take: 'mag', bow: [0, 0.0017, 0] },
    { t: 1.38, take: 'mag' },
    { t: 1.46, take: 'mag', fingers: [0.76, 0.66, 0.57, 0.43, 0.69], pads: [0.45, 0.39, 0.29, 0.18, 0.53] },
    { t: 1.515, take: 'mag' },
    { t: 1.8, take: 'mag' },
    { t: 1.9, ...heel, bow: [0, 0.0017, 0] },
    { t: 2, ...heel },
    { t: 2.11, take: 'mag', off: [-0.045, -0.095, -0.025], fingers: [0.85, 0.78, 0.6, 0.5, 0.71] },
    // Roll the open hand over the top. Close onto the slide before it
    // starts to move, then let the fingers uncurl as the palm lifts.
    {
      t: 2.31,
      take: 'rack',
      off: [-0.144, 0.009, -0.092],
      turn: [-14, 7, 18],
      bow: [-0.068, -0.052, -0.015],
      fingers: [0.68, 0.6, 0.51, 0.4, 0.72],
      pads: [0.32, 0.22, 0.14, 0.1, 0.42],
    },
    {
      t: 2.46,
      take: 'rack',
      off: [-0.015, 0.057, -0.015],
      turn: [-7, 3, 8],
      fingers: [0.93, 0.87, 0.74, 0.57, 0.9],
      pads: [0.87, 0.71, 0.53, 0.37, 0.65],
    },
    {
      t: 2.54,
      take: 'rack',
      off: [0, 0.012, -0.004],
      fingers: [0.42, 0.21, 0.16, 0.22, 0.19],
      pads: [0.67, 0.49, 0.34, 0.27, 0.27],
    },
    { t: 2.6, take: 'rack' },
    { t: 2.85, take: 'rack' },
    {
      t: 2.92,
      take: 'rack',
      off: [-0.003, 0.025, 0.009],
      fingers: [0.52, 0.43, 0.32, 0.25, 0.64],
      pads: [0.24, 0.19, 0.11, 0.08, 0.45],
    },
    {
      t: 3,
      take: 'rack',
      off: [-0.029, 0.055, 0.053],
      turn: [4, 1, -6],
      fingers: [0.97, 0.92, 0.79, 0.61, 0.88],
      pads: [0.84, 0.7, 0.46, 0.25, 0.6],
    },
    {
      t: 3.14,
      take: 'rack',
      off: [-0.121, 0.021, 0.011],
      turn: [1, 9, -6],
      fingers: [0.64, 0.48, 0.28, 0.22, 0.49],
      pads: [0.31, 0.17, 0.11, 0.09, 0.36],
    },
    { t: 3.44, take: 'gun', off: [-0.117, -0.064, -0.024], fingers: [0.69, 0.55, 0.49, 0.37, 0.56] },
    {
      t: 3.67,
      take: 'gun',
      off: [-0.039, -0.017, -0.012],
      fingers: [0.54, 0.46, 0.34, 0.24, 0.39],
      pads: [0.7, 0.53, 0.45, 0.36, 0.41],
    },
    { t: 3.87, take: 'gun' },
  ] as Key[],
}

export const NET = {
  /** A jam: the gun rolls to its left side and the right hand goes to the bolt as it does in a reload. `rack`: which moment of `right` that is. */
  gunJam: [
    [0],
    [0.42, 0.035, -0.03, -0.27, 0.17, -0.24, 0.42],
    [1.06, 0.035, -0.035, -0.275, 0.15, -0.26, 0.42],
    [2],
  ] as Mark[],
  rack: [
    [0, 2.11],
    [0.42, 2.57],
    [0.86, 2.88],
    [2, 3.36],
  ] as [number, number][],
  /** Where the hand lets the empty one go, and how it flies. */
  gone: [-0.02, -0.215, 0.01] as P,
  falls: [-1.1, -0.5, 0.15] as P,
  turns: [1.2, 0, 3.5] as P,
  gun: [
    [0],
    [0.5, 0.055, -0.005, -0.27, 0.2, 0.34, -0.5],
    [0.95, 0.06, 0.03, -0.25, 0.3, 0.42, -0.76],
    [1.25, 0.058, 0.026, -0.255, 0.27, 0.36, -0.66],
    [1.55, 0.05, 0.012, -0.262, 0.2, 0.38, -0.5],
    [2, 0.052, 0.012, -0.265, 0.2, 0.3, -0.45],
    [3],
  ] as Mark[],
  gunBare: [
    [0],
    [0.5, 0.055, -0.005, -0.27, 0.2, 0.34, -0.5],
    [0.9, 0.06, 0.03, -0.25, 0.3, 0.42, -0.78],
    [1.2, 0.058, 0.026, -0.255, 0.27, 0.36, -0.66],
    [1.5, 0.05, 0.012, -0.262, 0.2, 0.38, -0.5],
    [1.9, 0.052, 0.012, -0.265, 0.2, 0.3, -0.42],
    [2.5, 0.035, -0.03, -0.27, 0.17, -0.24, 0.42],
    [3.02, 0.035, -0.035, -0.275, 0.15, -0.26, 0.42],
    [4],
  ] as Mark[],
  mag: [
    [0, 0, 0, 0],
    [0.36, 0, 0, 0],
    [0.74, 0, -0.2, 0],
    [1.08, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.16, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.46, 0, -0.205, 0],
    [1.68, 0, -0.045, 0],
    [1.84, 0, -0.04, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  magBare: [
    [0, 0, 0, 0],
    [0.32, 0, 0, 0],
    [0.62, 0, -0.2, 0],
    [0.7, -0.03, -0.23, 0.01, 0.1, 0, 0.2],
    [0.98, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.08, -0.16, -0.36, 0.12, 0.3, 0, 0.35],
    [1.42, 0, -0.205, 0],
    [1.66, 0, -0.045, 0],
    [1.82, 0, -0.04, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 1.58, take: 'gun' },
    { t: 1.657, take: 'gun', off: [-0.009, -0.024, 0.02], open: 0.83 },
    { t: 1.893, take: 'foot', bow: [-0.045, -0.034, 0.003] },
    { t: 2.013, take: 'foot' },
    { t: 2.128, take: 'foot', off: [-0.034, -0.016, 0.006], open: 0.44 },
    { t: 2.304, take: 'gun', off: [-0.041, -0.027, -0.008], open: 0.74, bow: [-0.012, -0.028, -0.029] },
    { t: 2.455, take: 'gun' },
  ] as Key[],
  leftBare: [
    { t: 0, take: 'gun' },
    { t: 1.56, take: 'gun' },
    { t: 1.657, take: 'gun', off: [-0.009, -0.024, 0.02], open: 0.83 },
    { t: 1.893, take: 'foot', bow: [-0.045, -0.034, 0.003] },
    { t: 2.012, take: 'foot' },
    { t: 2.13, take: 'foot', off: [-0.017, -0.023, -0.015] },
    { t: 2.331, take: 'gun', off: [-0.042, -0.011, -0.019], open: 0.44, bow: [-0.033, -0.001, 0.008] },
    { t: 2.42, take: 'gun' },
  ] as Key[],
  right: [
    { t: 2.11, take: 'gun' },
    { t: 2.271, take: 'gun', off: [0.036, -0.028, 0.04], turn: [4, -9, 2], open: 0.95, bow: [-0.001, 0, -0.001] },
    { t: 2.427, take: 'bolt', off: [-0.001, 0.017, -0.016], open: 0.31, bow: [0.04, -0.007, 0.073] },
    { t: 2.57, take: 'bolt' },
    { t: 2.88, take: 'bolt' },
    { t: 2.946, take: 'bolt', off: [0.039, -0.034, 0.004], open: 0.64 },
    { t: 3.274, take: 'gun', off: [0.035, -0.006, 0.049], turn: [8, 0, 1], open: 0.97, bow: [0.055, 0.007, 0.04] },
    { t: 3.359, take: 'gun', bow: [0.005, -0.016, -0.003] },
  ] as Key[],
}
/** The same keys, so much later. */
const later = (keys: readonly Key[], by: number): Key[] => keys.map(k => ({ ...k, t: k.t + by }))
/** Overhauled, the palm strikes the Netmender's magazine once more: `left` after the first blow, `leftBare` after the bolt has run home. The gun waits for it. */
const PALM: readonly Key[] = [
  { t: 0, take: 'foot', way: 'blow' },
  { t: 0.05, take: 'foot' },
]
export const AGAIN = {
  gun: [...NET.gun.slice(0, -1), [2.58, ...NET.gun[5]!.slice(1)] as unknown as Mark, [3]] as Mark[],
  left: [
    ...NET.left.slice(0, 5),
    { t: 2.32, take: 'foot', off: [0, -0.055, 0.006], open: 0.3 },
    ...later(PALM, 2 + SECOND.smg),
    ...later(NET.left.slice(5), 0.52),
  ] as Key[],
  leftBare: [
    ...NET.leftBare, // 0 to 2.42
    { t: 3.22, take: 'gun' },
    { t: 3.34, take: 'gun', off: NET.left[6]!.off, open: 0.74 },
    { t: 3.46, take: 'foot', off: NET.left[5]!.off, open: 0.44, bow: NET.left[6]!.bow },
    ...later(PALM, 3 + SECOND.smg), // 3.54 and 3.59
    ...later(NET.leftBare.slice(5), 1.55), // 3.68 to 3.97
  ] as Key[],
}
/** When the Breakwater's empty magazine drops. */
const FREED = 0.62
export const WATCH = {
  /** A jam: as the Netmender's. */
  gunJam: [
    [0],
    [0.42, 0.035, -0.05, -0.23, 0.13, -0.2, 0.4],
    [1.06, 0.035, -0.055, -0.235, 0.11, -0.22, 0.4],
    [2],
  ] as Mark[],
  rack: [
    [0, 2.08],
    [0.42, 2.57],
    [0.86, 2.88],
    [2, 3.4],
  ] as [number, number][],
  falls: [-0.12, -0.5, 0.1] as P,
  turns: [0.9, 0.4, 1.4] as P,
  gun: [
    [0],
    [0.55, 0.06, -0.015, -0.24, 0.2, 0.4, -0.5],
    [1, 0.062, 0.022, -0.235, 0.27, 0.5, -0.72],
    [1.5, 0.06, 0.016, -0.24, 0.24, 0.44, -0.62],
    [1.8, 0.056, 0.006, -0.245, 0.2, 0.4, -0.52],
    [2, 0.056, 0.006, -0.245, 0.2, 0.38, -0.5],
    [2.14, 0.056, 0.004, -0.245, 0.2, 0.37, -0.48],
    [3],
  ] as Mark[],
  gunBare: [
    [0],
    [0.5, 0.06, -0.01, -0.24, 0.22, 0.42, -0.6],
    [0.95, 0.062, 0.024, -0.235, 0.28, 0.5, -0.76],
    [1.5, 0.06, 0.016, -0.24, 0.24, 0.44, -0.62],
    [1.8, 0.056, 0.006, -0.245, 0.2, 0.4, -0.5],
    [2, 0.056, 0.004, -0.245, 0.2, 0.36, -0.44],
    [2.5, 0.035, -0.05, -0.23, 0.13, -0.2, 0.4],
    [3.02, 0.035, -0.055, -0.235, 0.11, -0.22, 0.4],
    [4],
  ] as Mark[],
  mag: [
    [0, 0, 0, 0],
    [0.74, 0, 0, 0],
    [1.02, 0, -0.115, 0.008],
    [1.24, -0.14, -0.32, 0.1, 0.3, 0, 0.35],
    [1.3, -0.14, -0.32, 0.1, 0.3, 0, 0.35],
    [1.54, 0, -0.125, 0.009],
    [1.7, 0, -0.046, 0],
    [1.86, 0, -0.041, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  magBare: [
    [0, 0, 0, 0],
    [0.62, 0, 0, 0],
    [0.63, -0.15, -0.32, 0.12, 0.3, 0, 0.4],
    [1.04, -0.15, -0.32, 0.12, 0.3, 0, 0.4],
    [1.28, -0.05, -0.19, 0.04, 0.12, 0, 0.16],
    [1.5, 0, -0.125, 0.009],
    [1.68, 0, -0.046, 0],
    [1.84, 0, -0.041, 0],
    [2, 0, 0, 0],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 0.3, take: 'gun', off: [0.019, -0.05, 0.017], open: 0.93 },
    { t: 0.47, take: 'mag', off: [-0.084, -0.029, -0.072], open: 1, bow: [0.007, 0, -0.06] },
    { t: 0.69, take: 'mag', bow: [-0.004, 0, 0.002] },
    { t: 1.6, take: 'mag' },
    { t: 1.67, take: 'mag', off: [-0.019, -0.005, 0.014], open: 0.45 },
    { t: 1.83, take: 'foot', bow: [-0.028, 0.004, 0.017] },
    { t: 2.02, take: 'foot' },
    { t: 2.09, take: 'foot', off: [-0.043, -0.058, 0.012], open: 0.27 },
    { t: 2.57, take: 'gun', off: [0.008, -0.036, -0.049], open: 0.48, bow: [-0.018, -0.11, -0.041] },
    { t: 2.65, take: 'gun' },
  ] as Key[],
  leftBare: [
    { t: 0, take: 'gun' },
    { t: 0.06, take: 'gun', off: [-0.025, -0.033, -0.016], open: 1 },
    { t: 0.35, take: 'gun', off: [-0.055, -0.069, 0.05], open: 0.49 },
    { t: 0.7, take: 'gun', off: [-0.14, -0.28, 0.14], open: 0.6 },
    { t: 1.08, take: 'mag' },
    { t: 1.6, take: 'mag' },
    { t: 1.67, take: 'mag', off: [-0.019, -0.005, 0.014], open: 0.45 },
    { t: 1.83, take: 'foot', bow: [-0.028, 0.004, 0.017] },
    { t: 2.02, take: 'foot' },
    { t: 2.09, take: 'foot', off: [-0.043, -0.058, 0.012], open: 0.27 },
    { t: 2.57, take: 'gun', off: [0.008, -0.036, -0.049], open: 0.48, bow: [-0.018, -0.11, -0.041] },
    { t: 2.65, take: 'gun' },
  ] as Key[],
  right: [
    { t: 2.08, take: 'gun' },
    { t: 2.28, take: 'gun', off: [0.06, 0.02, 0.065], open: 1, bow: [-0.004, -0.006, -0.005] },
    { t: 2.45, take: 'bolt', off: [0.04, 0.03, -0.02], open: 0.7, bow: [0.03, 0.03, 0.03] },
    { t: 2.57, take: 'bolt' },
    { t: 2.88, take: 'bolt' },
    { t: 2.97, take: 'gun', off: [0.09, 0.05, 0.015], open: 0.84 },
    { t: 3.2, take: 'gun', off: [0.073, 0.003, 0.03], open: 1, bow: [0, -0.011, 0] },
    { t: 3.4, take: 'gun' },
  ] as Key[],
}
/** Overhauled, it gets a second blow too. */
export const WATCH_AGAIN = {
  gun: [...WATCH.gun.slice(0, -1), [2.6, ...WATCH.gun[5]!.slice(1)] as unknown as Mark, [3]] as Mark[],
  left: [
    ...WATCH.left.slice(0, 8),
    { t: 2.27, take: 'foot', off: [0, -0.055, 0.006], open: 0.3 },
    ...later(PALM, 2 + SECOND.carbine),
    ...WATCH.left.slice(8).map((k, i) => ({ ...k, t: 2.65 + i * 0.16 })),
  ] as Key[],
  leftBare: [
    ...WATCH.leftBare,
    { t: 3.02, take: 'gun' },
    { t: 3.18, take: 'gun', off: WATCH.left[9]!.off, open: 0.48 },
    { t: 3.37, take: 'foot', off: WATCH.left[8]!.off, open: 0.44 },
    ...later(PALM, 3 + SECOND.carbine),
    ...WATCH.leftBare.slice(9).map((k, i) => ({ ...k, t: 3.65 + i * 0.16 })),
  ] as Key[],
}
/** The only one that is loaded from the front: a spear comes up from below, its end goes into the muzzle, and the hand pushes it home. */
export const GAFF = {
  gun: [
    [0],
    [0.95, 0.095, -0.03, -0.17, 0.17, 0.66, -0.12],
    [1.5, 0.095, -0.03, -0.17, 0.17, 0.66, -0.12],
    [1.92, 0.095, -0.028, -0.15, 0.15, 0.64, -0.1],
    [2.5, 0.095, -0.034, -0.165, 0.13, 0.6, -0.1],
    [4],
  ] as Mark[],
  round: [
    [1, -0.16, -0.46, 0.06, 0.6, 0.2, 0],
    [1.13, -0.16, -0.46, 0.06, 0.6, 0.2, 0],
    [1.48, 0, 0, -0.16],
    [1.6, 0, 0, -0.125],
    [1.9, 0, 0, 0],
    [4, 0, 0, 0],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 0.4, take: 'gun', off: [-0.03, -0.05, 0], open: 1 },
    { t: 1.1, take: 'spear' },
    { t: 2.05, take: 'spear' },
    { t: 2.17, take: 'spear', open: 0.76 },
    { t: 2.4, take: 'spear', off: [0.03, -0.019, 0.079], open: 1, bow: [-0.03, -0.046, 0] },
    { t: 3.3, take: 'gun', off: [-0.03, -0.05, 0], open: 1 },
    { t: 3.8, take: 'gun' },
  ] as Key[],
  /** Overhauled, the hand claps back onto its hold, and that is the blow that is heard. */
  clap: [
    { t: 0, take: 'gun' },
    { t: 0.4, take: 'gun', off: [-0.03, -0.05, 0], open: 1 },
    { t: 1.1, take: 'spear' },
    { t: 2.05, take: 'spear' },
    { t: 2.17, take: 'spear', open: 0.76 },
    { t: 2.4, take: 'spear', off: [0.03, -0.019, 0.079], open: 1, bow: [-0.03, -0.046, 0] },
    { t: 3.24, take: 'gun', off: [-0.05, -0.05, 0], open: 1 },
    { t: 3 + SECOND.harpoon, take: 'gun', open: 0.4, way: 'blow' },
    { t: 3.7, take: 'gun' },
  ] as Key[],
}
/** The barrel tips, the empty shell jumps out over it, and the left hand brings the next one, pushes it home and swings the barrel shut. */
export const CALL = {
  /** When the barrel is open and lets the empty one go, and how that flies. */
  out: 0.44,
  flies: [-0.25, 1.75, 0.35] as P,
  turns: [-9, 0, 2] as P,
  gun: [
    [0],
    [0.4, 0.05, -0.06, -0.24, 0.45, 0.35, 0.35],
    [1.4, 0.05, -0.062, -0.24, 0.44, 0.35, 0.33],
    [2, 0.05, -0.066, -0.238, 0.42, 0.34, 0.32],
    [3.02, 0.05, -0.066, -0.238, 0.42, 0.34, 0.32],
    [3.36, 0.06, -0.085, -0.21, 0.24, 0.24, 0.16],
    [4],
  ] as Mark[],
  /** Thrown shut with the wrist: down, and up again so fast that the barrel stays behind. */
  flick: [
    [0],
    [0.4, 0.05, -0.06, -0.24, 0.45, 0.35, 0.35],
    [1.4, 0.05, -0.062, -0.24, 0.44, 0.35, 0.33],
    [2, 0.05, -0.066, -0.238, 0.42, 0.34, 0.32],
    [3.02, 0.05, -0.066, -0.238, 0.42, 0.34, 0.32],
    [3.24, 0.055, -0.09, -0.225, 0.08, 0.3, 0.4],
    [3.45, 0.06, -0.05, -0.23, 0.5, 0.25, 0.05],
    [4],
  ] as Mark[],
  barrel: [
    [0, 0, 0, 0, 0],
    [0.08, 0, 0, 0, 0],
    [0.36, 0, 0, 0, -1.02],
    [0.46, 0, 0, 0, -0.95],
    [3.16, 0, 0, 0, -0.95],
    [3.38, 0, 0, 0, 0],
    [4, 0, 0, 0, 0],
  ] as Mark[],
  barrelFlick: [
    [0, 0, 0, 0, 0],
    [0.08, 0, 0, 0, 0],
    [0.36, 0, 0, 0, -1.02],
    [0.46, 0, 0, 0, -0.95],
    [3.27, 0, 0, 0, -0.95],
    [3 + SNAPS, 0, 0, 0, 0],
    [4, 0, 0, 0, 0],
  ] as Mark[],
  /** In the space of the barrel, whose breech looks up and back by then. Let go at the rim, it slides home by itself. */
  shell: [
    [0, 0, 0, 0],
    [0.36, 0, 0, 0],
    [0.5, 0, 0, 0.09],
    [0.54, -0.2, -0.27, 0.02, 0.5, 0.3, 0],
    [0.66, -0.2, -0.27, 0.02, 0.5, 0.3, 0],
    [1.1, -0.05, 0, 0.1, 0.15, 0.1, 0],
    [1.42, 0, 0, 0.082],
    [1.68, 0, 0, 0.034],
    [1.94, 0, 0, 0],
    [4, 0, 0, 0],
  ] as Mark[],
  left: [
    { t: 0, take: 'gun' },
    { t: 0.173, take: 'gun', off: [-0.051, -0.048, -0.006], open: 0.27, bow: [-0.002, 0.023, -0.055] },
    { t: 0.422, take: 'gun', off: [-0.168, -0.265, 0.096], open: 0.25, bow: [0.038, -0.047, -0.004] },
    { t: 0.66, take: 'shell' },
    { t: 1.5, take: 'shell' },
    { t: 1.698, take: 'shell', off: [-0.029, 0.016, -0.015], open: 1, bow: [0.005, 0.012, 0.069] },
    { t: 2, take: 'barrel', off: [-0.124, 0.075, 0.058], open: 0.6, bow: [-0.037, -0.022, -0.058] },
    { t: 3, take: 'barrel', off: [-0.124, 0.075, 0.058], open: 0.6 },
    { t: 3.118, take: 'barrel', off: [-0.035, -0.016, 0.006], open: 1, bow: [-0.08, -0.049, -0.007] },
    { t: 3.16, take: 'barrel' },
    { t: 3.39, take: 'barrel' },
    { t: 3.5, take: 'barrel', off: [-0.05, -0.03, 0.01], open: 0.8 },
    { t: 3.7, take: 'gun', off: [-0.055, -0.04, 0], open: 0.7 },
    { t: 3.86, take: 'gun' },
  ] as Key[],
  /** The other hand is away by then. */
  away: [
    { t: 0, take: 'gun' },
    { t: 0.173, take: 'gun', off: [-0.051, -0.048, -0.006], open: 0.27, bow: [-0.002, 0.023, -0.055] },
    { t: 0.422, take: 'gun', off: [-0.168, -0.265, 0.096], open: 0.25, bow: [0.038, -0.047, -0.004] },
    { t: 0.66, take: 'shell' },
    { t: 1.5, take: 'shell' },
    { t: 1.7, take: 'shell', off: [-0.012, 0.034, 0.024], open: 0.7 },
    { t: 2, take: 'shell', off: [-0.03, 0.055, 0.04], open: 0.7 },
    { t: 3, take: 'shell', off: [-0.03, 0.055, 0.04], open: 0.7 },
    { t: 3.14, take: 'shell', off: [-0.09, 0.06, 0.05], open: 0.8 },
    { t: 3.45, take: 'gun', off: [-0.12, -0.05, 0.02], open: 0.9, bow: [-0.05, 0, 0] },
    { t: 3.7, take: 'gun', off: [-0.055, -0.04, 0], open: 0.6 },
    { t: 3.84, take: 'gun' },
  ] as Key[],
}
/** To the lid, to the box, away with it, back with the next one and to the lid again, until that is shut (2). */
const LOAD: readonly Key[] = [
  { t: 0, take: 'gun' },
  { t: 0.063, take: 'gun', off: [-0.008, -0.042, -0.026], open: 1, bow: [-0.001, -0.018, -0.079] },
  { t: 0.2, take: 'gun', off: [-0.146, -0.01, 0.101], open: 1, bow: [-0.014, -0.133, -0.032] },
  { t: 0.303, take: 'cover', off: [-0.013, 0.093, -0.029], open: 1, bow: [-0.074, 0.038, -0.022] },
  { t: 0.37, take: 'cover' },
  { t: 0.58, take: 'cover' },
  { t: 0.615, take: 'cover', off: [-0.003, 0.025, -0.006], open: 0.15, bow: [-0.002, -0.002, -0.009] },
  { t: 0.65, take: 'cover', off: [-0.025, 0.088, -0.046], open: 0.82, bow: [0.015, -0.043, 0.006] },
  { t: 0.696, take: 'cover', off: [-0.168, 0.014, -0.011], open: 1, bow: [0.022, -0.064, 0.04] },
  { t: 0.789, take: 'box', off: [-0.071, -0.077, -0.033], open: 0.86, bow: [-0.053, 0, 0] },
  { t: 0.84, take: 'box', off: [0.052, -0.036, -0.011], open: 0.16, bow: [-0.035, 0.02, -0.009] },
  { t: 0.87, take: 'box' },
  { t: 1.61, take: 'box' },
  { t: 1.65, take: 'box', off: [-0.009, -0.054, 0.003], open: 0.71, bow: [0.017, -0.005, -0.022] },
  { t: 1.68, take: 'box', off: [-0.05, -0.061, -0.011], open: 1, bow: [-0.015, -0.04, 0.015] },
  { t: 1.796, take: 'cover', off: [-0.065, 0.1, 0.03], open: 0.95, bow: [-0.16, -0.012, 0.018] },
  { t: 1.87, take: 'cover' },
  { t: 2, take: 'cover' },
]
/** The belt gun. The left hand throws the lid open and goes with it to its stop, takes the box out from below, brings the next one and shuts the lid again. */
export const HORN = {
  /** A jam: as the Breakwater's. */
  gunJam: [
    [0],
    [0.42, 0.035, -0.055, -0.26, 0.12, -0.2, 0.4],
    [1.06, 0.035, -0.06, -0.265, 0.1, -0.22, 0.4],
    [2],
  ] as Mark[],
  rack: [
    [0, 2.06],
    [0.42, 2.57],
    [0.86, 2.88],
    [2, 3.4],
  ] as [number, number][],
  gun: [
    [0],
    [0.34, 0.085, -0.055, -0.29, 0.3, 0.55, -0.32],
    [0.8, 0.085, -0.06, -0.285, 0.3, 0.57, -0.36],
    [1.25, 0.085, -0.045, -0.28, 0.32, 0.55, -0.4],
    [1.66, 0.085, -0.055, -0.29, 0.3, 0.55, -0.32],
    [2, 0.085, -0.06, -0.29, 0.28, 0.5, -0.28],
    [3],
  ] as Mark[],
  gunBare: [
    [0],
    [0.34, 0.085, -0.055, -0.29, 0.3, 0.55, -0.32],
    [0.8, 0.085, -0.06, -0.285, 0.3, 0.57, -0.36],
    [1.25, 0.085, -0.045, -0.28, 0.32, 0.55, -0.4],
    [1.66, 0.085, -0.055, -0.29, 0.3, 0.55, -0.32],
    [2, 0.085, -0.06, -0.29, 0.28, 0.5, -0.28],
    [2.5, 0.035, -0.055, -0.26, 0.12, -0.2, 0.4],
    [3.02, 0.035, -0.06, -0.265, 0.1, -0.22, 0.4],
    [4],
  ] as Mark[],
  /** Lifted by the hand and thrown the rest of the way. */
  lid: [
    [0],
    [0.37, 0, 0, 0, 0],
    [0.47, 0, 0, 0, 0.35],
    [0.58, 0, 0, 0, 0.95],
    [0.64, 0, 0, 0, 0.93],
    [1.87, 0, 0, 0, 0.93],
    [1.93, 0, 0, 0, 0.6],
    [1.99, 0, 0, 0, 0],
    [4, 0, 0, 0, 0],
  ] as Mark[],
  box: [
    [0, 0, 0, 0],
    [0.87, 0, 0, 0],
    [1, -0.075, -0.03, 0.01, 0, 0, 0.1],
    [1.15, -0.19, -0.34, 0.09, 0.2, 0, 0.4],
    [1.19, -0.19, -0.34, 0.09, 0.2, 0, 0.4],
    [1.42, -0.075, -0.05, 0.015, 0, 0, 0.1],
    [1.54, -0.035, 0, 0, 0, 0, 0.03],
    [1.61, 0, 0, 0],
    [4, 0, 0, 0],
  ] as Mark[],
  left: [
    ...LOAD,
    { t: 2.075, take: 'cover', off: [-0.004, 0.087, -0.051], open: 0.77, bow: [0, 0.04, 0.025] },
    { t: 2.217, take: 'gun', off: [-0.139, -0.045, 0.063], open: 0.62, bow: [0.008, 0.026, 0.036] },
    { t: 2.388, take: 'gun', off: [-0.006, -0.156, 0.017], open: 1, bow: [-0.17, 0.085, 0.009] },
    { t: 2.48, take: 'gun' },
  ] as Key[],
  /** The same way home while the other hand is at the bolt, and there a stage is shorter. */
  leftBare: [
    ...LOAD,
    { t: 2.18, take: 'cover', off: [-0.004, 0.087, -0.051], open: 0.77, bow: [-0.0063, 0.067, 0] },
    { t: 2.51, take: 'gun', off: [-0.143, -0.046, 0.063], open: 0.62, bow: [0, 0.026, 0.036] },
    { t: 2.92, take: 'gun', off: [-0.006, -0.156, 0.017], open: 1, bow: [-0.17, 0.085, 0.009] },
    { t: 3.06, take: 'gun' },
  ] as Key[],
  right: [
    { t: 2.06, take: 'gun' },
    { t: 2.13, take: 'gun', off: [0.015, -0.006, 0.006], open: 0.6 },
    { t: 2.29, take: 'gun', off: [0.079, -0.038, 0.006], open: 1, bow: [0.019, -0.012, -0.03] },
    { t: 2.48, take: 'bolt', off: [0.042, 0.01, 0.004], open: 0.93, bow: [0.05, 0.05, 0.05] },
    { t: 2.57, take: 'bolt' },
    { t: 2.88, take: 'bolt' },
    { t: 2.99, take: 'gun', off: [0.115, 0.068, -0.014], open: 1, bow: [0.009, 0.045, -0.065] },
    { t: 3.296, take: 'gun', off: [0.036, 0.008, 0.023], open: 1, bow: [0.029, -0.066, 0.016] },
    { t: 3.4, take: 'gun' },
  ] as Key[],
}
/** Overhauled, the hand claps back onto its hold, and that is the blow that is heard. */
export const HORN_AGAIN = {
  left: [
    ...HORN.left.slice(0, -1),
    { t: 2 + SECOND.lmg, take: 'gun', open: 0.4, way: 'blow' },
    { t: 2.7, take: 'gun' },
  ] as Key[],
  leftBare: [
    ...HORN.leftBare.slice(0, -1),
    { t: 3.02, take: 'gun' },
    { t: 3.12, take: 'gun', off: [-0.006, -0.036, 0.004], open: 0.9 },
    { t: 3.32, take: 'gun', off: [-0.006, -0.11, 0.012], open: 1 },
    { t: 3 + SECOND.lmg, take: 'gun', open: 0.4, way: 'blow' },
    { t: 3.7, take: 'gun' },
  ] as Key[],
}
export const LONG = {
  gun: [[0], [0.95, 0.075, 0.0, -0.25, 0.2, 0.5, -0.3], [2, 0.075, 0.0, -0.25, 0.2, 0.5, -0.3], [3]] as Mark[],
  shell: [
    [0, -0.12, -0.1, 0.09, 0.3, -0.3, 0],
    [0.34, -0.014, 0.101, -0.026, 0.351, -0.294, 0],
    [0.43, -0.001, 0.115, -0.036, 0.125, -0.157, 0],
    [0.62, 0.027, 0.118, -0.074],
    [0.7, 0.027, 0.118, -0.074],
    [1, -0.12, -0.1, 0.09, 0.3, -0.3, 0],
  ] as Mark[],
  go: [
    { t: 0.02, take: 'gun' },
    { t: 0.1, take: 'gun', off: [-0.01, -0.01, 0], open: 0.5 },
    { t: 0.18, take: 'gun', off: [-0.02, -0.02, 0], open: 0.85 },
    { t: 0.52, take: 'gun', off: [-0.05, -0.08, 0.05], open: 0.85 },
    { t: 1, take: 'shell' },
  ] as Key[],
  back: [
    { t: 0, take: 'shell' },
    { t: 0.24, take: 'gun', off: [-0.03, -0.045, 0.02], open: 0.85 },
    { t: 0.33, take: 'gun', off: [-0.01, -0.01, 0], open: 0.5 },
    { t: 0.42, take: 'gun' },
  ] as Key[],
  // The rifle feeds from the left. Withdraw on that side of the lever once the round is seated.
  feed: [
    { t: 0, take: 'shell' },
    { t: 0.4, take: 'shell' },
    { t: 0.53, take: 'shell', off: [-0.003, -0.021, 0.011], open: 0.08 },
    { t: 0.6, take: 'shell', off: [0.001, -0.017, 0.01], open: 0.08 },
    { t: 0.68, take: 'shell', off: [-0.022, -0.06, 0.046], open: 0.54 },
    { t: 1, take: 'shell' },
  ] as Key[],
}

export const DRILLS: Record<string, (n: Now, f: Frame) => void> = {
  sidearm(n, f) {
    glance(n, f, 0.75)
    // Both partial and empty reloads finish with a slide stroke.
    const t = n.stage === 'end' ? 3 + n.part : n.stage === 'in' && n.resumed ? 1.46 + 0.54 * n.part : clock(n)
    if (racks(n)) {
      const j = n.part + (n.stage === 'back' ? 1 : 0)
      if (n.calm) low(n, f)
      else lay(f, TALLY.gunJam, j, n.own)
      f.arms?.hand('left', TALLY.leftJam, j)
      touch(f, j, 1, 0.3, [0, 0.006, -0.018, 0.09, 0, 0.05])
    } else if (t >= 0) {
      if (n.calm) low(n, f)
      else {
        lay(f, TALLY.gun, t, n.own)
        // Give the two hands room on a portrait display, including the
        // overhand stroke. Move the entire assembly, keeping the contacts.
        const narrow = key(f.aspect ?? 1, [0.45, 1], [0.92, 0])
        const lift = key(t, [0, 0], [0.83, 1], [2, 1], [2.55, 0])
        const rack = key(t, [2, 0], [2.55, 1], [3.16, 1], [4, 0])
        f.gun.x += narrow * (0.018 * lift + 0.012 * rack)
        f.gun.z -= narrow * (0.052 * lift + 0.11 * rack)
      }
      part(f, 'mag', TALLY.mag, t)
      f.arms?.hand('left', TALLY.left, t)
      touch(f, t, 1.175, 0.52, [0, -0.005, 0.002, -0.035, 0, 0.035])
      touch(f, t, 2, 0.43, [0, 0.012, 0.003, 0.075, 0.01, -0.05])
      touch(f, t, 3, 0.4, [0, 0.006, -0.018, 0.09, 0, 0.05])
    }
    if (n.stage === 'end' && proud(n) && !n.calm) {
      // Roll the loaded gun back towards the sights with the wrist. Keep the firing grip all the way through.
      const k = key(n.part, [TWIRL, 0], [0.46, 1], [0.78, -0.12], [1, 0])
      f.gun.rz += 0.42 * k
      f.gun.ry += 0.15 * k
      f.gun.y += 0.018 * k
      f.gun.z -= 0.045 * k
    }
    f.hide('ammo', n.mag === 0 && t < 1.46)
    f.part('bolt', 0, 0, tallySlide(n) * 0.034)
  },
  pump: MOVES.pump!,
  smg(n, f) {
    const t = clock(n),
      bare = n.empty,
      more = proud(n)
    let pull = caught(n)
    if (racks(n)) {
      const j = n.part + (n.stage === 'back' ? 1 : 0)
      if (n.calm) low(n, f)
      else lay(f, NET.gunJam, j, n.own)
      f.arms?.hand('right', NET.right, key(j, ...NET.rack))
      touch(f, j, 1, 0.3, [0, 0.004, -0.016, 0.05, 0, 0.05])
    } else if (t >= 0) {
      if (n.calm) low(n, f)
      else lay(f, bare ? NET.gunBare : more ? AGAIN.gun : NET.gun, t, n.own)
      if (bare) f.arms?.toss(t, 0.66, NET.falls, NET.turns, NET.gone)
      f.hide('mag', bare && t > 0.66 && t < 1.05)
      part(f, 'mag', bare ? NET.magBare : NET.mag, t)
      f.arms?.hand('left', bare ? (more ? AGAIN.leftBare : NET.leftBare) : more ? AGAIN.left : NET.left, t)
      if (bare) {
        f.arms?.hand('right', NET.right, t)
        pull = key(t, [2.58, 0], [2.84, 1], [2.88, 1], [2.95, 0])
      }
      touch(f, t, 0.36, 0.47, [0, -0.006, 0, -0.04, 0, -0.04])
      touch(f, t, 1.6, 0.53, [0, 0.004, 0.002, 0.02, 0, 0.03])
      touch(f, t, 1.98, bare ? 0.45 : 0.6, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
      if (bare) touch(f, t, 2.94, 0.37, [0, 0.004, -0.016, 0.05, 0, 0.05])
      if (more) touch(f, t, (bare ? 3 : 2) + SECOND.smg - 0.01, 0.4, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
    }
    spent(n, f)
    f.part('bolt', 0, 0, Math.max(slam(n, 0.068, 0.4), pull) * 0.06)
  },
  carbine(n, f) {
    glance(n, f, 0.25)
    const t = clock(n),
      bare = n.empty,
      more = proud(n)
    let open = Math.max(slam(n, 0.1, 0.35), n.mag === 0 && n.stage !== 'end' ? 1 : 0, caught(n))
    if (racks(n)) {
      const j = n.part + (n.stage === 'back' ? 1 : 0)
      if (n.calm) low(n, f)
      else lay(f, WATCH.gunJam, j, n.own)
      f.arms?.hand('right', WATCH.right, key(j, ...WATCH.rack))
      touch(f, j, 1, 0.3, [0, 0.004, -0.016, 0.06, 0, 0.05])
    } else if (t >= 0) {
      if (n.calm) low(n, f)
      else lay(f, bare ? WATCH.gunBare : more ? WATCH_AGAIN.gun : WATCH.gun, t, n.own)
      // The first finger lets an empty one go, and it falls while the other hand is on its way to the next.
      if (bare) f.arms?.toss(t, FREED, WATCH.falls, WATCH.turns)
      f.hide('mag', bare && t > FREED && t < 1.06)
      part(f, 'mag', bare ? WATCH.magBare : WATCH.mag, t)
      f.arms?.hand(
        'left',
        bare ? (more ? WATCH_AGAIN.leftBare : WATCH.leftBare) : more ? WATCH_AGAIN.left : WATCH.left,
        t,
      )
      // Caught open by the last round. The hand draws it a little further, and it runs home.
      if (bare) {
        f.arms?.hand('right', WATCH.right, t)
        open = key(t, [2.58, 1], [2.84, 1.12], [2.88, 1.12], [2.95, 0])
      }
      touch(f, t, bare ? FREED : 0.74, 0.48, [0, 0.005, 0, 0.04, 0, 0.04])
      touch(f, t, 1.62, 0.94, [0, 0.004, 0.002, 0.02, 0, 0.03])
      touch(f, t, 1.98, bare ? 0.42 : 0.48, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
      if (bare) touch(f, t, 2.94, 0.42, [0, 0.004, -0.018, 0.06, 0, 0.05])
      if (more) touch(f, t, (bare ? 3 : 2) + SECOND.carbine - 0.01, 0.48, [0, 0.016, 0.004, 0.07, 0.02, -0.05])
    }
    spent(n, f)
    f.part('bolt', 0, 0, open * 0.062)
  },
  harpoon(n, f) {
    const at = clock(n),
      t = n.empty || at < 2 ? at : at + 1 // the last stage is at 3 in these ways, however it was loaded
    if (t >= 0) {
      if (n.calm) low(n, f)
      else lay(f, GAFF.gun, t, n.own)
      f.arms?.hand('left', proud(n) ? GAFF.clap : GAFF.left, t)
      part(f, 'round', GAFF.round, Math.max(1, t))
      touch(f, t, 1.88, 1, [0, 0.004, 0.018, 0.05, 0, 0.03])
      if (proud(n)) touch(f, t, 3 + SECOND.harpoon - 0.01, 0.3, [0.012, 0, 0, 0, -0.04, 0.09])
    }
    f.hide('round', n.mag === 0 && (n.stage === 'none' || (t >= 0 && t < 1.1)))
    f.part('bolt', 0, 0, n.mag === 0 ? 0 : 0.03)
  },
  flare(n, f) {
    const t = clock(n),
      more = proud(n)
    if (t >= 0) {
      if (n.calm) low(n, f)
      else lay(f, more ? CALL.flick : CALL.gun, t, n.own)
      part(f, 'barrel', more ? CALL.barrelFlick : CALL.barrel, t)
      part(f, 'shell', CALL.shell, t)
      f.arms?.hand('left', more ? CALL.away : CALL.left, t)
      if (!n.calm) f.arms?.toss(t, CALL.out, CALL.flies, CALL.turns) // out of a lowered gun it would jump up into the picture
      // The barrel meets its stop, the shell the rim, and the barrel shuts. No bolt to draw: the clock goes from 2 to 3 at once.
      touch(f, t, 0.35, 0.55, [0, -0.008, 0.004, -0.05, 0, 0.02])
      touch(f, t, 1.93, 0.31, [0, -0.004, 0, -0.02, 0, 0])
      touch(f, t, more ? 2.99 + SNAPS : 3.37, 0.59, [0, 0.008, 0.004, 0.06, 0, -0.03])
    }
    f.hide('shell', (n.mag === 0 && n.stage === 'none') || (t >= CALL.out && t < 0.66))
    f.part('hammer', 0, 0, 0, n.since < 0.25 || n.mag === 0 ? -0.6 : 0)
  },
  lmg(n, f) {
    const t = clock(n),
      bare = n.empty,
      more = proud(n)
    let pull = caught(n)
    if (racks(n)) {
      const j = n.part + (n.stage === 'back' ? 1 : 0)
      if (n.calm) low(n, f)
      else lay(f, HORN.gunJam, j, n.own)
      f.arms?.hand('right', HORN.right, key(j, ...HORN.rack))
      touch(f, j, 1, 0.3, [0, 0.004, -0.014, 0.05, 0, 0.04])
    } else if (t >= 0) {
      if (n.calm) low(n, f)
      else lay(f, bare ? HORN.gunBare : HORN.gun, t, n.own)
      if (!n.calm) part(f, 'cover', HORN.lid, t) // open it would stand up into the picture
      part(f, 'mag', HORN.box, t)
      f.arms?.hand('left', (more ? HORN_AGAIN : HORN)[bare ? 'leftBare' : 'left'], t)
      if (bare) {
        f.arms?.hand('right', HORN.right, t)
        pull = Math.max(pull, key(t, [2.58, 0], [2.84, 1], [2.88, 1], [2.95, 0]))
      }
      // The lid meets its stop, the box leaves and hooks in, and the lid falls shut. The heaviest gun gives way the least.
      touch(f, t, 0.57, 1.55, [0, -0.003, 0.006, 0.03, 0, 0.02])
      touch(f, t, 0.88, 1.55, [0.004, 0.006, 0, 0.02, 0, 0.05])
      touch(f, t, 1.6, 1.55, [0.008, 0.003, 0, 0.01, 0.01, 0.05])
      touch(f, t, 1.985, bare ? 0.55 : 1.3, [0, -0.012, 0.003, -0.05, 0, 0.02])
      if (bare) touch(f, t, 2.94, 0.55, [0, 0.004, -0.014, 0.05, 0, 0.04])
      if (more) touch(f, t, (bare ? 3 : 2) + SECOND.lmg - 0.01, 1.3, [0, -0.01, 0.003, -0.05, 0, 0.02])
    }
    // The box that goes was shot empty. The next one has a belt.
    spent(n, f)
    if (bare && t > 0 && t < 1.17) f.hide('ammo', true)
    f.part('bolt', 0, 0, Math.max(slam(n, 0.1, 0.4), pull) * 0.075)
    if (n.stage === 'none' && n.since < 0.12 && !n.calm)
      f.part('mag', 0, slam(n, 0.1) * 0.003, 0, 0, 0, slam(n, 0.1) * 0.02)
  },
  lever(n, f) {
    const t = clock(n),
      solo = n.stage === 'close' && proud(n) && !n.calm
    // It is loaded with the lever shut. One that was shot empty stands open, so the hand shuts it on the way up. At the end it gets a whole stroke, which brings the first round into the chamber.
    let open = 0,
      rock = 0
    if (solo) {
      open = key(n.part, [0.1, 0], [0.3, 1], [0.38, 1], [SHUT, 0])
      fling(n, f, 1.15)
    } else if (n.stage === 'close') open = rock = key((n.part - 0.14) / 0.86, [0, 0], [0.38, 1], [0.49, 1], [0.95, 0])
    else if (n.stage === 'open') open = n.empty ? key(n.part, [0.12, 1], [0.62, 0]) : 0
    else if (t < 0) ({ open, rock } = stroke(n, 0.4, 0))
    const k = rock * (1 - beside(n))
    f.hide('shell', true)
    if (t >= 0) {
      if (n.calm) low(n, f)
      else lay(f, LONG.gun, n.stage === 'each' ? 1 : t, n.own)
      if (n.stage === 'each') {
        f.hide('shell', n.part > 0.62)
        part(f, 'shell', LONG.shell, n.part)
        touch(f, n.part, 0.36, 0.42, [0.003, 0, -0.002, 0, 0.03, 0.02])
        touch(f, n.part, 0.57, 0.42, [0.006, 0, -0.007, 0.01, 0.05, 0.03])
        f.arms?.hand('left', LONG.feed, n.part)
      } else {
        part(f, 'shell', LONG.shell, 0)
        f.arms?.hand('left', n.stage === 'open' ? LONG.go : LONG.back, n.part)
      }
    }
    f.part('lever', 0, 0, 0, 0.95 * open)
    f.part('bolt', 0, 0, n.calm ? 0 : 0.02 * open) /* as far as in moves.ts */
    f.part('hammer', 0, 0, 0, n.since < n.cycle ? -0.7 : open * 0.2)
    f.gun.rx += k * 0.13
    f.gun.rz += k * 0.1
    f.gun.y -= k * 0.012
    f.gun.z += k * 0.02
  },
}
/** Like CUES in moves.ts. The Tallyman's wrist roll keeps the grip and makes no spin sound. */
export const DRILLED: Record<string, readonly Cue[]> = {
  sidearm: [],
  pump: CUES.pump!,
  smg: [
    { stage: 'out', at: 0.66, what: 'drop', bare: true },
    { stage: 'end', at: SECOND.smg, what: 'knock', own: true },
  ],
  lever: FLUNG,
  harpoon: CUES.harpoon!,
  flare: CUES.flare!,
  carbine: [
    { stage: 'out', at: FREED, what: 'drop', bare: true },
    { stage: 'end', at: SECOND.carbine, what: 'knock', own: true },
  ],
  lmg: CUES.lmg!,
}
