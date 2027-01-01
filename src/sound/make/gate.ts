// The dock shutter with its motor: forty-three slats, a drum, a chain, a gearbox and a brake, all of it wet and too old. Each thing that the
// machine does is a sound of its own, because stations says when it happens (door:machine) and no two openings have to be alike.
import { type Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { clack, rattle } from './guns.ts'

/** How long motor and curtain are made, in seconds. The gate at the dock needs 3.5 of them. */
export const RUN = 4.2
/**
 * How the machine at the dock goes, as stations works it out, and the same each time. TURNS: how fast the motor turns, 0 .. 1, from its start: it takes up the
 * slack, stalls against a curtain that sticks to the floor, is free, and stalls half once more when a slat hangs. SLATS: how many go over the drum in a second,
 * from when the bar comes free: it leaps, waits for the motor, and later hangs and jumps. The roll grows, so that they come quicker and quicker.
 */
export const TURNS = path([0, .05], [.08, .53], [.18, 1], [.28, .95], [.38, .8], [.48, .38], [.56, .06], [.66, .1], [.78, .57], [.88, .95], [1, 1], [2.12, 1], [2.2, .9], [2.38, .45], [2.5, .96], [2.6, 1])
export const SLATS = path([0, 11], [.12, 7.4], [.2, 1.5], [.26, 1.5], [.34, 10.2], [.9, 10.6], [1.52, 11.9], [1.6, 4.6], [1.77, 5], [1.8, 20], [1.88, 13], [2.9, 15], [RUN, 15.5])
const BOX: Mode[] = [[176, .9, .13], [322, .8, .1], [548, .6, .08], [905, .4, .05]], SLAT: Mode[] = [[298, .8, .12], [512, .9, .1], [873, .8, .08], [1460, .6, .06], [2510, .4, .035]], HOUSING: Mode[] = [[96, 1, .3], [187, .8, .24], [341, .6, .2], [702, .35, .12]]
const some = (d: Dsp, list: readonly Mode[], by: number): Mode[] => list.map(([f, g, t]) => [f * d.about(1, by), g * d.rand(.6, 1.1), t * d.about(1, .2)])
/** Something heavy that comes to rest: the blow, and what it stands in. */
function thud(d: Dsp, hz: number, sec: number, ring: readonly Mode[]): Wave { return d.mix([d.env(d.sine(sec * 1.6, glide(hz * 1.5, hz * .8, .05)), .0012, sec), 1], [d.modes(sec * 2, ring, .03), .7], [d.env(d.low(d.white(.05), 900), .0006, .03), .6]) }

/** The switch in its box: a coil pulls three contacts shut, which bounce once, and the lid buzzes with it. */
export function contactor(d: Dsp): Wave {
  const x = d.buf(.7); d.add(x, d.peak(clack(d, 1.9, .7, .85)), 1, .002); d.add(x, thud(d, 118, .07, BOX), .9, .003); d.add(x, d.peak(clack(d, 1.4, .4, 1.1)), .4, d.rand(.014, .02))
  const hum = d.drive(d.fill(.62, t => Math.sin(628.3 * t) + .5 * Math.sin(1256.6 * t + 1) + .3 * Math.sin(1885 * t)), 1.8); d.add(x, d.env(hum, .01, .5), .13, .03); return d.seal(x, .0004, .1)
}
/**
 * The motor under its load: the hum of the current, which sags while the curtain is still stuck, the whine of the first pair of wheels that
 * climbs with it, and the growl of the second. It runs until it is stopped, for RUN seconds at most.
 */
export function motor(d: Dsp): Wave {
  // The slower it is held, the more current it draws, and the louder it hums and growls.
  const sway = d.rand(0, 6), speed = (t: number) => TURNS(t) * (1 + .018 * Math.sin(t * 5.1 + sway) + .012 * Math.sin(t * 11.7)), stalls = (t: number) => t < .18 ? 0 : 1 - TURNS(t), load = (t: number) => .66 + .75 * stalls(t) + (t < .18 ? .5 : 0)
  const hum = d.drive(d.fill(RUN, t => load(t) * (Math.sin(628.32 * t) + .55 * Math.sin(1256.6 * t + .7) + .35 * Math.sin(1884.9 * t + 2) + .2 * Math.sin(3769.9 * t))), 1.5)
  const whine = d.mix([d.sine(RUN, t => 412 * speed(t)), 1], [d.sine(RUN, t => 824 * speed(t), 1), .5], [d.sine(RUN, t => 1236 * speed(t), 2), .28]); d.gain(whine, t => .55 + .45 * Math.sin(2 * Math.PI * 23.4 * t) ** 2)
  const growl = d.band(d.pulses(RUN, t => 74 * speed(t), .16, .5), 340, .8), grease = d.gain(d.band(d.pink(RUN), 1500, .6), t => .4 + .6 * Math.sin(Math.PI * 11.6 * t) ** 4)
  d.gain(d.peak(growl), t => .7 + .45 * stalls(t))
  const x = d.mix([d.peak(hum), .5], [d.peak(whine), .34], [growl, 1], [d.peak(grease), .22], [d.peak(d.ring(d.brown(RUN), HOUSING, .02)), .4]); d.peak(d.gain(x, path([0, 0], [.02, .9], [.2, 1], [.9, .82], [RUN - .3, .8], [RUN, 0])))
  // The slack of the chain: link after link lifts off, quicker and quicker.
  for (let t = .02, gap = .024; t < .1; t += gap * d.rand(.85, 1.1), gap *= .8) d.add(x, d.peak(clack(d, d.rand(1, 1.5), .45, d.rand(.85, 1.15))), .35 + (.024 - gap) * 14, t)
  return d.seal(x, .002, .2)
}
/** The curtain going over the drum, slat by slat: each lies down on the last one with a knock, the hinges grate, and the ends scrape in the channels. */
export function curtain(d: Dsp): Wave {
  const x = d.buf(RUN); let t = .03, k = 0
  while (t < RUN - .25) {
    const pace = SLATS(t) / 15, v = (.55 + .45 * pace) * (k % 5 === 3 ? 1.15 : 1) * d.rand(.7, 1.05); d.add(x, d.peak(d.modes(.16, some(d, SLAT, .07), .02)), .62 * v, t); d.add(x, d.env(d.band(d.white(.05), d.hz(1700, 3400), .8), .0004, .03), .5 * v, t + d.rand(0, .006))
    d.add(x, d.env(d.sine(.09, glide(d.rand(120, 150), 84, .04)), .001, .06), .55 * v, t); if (d.r() < .3) d.add(x, clack(d, d.rand(1, 1.6), .4, d.rand(.8, 1.1)), .2 * v, t + d.rand(.02, .05)); t += d.about(1 / (15 * pace), .1); k++
  }
  const scrape = d.band(d.pink(RUN), t => 1250 + 340 * Math.sin(t * 7.3) + 180 * Math.sin(t * 19), .9); d.gain(scrape, t => .45 + .55 * Math.sin(Math.PI * 6.4 * t) ** 2); d.gain(scrape, t => Math.min(1, SLATS(t) / 12)); d.gain(scrape, path([0, 0], [.04, .6], [1, 1], [RUN - .2, .9], [RUN, 0])); d.add(x, d.peak(scrape), .2); return d.seal(x, .002, .15)
}
/** The chain has no slack left: it stands like a bar, and rings. The links that lifted off before that belong to the start of the motor. */
export function chain(d: Dsp): Wave {
  const x = d.buf(.9); d.add(x, thud(d, 92, .16, HOUSING), 1, .004); d.add(x, d.peak(d.modes(.7, [[213, .7, .5], [437, .9, .42], [911, .6, .3], [1530, .4, .2], [2740, .2, .1]], .03)), .55, .004); d.add(x, d.peak(clack(d, 2.1, .9, .8)), .6, .004)
  for (let i = 0; i < 4; i++) d.add(x, d.peak(clack(d, d.rand(1, 1.5), .45, d.rand(.85, 1.15))), .22 - i * .04, .06 + i * d.rand(.04, .06)); return d.seal(x, .0005, .12)
}
/** The bar lets go of the floor: the rubber was stuck in the wet for years and comes off with a smack, the bar groans, and what stood on it runs off. */
export function free(d: Dsp): Wave {
  const x = d.buf(1.35), at = .03, suck = d.band(d.white(at + .01), glide(420, 1700, at), 1.6); d.gain(suck, t => Math.min(1, t / at) ** 2); d.add(x, d.peak(suck), .5); d.add(x, d.env(d.sine(.24, glide(150, 58, .1)), .002, .18), 1, at); d.add(x, d.env(d.low(d.white(.09), 1500), .0006, .05), .7, at)
  const groan = d.ring(d.pulses(.6, glide(52, 88, .5), .4, .3), [[172, 1, .12], [391, .9, .1], [806, .6, .07], [1630, .3, .04]], .03); d.gain(groan, swell([0, 0], [.08, 1], [.6, 0])); d.add(x, d.peak(groan), .45, at + .02)
  const drops = d.bubbles(1.2, path([0, 90], [.4, 40], [1.2, 4]), 700, 3800, .12), rain = d.gain(d.band(d.white(1.1), 3600, .7), path([0, 1], [.3, .45], [1.1, 0])); d.add(x, d.peak(drops), .3, at + .06); d.add(x, d.peak(rain), .16, at + .02); return d.seal(x, .001, .15)
}
/** A slat that hung in its channel jumps out, and all of the sheet above it shakes and groans. */
export function slat(d: Dsp): Wave {
  const x = d.buf(1), at = .012, groan = d.ring(d.pulses(.3, glide(120, 58, .3), .5, .3), SLAT, .06); d.gain(groan, swell([0, 0], [.04, 1], [.3, 0])); d.add(x, d.peak(groan), .26, .06)
  d.add(x, thud(d, 104, .1, some(d, SLAT, .05)), 1, at); d.add(x, d.peak(d.modes(.7, [[143, .8, .4], [231, 1, .36], [388, .8, .3], [745, .5, .2], [1320, .3, .12]], .05)), .8, at); d.add(x, d.peak(clack(d, 1.7, .8, .9)), .7, at); d.add(x, rattle(d, .34, 11, 1.5), .4, .05); return d.seal(x, .001, .12)
}
/** The limit switch: a small click up at the drum, the contacts fall open, and the motor is braked down to nothing in a quarter of a second. */
export function off(d: Dsp): Wave {
  const x = d.buf(.6); d.add(x, d.peak(clack(d, .7, .3, 1.3)), .5, .002); d.add(x, d.peak(clack(d, 1.8, .6, .85)), 1, .016); d.add(x, thud(d, 126, .06, BOX), .7, .017)
  const top = d.rand(385, 425), long = d.rand(.21, .25), down = d.mix([d.sine(.3, glide(top, 48, long), d.rand(0, 6)), 1], [d.sine(.3, glide(top * 2, 96, long), d.rand(0, 6)), .45], [d.band(d.pulses(.3, glide(73, 9, long), .2, .5), 320, .8), .7]); d.gain(down, path([0, 0], [.012, 1], [.16, .5], [.27, 0], [.3, 0])); d.add(x, d.peak(down), .34, .01); return d.seal(x, .0005, .12)
}
/** The two shoes of the brake clap onto their drum and rub until the shaft stands. */
export function shoes(d: Dsp): Wave {
  const x = d.buf(.45), rub = d.ring(d.white(.24), [[640, .6, .05], [1290, 1, .06], [2130, .7, .04]], .04); d.add(x, thud(d, 98, .09, HOUSING), .9, .002); d.add(x, d.peak(clack(d, 2.2, .8, .8)), .8, .002); d.add(x, d.peak(clack(d, 1.9, .5, .9)), .5, d.rand(.012, .02))
  d.gain(rub, path([0, 0], [.012, 1], [.15, .55], [.2, .7], [.215, 0], [.24, 0])); d.add(x, d.peak(rub), .4, .006); return d.seal(x, .0005, .06)
}
/** The shaft stands and all that hangs from it does not: the bar bounces, the chain whips, and it swings until it is still. */
export function rest(d: Dsp): Wave {
  const x = d.buf(1.3); d.add(x, thud(d, 74, .2, some(d, SLAT, .05)), 1, .004); d.add(x, d.peak(d.modes(.5, [[143, .8, .34], [231, 1, .3], [388, .8, .24], [745, .5, .16]], .05)), .6, .004); d.add(x, rattle(d, .24, 10, 1.5), .5, .02)
  for (let i = 0, v = .5, t = .2; i < 3; i++) { d.add(x, d.peak(d.modes(.3, some(d, SLAT, .05), .02)), v * .6, t); d.add(x, rattle(d, .07, 3, 1.5), v * .35, t + .01); const moan = d.ring(d.pulses(.18, d.rand(38, 58), .5, .3), [[188, 1, .1], [402, .7, .08], [866, .4, .05]], .03); d.add(x, d.peak(d.env(moan, .05, .16)), v * .22, t + .05); v *= .55; t += d.about(.22, .08) }
  return d.seal(x, .001, .2)
}
