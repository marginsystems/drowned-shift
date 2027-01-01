// The things in the cannery: planks and nails, shutters, the freezer door, the crane, tins, brass tokens.
import { clamp, type Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { casing, clack, rattle, slide } from './guns.ts'
import { splash } from './dead.ts'

const NAIL: Mode[] = [[2650, .7, .05], [4120, .6, .04], [6350, .35, .025]]
const BOARD: Mode[] = [[165, 1, .09], [318, .8, .07], [590, .5, .045], [1010, .35, .03]]
/** Something that sticks and slips: a nail drawn out of wood, a dry hinge, a key through tin. */
export function creak(d: Dsp, sec: number, from: number, to: number, body: readonly Mode[], rough = .35): Wave {
  let bend = 0; const line = glide(from, to, sec), x = d.pulses(sec, t => { bend += (d.r() - .5) * .16; bend *= .985; return line(t) * (1 + bend) }, rough, .2)
  const y = d.ring(x, body, .03); let g = 0, to2 = 1; return d.gain(d.peak(y), t => { if (d.r() < .0006) to2 = d.rand(.15, 1); g += (to2 - g) * .002; return g * Math.sin(Math.PI * Math.min(1, t / sec)) ** .5 })
}
const knock = (d: Dsp, size = 1): Wave => d.mix([d.modes(.13, BOARD.map(([f, g, t]) => [f / size, g, t] as Mode), .07), 1], [d.env(d.band(d.white(.03), 1700, .7), .0003, .018), .7])

/** A wet hand takes hold of a plank: the palm lands, and the fingers come down behind it, one after the other. */
export function plankHand(d: Dsp): Wave {
  const x = d.buf(.42), tap = (f: number, v: number, t: number) => d.add(x, d.mix([d.modes(.07, [[f, 1, .03], [f * 1.93, .6, .02], [f * 3.4, .35, .012]], .06), 1], [d.env(d.low(d.white(.02), 2600), .0004, .012), .6]), v, t)
  d.add(x, d.mix([d.env(d.low(d.white(.08), glide(2300, 420, .05)), .001, .055), 1], [d.modes(.12, BOARD, .08), .9], [d.env(d.sine(.1, glide(150, 84, .05)), .002, .07), .5]), .8)
  let t = d.rand(.03, .045); for (let i = 0; i < 4; i++) { tap(d.hz(340, 620), d.rand(.3, .6), t); t += d.rand(.014, .03) }
  d.add(x, d.gain(d.bubbles(.3, 40, 700, 3000, .1), t => Math.exp(-t * 9)), .14, .03); return d.seal(x, .0006, .06)
}
const SQUEAL: Mode[] = [[1460, 1, .02], [2550, .8, .016], [3900, .5, .012]]
/** A plank gives under one heave, as long as the heave is. bad 0: it groans along the grain, 1: the nails squeal as they come, 2: it splits. */
export function plankCreak(d: Dsp, bad: number): Wave {
  const s = d.rand(.3, .42) + bad * .04, x = d.buf(s + .22), low = d.hz(62, 88) * (1 + bad * .12)
  d.add(x, creak(d, s, low, low * d.rand(1.5, 1.9), [[240, .8, .06], [505, .9, .045], [890, .5, .03], [1600, .22, .02]], .55), 1)
  if (bad) d.add(x, creak(d, s * .8, d.hz(300, 440), d.hz(620, 980), SQUEAL, .35), .6 + .15 * bad, d.rand(.02, .06))
  const many = [3, 7, 18][bad]; for (let i = 0; i < many; i++) d.add(x, d.env(d.band(d.white(.03), d.hz(500, 2600), 1.6), .0004, d.rand(.006, .018)), d.rand(.15, .45) * (1 + bad * .35), s * Math.pow((i + d.r()) / many, .8))
  // Something inside lets go, but not yet all of it.
  if (bad > 1) d.add(x, d.drive(knock(d, d.rand(1, 1.3)), 1.4), .75, s * d.rand(.35, .6))
  return d.seal(x, .004, .08)
}
/** A plank comes off: it cracks, wood tears along the grain, the nails squeal out and it clatters down. The heaves before it are plankCreak(). */
export function plankTear(d: Dsp): Wave {
  const x = d.buf(1.15), s = d.rand(.012, .03); d.add(x, creak(d, .16, d.hz(700, 1000), d.hz(1200, 1700), SQUEAL, .3), .3, s)
  for (let i = 0; i < 16; i++) d.add(x, d.env(d.band(d.white(.03), d.hz(600, 3200), 1.6), .0004, d.rand(.008, .02)), d.rand(.2, .7) * (1 - i / 26), .2 * Math.pow((i + d.r()) / 16, 1.3))
  const snap = d.mix([knock(d, .85), 1.1], [d.env(d.high(d.white(.05), 1200), .0002, .035), .9], [d.env(d.sine(.14, glide(190, 85, .05)), .0008, .1), .9]); d.drive(snap, 1.8); d.add(x, snap, 1, s)
  let t = s + d.rand(.3, .42), v = .6; for (let i = 0; i < 4; i++) { d.add(x, knock(d, d.rand(.9, 1.25)), v, t); t += d.rand(.05, .13); v *= .62 } d.add(x, d.modes(.1, NAIL, .1), .12, t)
  return d.seal(x, .002, .05)
}
/** The last plank of a window: all of it gives at once, under more weight than any before. The stumps come down after it, the sea comes over the sill, and the wind stands in the hole. */
export function lastPlank(d: Dsp): Wave {
  const x = d.buf(3.05), tear = d.rand(.02, .04); d.add(x, creak(d, tear + .12, 260, 720, [[640, 1, .03], [1180, .8, .02], [2050, .4, .014]], .4), .5)
  const snap = d.mix([knock(d, 1.9), 1.2], [knock(d, 1.1), .9, .012], [d.env(d.band(d.white(.09), glide(2100, 700, .08), .5), .0003, .06), .9], [d.env(d.sine(.34, glide(128, 44, .09)), .001, .26), 1.3]); d.drive(d.peak(snap), 2.6); d.add(x, snap, 1.7, tear)
  // It tears along the whole window: the grain lets go from one end to the other.
  for (let i = 0; i < 34; i++) d.add(x, d.env(d.band(d.white(.04), d.hz(420, 2200), 1.4), .0004, d.rand(.01, .03)), d.rand(.25, .7) * (1 - i / 48), tear + .3 * Math.pow((i + d.r()) / 34, .8))
  for (const [t, size, v] of [[.12, 1.1, .5], [.2, .95, .42], [.29, 1.3, .5]]) d.add(x, knock(d, size), v, tear + t * d.rand(.85, 1.02))
  let t = tear + d.rand(.5, .58), v = .6; for (let i = 0; i < 5; i++) { d.add(x, knock(d, d.rand(1.3, 1.9)), v, t); t += d.rand(.07, .16); v *= .6 } d.add(x, d.modes(.1, NAIL, .1), .1, t)
  d.add(x, splash(d, 1.5, 2), .5, tear + .1); const wind = d.band(d.pink(2.6), path([0, 340], [.5, 720], [1.4, 420], [2.6, 300]), 1.5); d.gain(wind, swell([0, 0], [.4, 1], [1.3, .55], [2.6, 0])); d.add(x, d.peak(wind), .3, tear + .15)
  return d.seal(x, .002, .3)
}
/** Two blows that send the nail home: the second higher and harder. step tunes both a little. index.ts bends the pitch by how many boards hang. */
export function hammer(d: Dsp, step: number): Wave {
  const x = d.buf(.62), blow = (tune: number, hard: number) => d.mix([d.modes(.08, NAIL.map(([f, g, t]) => [f * tune, g, t] as Mode), .02), .55], [knock(d, 1.1), 1], [d.env(d.sine(.1, glide(210, 120, .04)), .0006, .07), .8 * hard])
  const tune = .92 + step * .035; d.add(x, blow(tune, .7), .8); d.add(x, blow(tune * 1.13, 1), 1, d.rand(.19, .22)); d.add(x, creak(d, .07, 300, 190, BOARD, .4), .2, .27); return d.seal(x, .0004, .04)
}
/** A roller shutter: the bolt, then slats running up over the drum, faster, and the stop. */
export function shutter(d: Dsp): Wave {
  const x = d.buf(2.7); d.add(x, clack(d, 2.2, 1.6, .8), 1); d.add(x, d.modes(.6, [[182, .8, .5], [337, .7, .42], [611, .5, .3], [1190, .3, .2]], .04), .6, .06)
  let t = .22, gap = .085; while (t < 1.95) { d.add(x, d.mix([d.modes(.14, [[d.about(410, .1), .6, .1], [d.about(890, .1), .7, .09], [d.about(1720, .1), .5, .06], [d.about(3300, .1), .3, .03]]), 1], [d.env(d.band(d.white(.03), 2300, .8), .0005, .02), .5]), d.rand(.28, .5), t); t += gap * d.rand(.85, 1.15); gap = Math.max(.034, gap * .95) }
  const roll = d.band(d.brown(1.8), 210, .8); d.gain(roll, swell([0, 0], [.4, 1], [1.6, 1], [1.8, 0])); d.add(x, d.peak(roll), .4, .2)
  d.add(x, d.modes(.6, [[140, 1, .45], [296, .8, .4], [521, .6, .3], [1030, .4, .2]], .03), 1, 1.98); d.add(x, rattle(d, .2, 5, 1.8), .3, 2.02); return d.seal(x, .0006, .15)
}
/** The freezer door: a long lever, the seal lets go with a kiss, air falls out, the weight swings and settles. */
export function freezer(d: Dsp): Wave {
  const x = d.buf(2.8); d.add(x, clack(d, 2.6, 1.2, .7), .9); d.add(x, d.env(d.sine(.2, glide(140, 70, .08)), .001, .16), 1, .02)
  const kiss = d.band(d.white(.18), glide(500, 1900, .15), 2); d.gain(kiss, t => (t / .18) ** 2); d.add(x, kiss, .8, .28); d.add(x, d.env(d.sine(.15, glide(80, 130, .1)), .01, .1), .8, .44)
  const cold = d.low(d.pink(1.8), path([0, 3000], [.4, 1300], [1.8, 300])); d.gain(cold, swell([0, 0], [.12, 1], [.7, .5], [1.8, 0])); d.add(x, cold, .8, .45)
  d.add(x, creak(d, 1.1, 46, 74, [[230, 1, .12], [415, .8, .1], [820, .5, .07], [1530, .25, .04]], .45), .5, .7); d.add(x, d.modes(.6, [[92, 1, .4], [207, .7, .3], [433, .4, .2]], .03), .8, 1.85); return d.seal(x, .0006, .2)
}
/** The net gate: a ratchet, wet rope, corks and rings, and it falls slack. */
export function netGate(d: Dsp): Wave {
  const x = d.buf(2.3); for (let i = 0, t = 0; t < 1.3; i++, t += d.rand(.07, .1)) { d.add(x, clack(d, 1.4, .5, .85 + i * .02), .55, t); d.add(x, d.modes(.1, [[d.about(520, .1), .5, .07], [d.about(940, .1), .3, .05]]), .3, t + .01) }
  const rope = d.band(d.pink(1.5), path([0, 500], [1.5, 1100]), 1); d.gain(rope, t => (.5 + .5 * Math.sin(t * 38)) * Math.sin(Math.PI * t / 1.5)); d.add(x, rope, .8)
  d.add(x, rattle(d, .5, 14, 1.5), .35, 1.3); d.add(x, splash(d, .7, 1.3), .5, 1.42); return d.seal(x, .0006, .15)
}

const TOKEN: Mode[] = [[2890, 1, .16], [4370, .75, .13], [6480, .5, .09], [8950, .3, .05]]
/** Brass tokens. One is a tick, more of them pour. */
export function tokens(d: Dsp, count: number): Wave {
  const x = d.buf(.3 + count * .06), one = () => { const f = d.about(1, .09); return d.modes(.17, TOKEN.map(([a, g, t]) => [a * f, g, t] as Mode), .008) }
  for (let i = 0; i < count; i++) { const t = count > 1 ? i * .042 * d.rand(.6, 1.4) : 0; d.add(x, one(), d.rand(.5, 1), t); if (count > 1) d.add(x, one(), d.rand(.15, .4), t + d.rand(.03, .07)) } return d.seal(x, .0004, .04)
}
/** Pushed over a counter, and swept into a drawer. */
export function pay(d: Dsp): Wave { const x = d.buf(.75); d.add(x, tokens(d, 5), .7); d.add(x, slide(d, .16, 1300, 700), .5, .2); d.add(x, knock(d, 1.2), .9, .36); d.add(x, tokens(d, 3), .3, .37); return d.seal(x, .0004, .05) }
/** No: a drawer that is locked, tried twice. */
export function refused(d: Dsp): Wave { const x = d.buf(.4), shut = () => d.mix([d.modes(.08, [[128, 1, .07], [247, .8, .05], [530, .3, .03]], .02), 1], [clack(d, 1.6, .15, .6), .4]); d.add(x, shut(), 1); d.add(x, shut(), .8, .115); return d.seal(x, .0008, .04) }
/** A tool comes off its hook. */
export function unhook(d: Dsp): Wave { const x = d.buf(.7); d.add(x, clack(d, 1.5, 1.6, .9), .8); d.add(x, d.modes(.5, [[705, .5, .35], [1533, .4, .28], [2610, .3, .2]], .04), .5, .01); d.add(x, rattle(d, .12, 5, 1.2), .5, .16); d.add(x, clack(d, 1.2, .6), .9, .36); return d.seal(x, .0004, .06) }
/** A gun on the bench: the bolt comes out, a brass ring for each level is driven on with two blows of a mallet, oil, and the bolt goes home. */
export function overhaul(d: Dsp, level: number): Wave {
  const x = d.buf(2.3), pace = [.46, .34, .27][level - 1]; let t = .27; d.add(x, slide(d, .12, 1700, 800), .5); d.add(x, clack(d, 1.5, .6, .9), .8, .09)
  for (let k = 0; k < level; k++, t += pace) for (const [after, tune, v] of [[0, 1, .75], [pace * .42, 1.12, 1]]) {
    // As it gets tight it sounds higher, and shorter: it is no loose ring any more.
    const f = 610 * tune * (1 + k * .09); d.add(x, d.modes(.34, [[f, 1, .2 / tune], [f * 2.71, .6, .11], [f * 4.9, .25, .05]], .01), .5 * v, t + after); d.add(x, d.env(d.sine(.12, glide(190, 105, .04)), .0008, .07), .9 * v, t + after); d.add(x, d.env(d.low(d.white(.04), 1500), .0005, .014), .6 * v, t + after)
  }
  t += .02; d.add(x, slide(d, .16, 700, 1500), .3, t); d.add(x, slide(d, .16, 1500, 700), .34, t + .17); d.add(x, slide(d, .07, 900, 2100), .5, t + .37); d.add(x, clack(d, 2.1, .9, .85), 1.1, t + .43); d.add(x, d.env(d.sine(.12, glide(150, 78, .05)), .001, .08), .8, t + .435)
  // The brass sings under tension, then locks into a chord when the bolt meets the frame.
  const ring = [293.7, 349.2, 440][level - 1]
  const charge = d.band(d.pulses(.43, glide(43, 140, .42), .25), glide(315, ring * 3, .41), 1.2)
  d.add(x, d.gain(d.peak(charge), swell([0, 0], [.34, .17], [.41, .4], [.43, 0])), 1, t)
  // Keep the lock in time with the hands, even after all three pairs of taps.
  d.add(x, d.modes(.21, [[ring, .42, .16], [ring * 1.5, .32, .13], [ring * 2.71, .2, .08]], .003), 1, t + .435)
  return d.seal(x.subarray(0, Math.ceil((t + .65) * d.rate)) as Wave, .0006, .075)
}
/** What the rings of an overhauled gun do after a shot. */
export function ringing(d: Dsp): Wave { const f = d.hz(560, 610), x = d.modes(.9, [[f, 1, .62], [f * 1.49, .7, .5], [f * 2.76, .28, .26], [f * 4.05, .08, .12]], .01); return d.seal(d.gain(x, t => Math.min(1, t / .006)), .002, .2) }
export function ammo(d: Dsp): Wave { const x = d.buf(.8); d.add(x, knock(d, 1.3), .8); for (let i = 0; i < 14; i++) d.add(x, casing(d, d.rand(.8, 1.5), .2), d.rand(.12, .4), .04 + d.r() * .4); d.add(x, clack(d, 1.3, .5), .9, .52); return d.seal(x, .0006, .05) }

/** When what of an odd tin is heard, in seconds after the sale: as one sees it (EAT in src/stations/meal.ts; test/sound/recipes.test.ts holds the two together). */
export const MEAL = { catch: .2, pulls: [.36, .71], pull: .29, air: 1, gulps: [1.15, 1.3], toss: 1.46, floor: [2.09, 2.43, 2.57] } as const
/** An odd tin: the locker springs open and the tin leaps into the hand, the lid comes off in two pulls, the air goes in, it is eaten, and the empty one lands on the floor. */
export function tin(d: Dsp): Wave {
  const x = d.buf(3), { floor } = MEAL; d.add(x, clack(d, 1, .9, 1.2), .6); d.add(x, d.env(d.sine(.16, glide(190, 420, .1)), .001, .09), .3, .01); d.add(x, knock(d, .8), .4, .07)
  d.add(x, d.env(d.low(d.white(.06), 1300), .0008, .03), .5, MEAL.catch); d.add(x, d.modes(.18, [[930, .6, .05], [1720, .4, .04]], .03), .3, MEAL.catch)
  MEAL.pulls.forEach((t, k) => d.add(x, creak(d, MEAL.pull, d.hz(170, 210) + k * 40, d.hz(240, 290) + k * 60, [[1240, .7, .03], [2380, 1, .03], [3710, .8, .022], [5200, .5, .015]], .22), .55 + .1 * k, t))
  d.add(x, d.env(d.sine(.09, glide(330, 720, .05)), .001, .06), .8, MEAL.air + .01); d.add(x, d.env(d.band(d.white(.12), glide(900, 2600, .08), 1.5), .003, .08), .6, MEAL.air); d.add(x, d.modes(.3, [[1105, .6, .1], [1960, .5, .08], [3240, .4, .06]], .02), .4, MEAL.air + .03)
  for (const t of MEAL.gulps) { d.add(x, d.env(d.sine(.11, path([0, 170], [.045, 290], [.11, 130])), .008, .1), .85, t); d.add(x, d.env(d.band(d.white(.07), 700, 2), .008, .05), .4, t - .01) }
  d.add(x, d.gain(d.band(d.white(.24), path([0, 500], [.1, 1300], [.24, 600]), .9), swell([0, 0], [.1, 1], [.24, 0])), .16, MEAL.toss)
  // It is empty and light: hardly any body, all of it rim. Then it rolls a little and lies still.
  floor.forEach((t, k) => { const v = [1, .5, .22][k]; d.add(x, d.modes(.34, [[d.about(1190, .05), .8, .09], [d.about(2080, .05), .7, .08], [d.about(3370, .05), .45, .05], [d.about(4900, .05), .2, .03]], .02), .55 * v, t); d.add(x, d.env(d.low(d.white(.03), 1800), .0004, .012), .45 * v, t) })
  for (let t = 2.62, v = .16; t < 2.85; t += d.rand(.03, .05), v *= .75) d.add(x, d.modes(.08, [[d.about(1320, .08), .8, .03], [d.about(2240, .08), .5, .02]], .02), v, t); return d.seal(x, .0004, .08)
}
/** A tin's strength leaves you. */
export function tinLost(d: Dsp): Wave { const x = d.modes(1.1, [[1105, .5, .9], [1960, .4, .6], [3240, .2, .3]], .01), y = d.env(d.sine(1, glide(220, 82, .8)), .03, 1); return d.seal(d.mix([x, .35], [y, .7], [d.env(d.low(d.pink(.9), glide(1800, 220, .8)), .02, .9), .6]), .002, .12) }

/** The crane at work, two seconds that go round: motor, teeth, links over the drum. */
export function hoist(d: Dsp): Wave {
  const s = 2.2, x = d.buf(s), motor = d.pulses(s, t => 47 + 1.6 * Math.sin(t * 5.71), .12, .4); d.add(x, d.peak(d.low(d.ring(motor, [[94, 1, .05], [188, .8, .04], [410, .6, .03], [1180, .3, .02]]), 1900)), .6)
  for (let t = .01; t < s - .1; t += .1) d.add(x, d.modes(.12, [[d.about(735, .05), .6, .08], [d.about(1620, .05), .6, .07], [d.about(2950, .05), .4, .04]]), d.rand(.3, .5), t); d.add(x, d.gain(d.bubbles(s, 34, 600, 2600, .1), .35), .4); return d.loop(d.drive(d.peak(x), 1.3), .15)
}
/** The crate breaks the surface: a heavy pull, water off all four sides. */
export function crateUp(d: Dsp): Wave { const x = d.buf(2.6); d.add(x, splash(d, 1.5, 3), 1, .05); const pour = d.band(d.white(2.2), path([0, 900], [2.2, 2400]), .5); d.gain(pour, swell([0, 0], [.25, 1], [1, .5], [2.2, 0])); d.add(x, pour, .4, .15); d.add(x, d.gain(d.bubbles(2.2, t => 170 * Math.exp(-t) + 10, 300, 2400), t => Math.exp(-t * .9)), .5, .2); d.add(x, d.modes(.8, [[86, 1, .6], [173, .7, .5], [402, .4, .3]], .03), .8); return d.seal(x, .004, .25) }
/** The jacks take hold of the lid: a ratchet, five teeth, and the wood under it gives a little. */
export function crateJack(d: Dsp): Wave { const x = d.buf(.8); for (let i = 0, t = .02; i < 5; i++, t += .062) d.add(x, clack(d, 1.1, .7, .8), .5 + .1 * i, t); d.add(x, creak(d, .36, 74, 118, BOARD, .5), .55, .2); return d.seal(x, .002, .12) }
/** Something in there wants out: a fist on thick wet planks, heard through them. */
export function crateKnock(d: Dsp): Wave {
  const x = d.buf(.62); d.add(x, d.modes(.34, [[94, 1, .1], [167, .95, .085], [312, .65, .055], [574, .35, .03]], .05), 1); d.add(x, d.env(d.low(d.white(.06), 820), .0008, .035), .7)
  d.add(x, d.low(d.bubbles(.4, t => 60 * Math.exp(-t * 6), 160, 620, .2), 900), .22, .03); d.add(x, d.modes(.16, [[1190, .7, .04], [1870, .5, .03]], .08), .09, .012); return d.seal(d.drive(d.peak(d.low(x, 2600)), 2.4), .001, .1)
}
/** The lid goes over: hinges that have been under water, then all of it lands on its back. .48 s from one to the other. */
export function crateLid(d: Dsp): Wave {
  const x = d.buf(1.55); d.add(x, creak(d, .47, 58, 168, BOARD, .45), .8); d.add(x, d.modes(.7, [[71, 1, .22], [118, .9, .17], [233, .7, .11], [466, .4, .06], [905, .25, .04]], .03), 1.3, .48); d.add(x, d.env(d.low(d.white(.12), 2100), .0007, .06), .9, .48)
  d.add(x, clack(d, 1.7, 1.3, .7), .5, .495); d.add(x, knock(d, 1.4), .34, .66); d.add(x, knock(d, 1.2), .16, .77); return d.seal(x, .003, .2)
}
/** One more find comes up and sinks back: a tick, so that you hear them get slower. */
export function crateFind(d: Dsp): Wave { const x = d.buf(.45); d.add(x, d.modes(.36, [[d.about(262, .02), d.rand(.3, .8), .075], [d.about(655, .02), d.rand(.5, .9), .085], [d.about(1310, .06), d.rand(.3, .8), .06], [d.about(2130, .1), d.rand(.15, .6), .04]], .015), 1); d.add(x, d.env(d.low(d.white(.03), 2600), .0006, .014), .3); d.add(x, d.gain(d.bubbles(.3, 40, 700, 2200, .1), t => Math.exp(-t * 9)), .22, .02); return d.seal(d.drive(d.peak(x), 1.8), .001, .08) }
const bell = (d: Dsp, f: number, long: number): Wave => d.modes(long * 1.25, [[f * .5, .45, long], [f, .9, long * .85], [f * 1.189, .22, long * .6], [f * 1.5, .3, long * .65], [f * 2.003, .4, long * .5], [f * 2.74, .16, long * .3], [f * 4.1, .06, long * .16]], .002)
/** What no wall sells: the ship's bell under the hoist, struck twice, and the water thrown off. To be heard across the hall. */
export function crateGreat(d: Dsp): Wave { const x = d.buf(3.1); d.add(x, bell(d, 587.3, 2.1), 1, .01); d.add(x, bell(d, 880, 2.1), .95, .2); d.add(x, d.env(d.sine(1.1, glide(116, 73.4, .1)), .004, .8), .8, .01); d.add(x, splash(d, .7, .8), .3, .03); d.add(x, tokens(d, 3), .22, .3); d.low(x, 6200); return d.seal(x, .001, .5) }
/** A fair one: one stroke, short. */
export function crateGood(d: Dsp): Wave { const x = d.buf(1.1); d.add(x, bell(d, 440, .62), .8, .01); d.add(x, knock(d, 1.1), .6); d.add(x, splash(d, .4, .5), .16, .02); return d.seal(x, .0008, .2) }
/** A poor one: wet, flat, and full of weed. */
export function cratePoor(d: Dsp): Wave { const x = d.buf(.95); d.add(x, d.env(d.sine(.3, glide(126, 66, .07)), .002, .14), 1); d.add(x, d.env(d.low(d.pink(.24), glide(1500, 320, .1)), .002, .12), 1.1); d.add(x, d.low(splash(d, .45, 1.1), 1500), .5, .02); d.add(x, d.gain(d.bubbles(.6, 22, 240, 900, .25), t => Math.exp(-t * 4)), .4, .22); d.low(x, 2400); return d.seal(x, .001, .12) }
/** The trolley on its rail with somebody in the net: wheels, joints, a rope that turns, water that drips off him. Goes round. */
export function rail(d: Dsp): Wave {
  const s = 2.4, x = d.buf(s); d.add(x, d.peak(d.ring(d.high(d.low(d.brown(s), 700), 60), [[83, 1, .06], [207, .8, .05], [523, .5, .03], [1310, .25, .02]])), .55); for (let t = .02; t < s - .2; t += .4) for (const k of [0, .07]) d.add(x, d.modes(.2, [[d.about(286, .03), .8, .07], [d.about(741, .03), .6, .05], [d.about(1530, .03), .3, .03]]), k ? .35 : .6, t + k)
  d.add(x, creak(d, .8, 21, 34, [[262, 1, .04], [471, .8, .035], [838, .4, .02]], .5), .45, .7); d.add(x, d.gain(d.bubbles(s, 9, 700, 2300, .12), .4), .5); return d.loop(d.peak(x), .15)
}
/** Only something drowned: it sighs, and goes back down. */
export function crateSunk(d: Dsp): Wave { const x = d.buf(3); d.add(x, d.env(d.pulses(1.4, glide(74, 41, 1.2), .6), .2, 1.6), .25); const y = d.ring(x, [[290, 1, .02], [690, .7, .016], [1900, .3, .01]]); d.peak(y, .5); d.add(y, splash(d, 1.4, 3), 1, .75); d.add(y, d.gain(d.bubbles(2, t => 60 * Math.exp(-t * .8), 130, 700, .2), t => Math.exp(-t * .8)), .7, .95); d.add(y, d.modes(1, [[233, .5, .9], [277, .5, .8]], .004), .35, .05); return d.seal(y, .004, .3) }

/** Small and glowing: a wet finger on a glass rim. */
export function glint(d: Dsp): Wave { const x = d.buf(1.5); for (const [f, v] of [[1318, .6], [1331, .5], [1980, .35], [2637, .2]]) { const s = d.sine(1.5, f); d.gain(s, swell([0, 0], [.18, 1], [.6, .5], [1.5, 0])); d.add(x, s, v) } d.add(x, d.gain(d.bubbles(1, 30, 1200, 3800, .1), t => Math.exp(-t * 2)), .3); return d.seal(x, .004, .15) }
/** The same glass, three seconds that go round, for as long as it lies there. */
export function lure(d: Dsp): Wave { const s = 3, x = d.buf(s), k = d.pick([1, 1.122]); for (const [f, v, beat] of [[660, .5, 1], [990, .4, 2], [1320, .3, 1], [1329, .3, 2]] as const) { const hz = Math.round(f * k * s) / s; d.add(x, d.fill(s, t => Math.sin(6.28318530718 * hz * t) * (.6 + .4 * Math.sin(6.28318530718 * beat * t / s))), v) } return x }
export function pickup(d: Dsp, id: 'fullcrate' | 'deadcalm' | 'doublescrip' | 'boards'): Wave {
  const x = d.buf(2.4), chord = (notes: number[], when: number, fade: number, v: number) => { for (const n of notes) d.add(x, d.modes(fade * 1.1, [[n, .6, fade], [n * 2.76, .2, fade * .4]], .002), v / notes.length, when) }
  if (id === 'fullcrate') { for (let i = 0; i < 30; i++) d.add(x, casing(d, d.rand(.8, 1.7), .25), d.rand(.15, .5), Math.pow(d.r(), .8) * .8); d.add(x, clack(d, 1.5, 1), 1, .85); d.add(x, clack(d, 1.3, 1.1), 1.1, 1.01); chord([196, 294], 0, 1.4, .9) }
  if (id === 'doublescrip') { d.add(x, tokens(d, 22), .8); chord([392, 588], 0, 1, .6); chord([440, 660], .32, 1.3, .7) }
  if (id === 'boards') { for (let i = 0; i < 6; i++) { d.add(x, hammer(d, i), .7 + i * .06, i * .17) } chord([165, 247], 0, 1.5, .9) }
  if (id === 'deadcalm') {
    // The sea breathes in, everything stops, and then they fall.
    const pull = d.band(d.pink(.75), glide(180, 1500, .7), .9); d.gain(pull, t => Math.min(1, t / .72) ** 3 * clamp((.725 - t) / .005, 0, 1)); d.add(x, d.peak(pull), .9); const drop = d.env(d.sine(1.4, glide(74, 27, .7)), .004, 1.4); d.drive(drop, 2); d.add(x, drop, 1.2, .84); d.add(x, d.env(d.low(d.white(.8), glide(2600, 160, .5)), .002, .7), .5, .84); chord([110, 164.8], .84, 1.5, .8)
  }
  return d.seal(x, .002, .15)
}
