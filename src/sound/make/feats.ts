// What the player has earned: a row of kills that climbs a step each time, its end, and the end of a tide. All of it lies
// about in the cannery: tins, a chain, brass, and the hull under it. Single notes, never a melody: the player makes the order.
import { type Dsp, glide, path, swell, type Wave } from '../dsp.ts'
import { clack, rattle } from './guns.ts'

/** A, D and F, upwards. D and A are the notes of the music, F is the one of the horn. */
export const RUNGS = [220, 293.7, 349.2, 440, 587.3, 698.5, 880, 1174.7] as const
/** One knock. k is the step: a big tin at first, then smaller ones with a link of chain on them, then brass. take: struck in the middle, or at the rim, where the high ones answer more and the other way round. */
export function rung(d: Dsp, k: number, take = 0): Wave {
  const f = RUNGS[k] * d.rand(0.993, 1.007),
    x = d.buf(0.7),
    brass = k > 5,
    up = (take % 2 ? -1.3 : 0.75) * d.rand(0.9, 1.1),
    low = take % 2 ? 0.3 : 0.5
  // The note, and over it what makes it a tin and no whistle: a lid that rings crooked, 2.4 and 3.7 times as high and not in tune with it.
  d.add(
    x,
    d.modes(
      0.65,
      brass
        ? [
            [f, 1, 0.48],
            [f * 2.003, 0.6, 0.36],
            [f * 2.76, 0.5 * up, 0.24],
            [f * 4.1, 0.4 * up, 0.14],
            [f * 0.5, low, 0.45],
          ]
        : [
            [f, 1, 0.34],
            [f * 1.012, 0.35, 0.3],
            [f * 2.41, 0.95 * up, 0.22],
            [f * 3.73, 0.9 * up, 0.14],
            [f * 5.6, 0.7, 0.08],
            [f * 0.5, low, 0.24],
          ],
      0.004,
    ),
    0.75,
  )
  d.add(x, d.env(d.band(d.white(0.05), Math.min(2600, f * 2.6), 0.7), 0.0006, 0.018), brass ? 0.5 : 1.1)
  d.add(x, d.env(d.low(d.white(0.05), 420), 0.001, 0.03), brass ? 0.3 : 0.8)
  if (k > 2) d.add(x, d.high(rattle(d, 0.09, 4, 0.7), 900), brass ? 0.1 : 0.2, 0.035)
  // Two kills strike one tin. A longer run lets a second piece of brass ring in sympathy.
  if (k)
    d.add(
      x,
      d.modes(
        0.45,
        [
          [f * 0.75, 0.82, 0.4],
          [f * 1.5, 0.46, 0.29],
          [f * 2.99, 0.21, 0.18],
        ],
        0.005,
      ),
      k * 0.085,
      0.067,
    )
  return d.seal(d.low(x, 6500), 0.0008, 0.15)
}
/** The Foreman punches in. A cracked ship's bell, two close partials beating against each other,
 *  a second, softer strike, and a sustained cold breath below it. */
export function bell(d: Dsp): Wave {
  const x = d.buf(3.1)
  const brass = d.modes(2.8, [
    [110, 0.72, 2.3],
    [220, 1, 2.9],
    [222.6, 0.55, 2.5],
    [265, 0.42, 1.8],
    [329, 0.38, 1.6],
    [440, 0.5, 1.2],
    [606, 0.35, 0.95],
    [876, 0.31, 0.7],
    [1182, 0.24, 0.52],
  ])
  d.add(brass, d.peak(clack(d, 2.6, 0.48, 0.75)), 0.8)
  d.add(x, brass)
  d.add(x, brass, 0.55, 0.48)
  const breath = d.band(d.pink(2.6), glide(1200, 170, 1.5), 1.65)
  d.add(x, d.gain(d.peak(breath), swell([0, 0], [0.35, 0.42], [1.1, 0.64], [2.55, 0])), 0.9, 0.11)
  return d.seal(x, 0.0006, 0.26)
}
/** A warning, heard at the shoulder wind-up. No impact at the end as the rush can be interrupted. */
export function wind(d: Dsp): Wave {
  const x = d.buf(0.77)
  d.add(
    x,
    d.modes(0.6, [
      [220, 0.75, 0.57],
      [265, 0.42, 0.45],
      [440, 0.56, 0.29],
      [606, 0.43, 0.2],
    ]),
  )
  const drag = d.band(d.pulses(0.67, glide(48, 135, 0.57), 0.55), glide(340, 1510, 0.59), 1.7)
  d.add(x, d.gain(d.peak(drag), swell([0, 0], [0.1, 0.33], [0.56, 1], [0.67, 0])), 1.2, 0.018)
  return d.seal(x, 0.0004, 0.07)
}
/** The same bell as the warning, now answered a fifth lower by the hull in D. */
export function answer(d: Dsp): Wave {
  const x = d.buf(1.55)
  d.add(
    x,
    d.modes(0.68, [
      [220, 1, 0.46],
      [440, 0.43, 0.34],
      [606, 0.33, 0.25],
      [876, 0.19, 0.16],
    ]),
  )
  d.add(x, d.peak(clack(d, 2.4, 0.6, 0.7)), 0.65)
  d.add(
    x,
    d.modes(1.4, [
      [73.4, 0.66, 0.94],
      [146.8, 1, 1.26],
      [293.7, 0.66, 1.05],
      [440, 0.44, 0.7],
      [805, 0.26, 0.33],
    ]),
    1,
    0.115,
  )
  d.add(x, d.env(d.low(d.pink(0.75), glide(1700, 240, 0.33)), 0.012, 0.69), 1.7, 0.122)
  return d.seal(x, 0.0006, 0.14)
}
/** The end of a row: the chain runs out through a brass eye, and the lid falls shut. That is the last of it. size 0 .. 2. */
export function rungs(d: Dsp, size: number): Wave {
  const run = [0.24, 0.42, 0.66][size],
    x = d.buf(run + 1.5),
    links = [6, 12, 21][size]
  // It gets faster, as a chain does that falls.
  for (let i = 0; i < links; i++)
    d.add(
      x,
      clack(d, d.rand(0.5, 0.8), 0.4, d.rand(0.8, 1.1)),
      0.16 + (0.16 * i) / links,
      run * Math.pow(i / links, 0.72),
    )
  if (size)
    for (const [f, t] of size > 1
      ? [
          [293.7, 0],
          [440, 0.11],
          [587.3, 0.24],
        ]
      : [
          [293.7, 0],
          [440, 0.13],
        ])
      d.add(
        x,
        d.modes(
          1.2,
          [
            [f, 0.7, 0.34],
            [f * 2.003, 0.3, 0.2],
            [f * 2.76, 0.1, 0.1],
            [f * 0.5, 0.25, 0.3],
          ],
          0.004,
        ),
        0.42,
        run + t * 0.5 - 0.06,
      )
  d.add(
    x,
    d.modes(
      0.3,
      [
        [d.about(196, 0.03), 1, 0.07],
        [d.about(415, 0.03), 0.6, 0.05],
        [d.about(905, 0.04), 0.35, 0.03],
      ],
      0.02,
    ),
    0.9,
    run,
  )
  d.add(x, d.env(d.sine(0.16, glide(150, 78, 0.05)), 0.001, 0.08), 0.9, run)
  d.add(x, d.env(d.low(d.white(0.05), 1900), 0.0006, 0.02), 0.6, run)
  return d.seal(d.low(x, 7000), 0.001, 0.2)
}
/** A tide is held: the hull is struck, and brass opens over it, one reed after the other: D2, A2, D3, A3. It gives way to the water that runs off. */
export function held(d: Dsp): Wave {
  const s = 4.6,
    x = d.buf(s)
  d.add(
    x,
    d.drive(
      d.gain(d.sine(2.4, path([0, 112], [0.05, 73.4], [2.4, 71])), t => Math.min(1, t / 0.004) * Math.exp(-t * 2.1)),
      1.8,
      0.2,
    ),
    0.9,
  )
  d.add(
    x,
    d.modes(
      2.6,
      [
        [d.about(146.8, 0.004), 0.6, 0.9],
        [d.about(233, 0.02), 0.3, 0.6],
        [d.about(391, 0.02), 0.22, 0.45],
        [d.about(660, 0.03), 0.1, 0.25],
      ],
      0.01,
    ),
    0.5,
  )
  d.add(x, d.env(d.low(d.white(0.3), glide(1600, 260, 0.12)), 0.001, 0.12), 0.7)
  // Brass: a rough reed that opens as it is blown harder, and closes again. The higher ones come in later.
  for (const [f, t, v] of [
    [73.4, 0.1, 0.8],
    [110, 0.3, 0.62],
    [146.8, 0.55, 0.6],
    [220, 0.8, 0.26],
  ]) {
    const sec = 3.4 - t * 0.5,
      y = d.pulses(sec, u => f * (1 + 0.0016 * Math.sin(u * 27) * Math.min(1, u)), 0.02, 0.4)
    d.low(y, path([0, f * 1.5], [0.5, f * 7], [1.1, f * 5], [sec, f * 1.4]))
    d.peak(y)
    d.gain(y, swell([0, 0], [0.28, 1], [1.2, 0.75], [sec, 0]))
    d.add(x, y, v * 0.5, t)
  }
  return d.seal(d.peak(d.low(x, 3200)), 0.001, 0.7)
}
