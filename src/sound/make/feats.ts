// What the player has earned: a row of kills that climbs a step each time, its end, and the end of a tide. All of it lies
// about in the cannery: tins, a chain, brass, and the hull under it. Single notes, never a melody: the player makes the order.
import { type Dsp, glide, path, swell, type Wave } from '../dsp.ts'
import { clack, rattle } from './guns.ts'

/** A, D and F, upwards. D and A are the notes of the music, F is the one of the horn. */
export const RUNGS = [220, 293.7, 349.2, 440, 587.3, 698.5, 880, 1174.7] as const
/** One knock. k is the step: a big tin at first, then smaller ones with a link of chain on them, then brass. take: struck in the middle, or at the rim, where the high ones answer more and the other way round. */
export function rung(d: Dsp, k: number, take = 0): Wave {
  const f = RUNGS[k] * d.rand(.993, 1.007), x = d.buf(.7), brass = k > 5, up = (take % 2 ? -1.3 : .75) * d.rand(.9, 1.1), low = take % 2 ? .3 : .5
  // The note, and over it what makes it a tin and no whistle: a lid that rings crooked, 2.4 and 3.7 times as high and not in tune with it.
  d.add(x, d.modes(.65, brass ? [[f, 1, .48], [f * 2.003, .6, .36], [f * 2.76, .5 * up, .24], [f * 4.1, .4 * up, .14], [f * .5, low, .45]] : [[f, 1, .34], [f * 1.012, .35, .3], [f * 2.41, .95 * up, .22], [f * 3.73, .9 * up, .14], [f * 5.6, .7, .08], [f * .5, low, .24]], .004), .75)
  d.add(x, d.env(d.band(d.white(.05), Math.min(2600, f * 2.6), .7), .0006, .018), brass ? .5 : 1.1); d.add(x, d.env(d.low(d.white(.05), 420), .001, .03), brass ? .3 : .8)
  if (k > 2) d.add(x, d.high(rattle(d, .09, 4, .7), 900), brass ? .1 : .2, .035)
  // Two kills strike one tin. A longer run lets a second piece of brass ring in sympathy.
  if (k) d.add(x, d.modes(.45, [[f * .75, .82, .4], [f * 1.5, .46, .29], [f * 2.99, .21, .18]], .005), k * .085, .067)
  return d.seal(d.low(x, 6500), .0008, .15)
}
/** The Foreman punches in. A cracked ship's bell, two close partials beating against each other,
 *  a second, softer strike, and a sustained cold breath below it. */
export function bell(d: Dsp): Wave {
  const x = d.buf(3.1)
  const brass = d.modes(2.8, [[110, .72, 2.3], [220, 1, 2.9], [222.6, .55, 2.5], [265, .42, 1.8], [329, .38, 1.6], [440, .5, 1.2], [606, .35, .95], [876, .31, .7], [1182, .24, .52]])
  d.add(brass, d.peak(clack(d, 2.6, .48, .75)), .8)
  d.add(x, brass)
  d.add(x, brass, .55, .48)
  const breath = d.band(d.pink(2.6), glide(1200, 170, 1.5), 1.65)
  d.add(x, d.gain(d.peak(breath), swell([0, 0], [.35, .42], [1.1, .64], [2.55, 0])), .9, .11)
  return d.seal(x, .0006, .26)
}
/** A warning, heard at the shoulder wind-up. No impact at the end as the rush can be interrupted. */
export function wind(d: Dsp): Wave {
  const x = d.buf(.77)
  d.add(x, d.modes(.6, [[220, .75, .57], [265, .42, .45], [440, .56, .29], [606, .43, .2]]))
  const drag = d.band(d.pulses(.67, glide(48, 135, .57), .55), glide(340, 1510, .59), 1.7)
  d.add(x, d.gain(d.peak(drag), swell([0, 0], [.1, .33], [.56, 1], [.67, 0])), 1.2, .018)
  return d.seal(x, .0004, .07)
}
/** The same bell as the warning, now answered a fifth lower by the hull in D. */
export function answer(d: Dsp): Wave {
  const x = d.buf(1.55)
  d.add(x, d.modes(.68, [[220, 1, .46], [440, .43, .34], [606, .33, .25], [876, .19, .16]]))
  d.add(x, d.peak(clack(d, 2.4, .6, .7)), .65)
  d.add(x, d.modes(1.4, [[73.4, .66, .94], [146.8, 1, 1.26], [293.7, .66, 1.05], [440, .44, .7], [805, .26, .33]]), 1, .115)
  d.add(x, d.env(d.low(d.pink(.75), glide(1700, 240, .33)), .012, .69), 1.7, .122)
  return d.seal(x, .0006, .14)
}
/** The end of a row: the chain runs out through a brass eye, and the lid falls shut. That is the last of it. size 0 .. 2. */
export function rungs(d: Dsp, size: number): Wave {
  const run = [.24, .42, .66][size], x = d.buf(run + 1.5), links = [6, 12, 21][size]
  // It gets faster, as a chain does that falls.
  for (let i = 0; i < links; i++) d.add(x, clack(d, d.rand(.5, .8), .4, d.rand(.8, 1.1)), .16 + .16 * i / links, run * Math.pow(i / links, .72))
  if (size) for (const [f, t] of size > 1 ? [[293.7, 0], [440, .11], [587.3, .24]] : [[293.7, 0], [440, .13]]) d.add(x, d.modes(1.2, [[f, .7, .34], [f * 2.003, .3, .2], [f * 2.76, .1, .1], [f * .5, .25, .3]], .004), .42, run + t * .5 - .06)
  d.add(x, d.modes(.3, [[d.about(196, .03), 1, .07], [d.about(415, .03), .6, .05], [d.about(905, .04), .35, .03]], .02), .9, run); d.add(x, d.env(d.sine(.16, glide(150, 78, .05)), .001, .08), .9, run); d.add(x, d.env(d.low(d.white(.05), 1900), .0006, .02), .6, run)
  return d.seal(d.low(x, 7000), .001, .2)
}
/** A tide is held: the hull is struck, and brass opens over it, one reed after the other: D2, A2, D3, A3. It gives way to the water that runs off. */
export function held(d: Dsp): Wave {
  const s = 4.6, x = d.buf(s)
  d.add(x, d.drive(d.gain(d.sine(2.4, path([0, 112], [.05, 73.4], [2.4, 71])), t => Math.min(1, t / .004) * Math.exp(-t * 2.1)), 1.8, .2), .9)
  d.add(x, d.modes(2.6, [[d.about(146.8, .004), .6, .9], [d.about(233, .02), .3, .6], [d.about(391, .02), .22, .45], [d.about(660, .03), .1, .25]], .01), .5); d.add(x, d.env(d.low(d.white(.3), glide(1600, 260, .12)), .001, .12), .7)
  // Brass: a rough reed that opens as it is blown harder, and closes again. The higher ones come in later.
  for (const [f, t, v] of [[73.4, .1, .8], [110, .3, .62], [146.8, .55, .6], [220, .8, .26]]) {
    const sec = 3.4 - t * .5, y = d.pulses(sec, u => f * (1 + .0016 * Math.sin(u * 27) * Math.min(1, u)), .02, .4); d.low(y, path([0, f * 1.5], [.5, f * 7], [1.1, f * 5], [sec, f * 1.4])); d.peak(y); d.gain(y, swell([0, 0], [.28, 1], [1.2, .75], [sec, 0])); d.add(x, y, v * .5, t)
  }
  return d.seal(d.peak(d.low(x, 3200)), .001, .7)
}
