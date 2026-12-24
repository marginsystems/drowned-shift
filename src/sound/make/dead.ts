// The voices of the drowned. A throat with water in it: pulses that stumble, breath, three or four resonances that move
// like a mouth does, and bubbles that open and close the sound. Then what is left of the body: feet, cloth and water.
import { Dsp, glide, path, swell, type Curve, type Mode, type Wave } from '../dsp.ts'

type Mood = 'idle' | 'chase' | 'attack' | 'hurt' | 'scream' | 'die'
interface Throat { sec: number; pitch: Curve; loud: Curve; rough: number; breath: number; wet: number; push: number; mouth: [t: number, f1: number, f2: number, f3: number][]; size: number }

/** One utterance. size stretches the resonances: a big chest is below 1, a small one above. */
function voice(d: Dsp, v: Throat): Wave {
  const f = (k: 1 | 2 | 3) => path(...v.mouth.map(m => [m[0] * v.sec, m[k] * v.size] as [number, number]))
  // Two cords that do not agree, and air that leaks past them in time with them.
  const cords = d.pulses(v.sec, v.pitch, v.rough), second = d.pulses(v.sec, t => (typeof v.pitch === 'number' ? v.pitch : v.pitch(t)) * .507, Math.min(1, v.rough * 1.3)), air = d.high(d.white(v.sec), 500)
  let flow = 0; for (let i = 0; i < air.length; i++) { flow = Math.max(flow * .997, Math.min(1, Math.abs(cords[i]) * 2)); air[i] *= .3 + flow * .7 }
  const src = d.mix([cords, 1 - v.breath * .6], [second, .55 * v.rough], [air, v.breath * .5])
  const wide = (x: Wave, c: Curve, q: number) => d.band(x, c, q)
  const out = d.mix([wide(src.slice(), f(1), 4.2), 1], [wide(src.slice(), f(2), 6), .62], [wide(src.slice(), f(3), 7), .36], [wide(src.slice(), t => (f(3)(t)) * 1.38, 7), .16], [d.low(src.slice(), 260 * v.size), .42])
  // Water in the throat closes it for a moment, many times a second and never evenly. What is left gets through dull.
  if (v.wet > 0) {
    const shut = d.buf(v.sec); let g = 1, to = 1, left = 0
    for (let i = 0; i < shut.length; i++) { if (left-- <= 0) { to = d.r() < .5 ? 1 : 1 - v.wet * d.rand(.35, 1); left = d.rate / d.rand(16, 52) } g += (to - g) * .0032; shut[i] = g }
    const dull = d.low(out.slice(), 520); for (let i = 0; i < out.length; i++) out[i] = out[i] * shut[i] + dull[i] * (1 - shut[i]) * .8
    const b = d.bubbles(v.sec, t => 50 + 110 * v.wet * (typeof v.loud === 'number' ? v.loud : v.loud(t)), 260, 1900, .16); d.peak(out); d.add(out, d.peak(b), .2 * v.wet)
  }
  d.gain(d.peak(out), v.loud); d.drive(out, v.push, .1)
  return d.high(out, 70)
}
/** The small sticky knock of a wet mouth or a joint. */
function click(d: Dsp, f: number): Wave { return d.mix([d.modes(.03, [[f, 1, .012], [f * 1.9, .5, .008], [f * 3.1, .3, .006]], .05), 1], [d.env(d.band(d.white(.02), f * 2, 1), .0005, .012), .5]) }

const SIZE = [.86, 1.02, .93, 1.12, .8, 1.06, .97, 1.18]
export function growl(d: Dsp, mood: Mood, i: number): Wave {
  const size = SIZE[i % SIZE.length] * d.about(1, .04), deep = 1 / Math.sqrt(size), up = (hz: number) => hz * size * d.about(1, .06)
  if (mood === 'idle') {
    // A long breath out over water, not aimed at anybody. Some draw it in first, some end in clicks.
    const sec = d.rand(1.5, 2.5) * deep, f = up(56), x = voice(d, { sec, size, rough: .75, breath: .72, wet: 1, push: 1.5, pitch: swell([0, f * 1.12], [sec * .4, f], [sec, f * .74]), loud: swell([0, 0], [sec * .18, .7], [sec * .55, 1], [sec * .8, .5], [sec, 0]), mouth: [[0, 380, 940, 2300], [.5, 520, 1080, 2450], [1, 340, 820, 2250]] })
    const out = d.buf(sec + 1); let at = 0
    if (i % 2) { const pull = d.band(d.white(.6), path([0, 900], [.5, 1700]), 2.2); d.gain(pull, swell([0, 0], [.38, 1], [.55, 0])); d.add(out, d.peak(pull), .34); at = .5 }
    d.add(out, x, .9, at); if (i % 3 === 0) for (let k = 0, t = at + sec * .75; k < 5; k++, t += d.rand(.06, .15)) d.add(out, click(d, d.hz(700, 1500)), .3, t)
    return d.seal(out, .01, .12)
  }
  if (mood === 'chase') {
    const sec = d.rand(.85, 1.45) * deep, f = up(82), bend = d.rand(1.25, 1.7), top = d.rand(.3, .6)
    return d.seal(voice(d, { sec, size, rough: .6, breath: .42, wet: .75, push: 2.6, pitch: swell([0, f * .85], [sec * top, f * bend], [sec, f * .8]), loud: swell([0, 0], [.07, .75], [sec * top, 1], [sec * .85, .6], [sec, 0]), mouth: [[0, 420, 900, 2350], [top, 700, 1240, 2600], [1, 450, 980, 2300]] }), .006, .1)
  }
  if (mood === 'attack') {
    const sec = d.rand(.5, .78) * deep, f = up(118)
    return d.seal(d.mix([voice(d, { sec, size, rough: .62, breath: .4, wet: .45, push: 4.2, pitch: swell([0, f], [sec * .3, f * 1.55], [sec, f * .72]), loud: swell([0, 0], [.03, 1], [sec * .5, .95], [sec, 0]), mouth: [[0, 560, 1050, 2500], [.3, 860, 1420, 2750], [1, 520, 1000, 2350]] }), 1], [d.env(d.bubbles(.4, 60, 240, 1700, .2), .01, .3), .2, sec * .5]), .003, .07)
  }
  if (mood === 'hurt') {
    // Struck in the middle of a breath: it catches, and spits.
    const sec = d.rand(.3, .55) * deep, f = up(135), spit = d.env(d.band(d.white(.12), d.hz(900, 1900), .9), .002, .09)
    return d.seal(d.mix([voice(d, { sec, size: size * 1.05, rough: .5, breath: .5, wet: .65, push: 3, pitch: swell([0, f * 1.35], [sec * .25, f * 1.1], [sec, f * .55]), loud: swell([0, .5], [.02, 1], [sec * .35, .6], [sec, 0]), mouth: [[0, 720, 1300, 2600], [.4, 520, 1150, 2450], [1, 340, 880, 2250]] }), 1], [spit, .4, sec * .3], [click(d, 900), .5, sec * .82]), .002, .06)
  }
  if (mood === 'scream') {
    // Breath in, then two pitches at once that pull apart, breaking into water at the end.
    const sec = d.rand(1.5, 2.2), f = up(300), rise = d.rand(1.45, 1.85), wob = d.rand(5, 8)
    const pull = d.band(d.white(.42), path([0, 700], [.4, 2300]), 1.6); d.gain(pull, swell([0, 0], [.34, 1], [.41, 0]))
    const line = swell([0, f * .7], [sec * .22, f * rise], [sec * .6, f * rise * .93], [sec, f * .6]), pitch = (t: number) => line(t) * (1 + .035 * Math.sin(t * wob * 6.283) + .02 * Math.sin(t * 41))
    const loud = swell([0, 0], [.1, .7], [sec * .3, 1], [sec * .7, .85], [sec, 0]), mouth: Throat['mouth'] = [[0, 620, 1300, 2700], [.3, 1050, 1780, 3050], [.7, 980, 1650, 2950], [1, 560, 1150, 2500]]
    const a = voice(d, { sec, size, rough: .3, breath: .35, wet: .2, push: 3.4, pitch, loud, mouth }), b = voice(d, { sec, size: size * 1.07, rough: .45, breath: .5, wet: .5, push: 3, pitch: t => pitch(t) * (1.31 + .09 * t), loud, mouth })
    return d.seal(d.mix([d.peak(pull), .3], [a, .8, .34], [b, .5, .36], [d.env(d.bubbles(.7, 90, 200, 1400, .2), .15, .7), .35, .34 + sec * .72]), .01, .14)
  }
  // The last breath: it runs out from under the voice and the water stays.
  const sec = d.rand(1, 1.5) * deep, f = up(88)
  return d.seal(d.mix([voice(d, { sec, size, rough: .8, breath: .6, wet: 1, push: 2.1, pitch: swell([0, f * 1.4], [sec * .3, f], [sec, f * .48]), loud: swell([0, .4], [.05, 1], [sec * .4, .6], [sec, 0]), mouth: [[0, 640, 1200, 2500], [.5, 430, 960, 2350], [1, 300, 760, 2200]] }), 1], [d.gain(d.bubbles(1.5, t => 75 - 45 * t, 150, 900, .18), t => Math.exp(-t * 1.5)), .5, sec * .35]), .004, .15)
}
/** Four seconds of breathing that can go round: in through a throat that whistles, out through water. */
export function breath(d: Dsp, i: number): Wave {
  const size = SIZE[(i * 3 + 1) % SIZE.length], len = d.rand(3.4, 4.4), out = d.buf(len + .3), a = d.rand(.8, 1.1), b = a + d.rand(.15, .3), c = b + d.rand(1.2, 1.6)
  const pull = d.mix([d.band(d.white(a), path([0, 700 * size], [a, 1500 * size]), 2.4), 1], [d.band(d.white(a), 2600 * size, 3), .4]); d.gain(pull, swell([0, 0], [a * .7, 1], [a, 0]))
  d.add(out, d.peak(pull), .42, .05)
  d.add(out, voice(d, { sec: c - b, size, rough: 1, breath: .85, wet: 1, push: 1.3, pitch: 48 * size, loud: swell([0, 0], [.2, 1], [(c - b) * .6, .55], [c - b, 0]), mouth: [[0, 430, 1000, 2350], [1, 330, 850, 2250]] }), .8, b)
  for (let k = 0; k < 4; k++) d.add(out, click(d, d.hz(500, 1300)), d.rand(.06, .2), c + d.rand(0, len - c))
  return d.loop(out, .3)
}

const palm = (d: Dsp): Wave => d.mix([d.env(d.low(d.white(.09), glide(2600, 420, .05)), .0008, .06), 1], [d.env(d.sine(.12, glide(115, 62, .06)), .002, .09), 1.1])
/** A foot that gives, and lets go of the floor again with a smack. */
const squelch = (d: Dsp, sec: number): Wave => { const x = d.band(d.white(sec), glide(d.hz(420, 700), d.hz(1300, 2300), sec), 2.6), much = d.rand(.4, 1); d.gain(x, t => Math.pow(t / sec, 1.6) * much); return d.mix([x, 1], [click(d, d.hz(800, 1700)), .5, sec * .94]) }
export function step(d: Dsp, gait: 'walk' | 'run' | 'sprint' | 'crawl', wet: boolean): Wave {
  const x = d.buf(.9), hard = gait === 'sprint' ? 1.25 : gait === 'run' ? 1.05 : .8
  if (gait === 'crawl') { d.add(x, palm(d), .8); drag(d, x, .1, .55, 1) }
  else { d.add(x, palm(d), hard); d.add(x, squelch(d, d.rand(.08, .14)), .4, d.rand(.05, .08)); if (gait === 'walk') drag(d, x, d.rand(.2, .3), d.rand(.25, .4), .55) }
  if (wet) d.add(x, splash(d, .35, .5), .75, .004)
  // What it carries drips off with every step.
  d.add(x, d.gain(d.bubbles(.5, 26, 700, 3400, .1), t => Math.exp(-t * 4)), .16, .06)
  return d.seal(x, .0008, .05)
}
function drag(d: Dsp, x: Wave, when: number, sec: number, level: number) { const s = d.band(d.pink(sec), d.hz(420, 900), .8); let g = 0, to = 0; d.gain(s, t => { if (d.r() < .004) to = d.r(); g += (to - g) * .004; return g * Math.sin(Math.PI * Math.min(1, t / sec)) }); d.add(x, s, level * 1.6, when) }
export function splash(d: Dsp, sec: number, size: number): Wave {
  const f = 1 / Math.sqrt(size), x = d.env(d.band(d.white(sec), glide(1500 * f, 3600 * f, sec), .5), .006, sec * .75)
  return d.mix([x, .7], [d.gain(d.bubbles(sec, t => 260 * Math.exp(-t * 5 / sec) + 18, 260 * f, 2600 * f, .14), t => Math.exp(-t * 2.4 / sec)), .5, .01], [d.env(d.sine(Math.min(sec, .3), glide(130 * f, 60 * f, .1)), .003, .14 * size + .05), .6])
}
/** It stands up out of the sea: water lifts, breaks and runs off. */
export function rise(d: Dsp): Wave {
  const x = d.buf(2.4), lift = d.band(d.pink(1), glide(260, 900, .7), .8); d.gain(lift, swell([0, 0], [.55, 1], [1, 0])); d.add(x, lift, 1.5)
  d.add(x, splash(d, 1, 1.6), .7, .45); d.add(x, d.gain(d.bubbles(1.8, t => 150 * Math.exp(-t * 1.6), 420, 3000, .1), t => Math.exp(-t * 1.5)), .3, .55); return d.seal(x, .01, .2)
}
/** An arm comes round. A miss is only air and sleeve. */
export function swing(d: Dsp): Wave { const s = d.rand(.24, .34), x = d.band(d.pink(s), path([0, 260], [s * .6, 1250], [s, 420]), 1.1); d.gain(x, swell([0, 0], [s * .58, 1], [s, 0])); return d.seal(d.mix([x, 1.5], [d.gain(d.bubbles(s, 50, 900, 3500), .7), .15]), .004, .03) }
/** The body goes down like a wet sack: knees, trunk, an arm after it. */
export function fall(d: Dsp): Wave {
  const x = d.buf(1.3), thud = (f: number, s: number) => d.mix([d.env(d.sine(s * 2, glide(f * 1.6, f, .05)), .003, s * 1.5), 1], [d.env(d.low(d.white(s), glide(1500, 260, s)), .001, s), .7])
  d.add(x, thud(82, .12), .6); d.add(x, thud(58, .2), 1, d.rand(.13, .2)); d.add(x, splash(d, .5, .9), .28, .2); d.add(x, palm(d), .4, d.rand(.38, .5)); d.add(x, d.gain(d.bubbles(.8, 20, 300, 1500), t => Math.exp(-t * 3)), .2, .4); return d.seal(x, .001, .1)
}
/** Nothing left to fall. */
export function burst(d: Dsp): Wave {
  const x = d.buf(1.3), wet = d.env(d.low(d.white(.5), glide(5200, 380, .3)), .001, .34); d.drive(wet, 2.4)
  d.add(x, wet, .8); d.add(x, d.env(d.sine(.5, glide(120, 38, .2)), .002, .4), 1); d.add(x, d.gain(d.bubbles(1, t => 190 * Math.exp(-t * 3) + 8, 180, 1400, .2), t => Math.exp(-t * 2)), .5, .03)
  for (let k = 0; k < 7; k++) d.add(x, palm(d), d.rand(.12, .4), .22 + d.r() * .8); return d.seal(x, .0004, .12)
}
export const BONE: Mode[] = [[780, .8, .03], [1340, 1, .022], [2210, .7, .016], [3300, .45, .012]]
