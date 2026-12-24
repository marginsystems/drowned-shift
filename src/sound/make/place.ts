// The cannery itself: sea, wind, rain on tin, drips, steel that complains, lamps, a boiler, and the tide with its horn.
import { Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { splash } from './dead.ts'

const pair = (f: (side: number) => Wave): [Wave, Wave] => [f(-1), f(1)]
/** Waves on a wall, some seconds apart, each its own size. */
export const sea = (d: Dsp): [Wave, Wave] => { const waves = Array.from({ length: 3 }, (_, i) => [i * 3.6 + d.rand(.2, .9), d.rand(.6, 1)]); return pair(side => { const s = 11.4, x = d.low(d.brown(s), 260); d.gain(x, 2.4); for (const [t, v] of waves) { const w = d.pink(4.4); d.low(w, path([0, 260], [1.3, 2300], [4.4, 420])); d.gain(w, swell([0, 0], [1.2, 1], [1.7, .7], [4.4, 0])); d.add(x, w, v * 1.5, t + side * .05) } return d.loop(x, 1) }) }
/** Only the air. What it does with the gaps in the wall is played live, so that it never repeats. */
export const wind = (d: Dsp): [Wave, Wave] => pair(() => d.loop(d.high(d.pink(9), 60), 1))
/** Thousands of drops on a tin roof: each one a tick with the sheet under it. */
export const rain = (d: Dsp): [Wave, Wave] => pair(() => {
  const s = 7, x = d.buf(s), drops = Array.from({ length: 24 }, () => d.modes(.05, [[d.hz(900, 1900), .7, d.rand(.012, .035)], [d.hz(2100, 5200), 1, d.rand(.006, .02)]]))
  for (let i = 0; i < 6200; i++) d.add(x, d.pick(drops), Math.pow(d.r(), 3) + .06, d.r() * (s - .06)); d.peak(x, .8); d.add(x, d.high(d.low(d.pink(s), 5200), 420), .42); return d.loop(x, .5)
})
/** Fifty times a second, and all that rattles with it. */
export const lamps = (d: Dsp): Wave => d.fill(2, t => { const p = t * 2 * Math.PI * 100; return (Math.sin(p) + .5 * Math.sin(p * 2 + .4) + .42 * Math.sin(p * 3 + 1) + .2 * Math.sin(p * 5) + .16 * Math.sin(p * 7 + 2) + .09 * Math.sin(p * 11)) * (.9 + .1 * Math.sin(t * Math.PI * 2 * 1.5)) * .4 })
/** The furnace breathes; behind it water knocks in a pipe. */
export const boiler = (d: Dsp): [Wave, Wave] => pair(side => { const s = 8.6, x = d.low(d.brown(s), 170); d.gain(x, t => 3 * (.8 + .2 * Math.sin(t * Math.PI * 2 / 4))); const roar = d.band(d.pink(s), 380, .6); d.gain(roar, t => .6 + .4 * Math.sin(t * Math.PI + side)); d.add(x, roar, .7); const steam = d.high(d.white(s), 4200); d.add(x, steam, .02); for (let t = .5; t < s - .8; t += d.rand(.35, 1.6)) d.add(x, d.modes(.3, [[d.about(418, .04), .5, .2], [d.about(1033, .04), .4, .14], [d.about(1870, .04), .2, .09]]), d.rand(.02, .11), t); return d.loop(x, .6) })
/** Cold pipes and a compressor two walls away. */
export const frost = (d: Dsp): Wave => { const s = 6.4, x = d.low(d.pulses(s, 24.5, .05, .5), 190); d.peak(x, .6); d.gain(x, t => .75 + .25 * Math.sin(t * Math.PI * 2 / 3)); d.add(x, d.band(d.pink(s), 5200, .8), .1); return d.loop(x, .4) }

export function drip(d: Dsp): Wave { const f = d.hz(620, 1900), x = d.buf(.6); d.add(x, d.env(d.sine(.12, glide(f, f * d.rand(1.25, 1.7), .05)), .0012, .07), 1); d.add(x, d.env(d.high(d.white(.02), 3000), .0002, .008), .25); if (d.r() < .5) d.add(x, d.env(d.sine(.07, glide(f * 1.5, f * 2.3, .03)), .001, .04), .4, d.rand(.05, .1)); return d.seal(x, .0004, .04) }
/** Steel that carries a building and feels the sea: slow slips through a long beam. */
export function groan(d: Dsp): Wave {
  const s = d.rand(2, 3.6), f = d.hz(31, 62), top = d.rand(1.15, 1.6), beam: Mode[] = [[96, 1, .5], [151, .9, .45], [243, .8, .4], [389, .5, .3], [622, .35, .22], [1170, .15, .14]].map(([a, g, t]) => [a * d.about(1, .1), g, t] as Mode)
  const x = d.ring(d.pulses(s, swell([0, f], [s * .45, f * top], [s, f * .8]), .28, .15), beam); d.gain(d.peak(x), swell([0, 0], [s * .3, .8], [s * .55, 1], [s, 0])); const y = d.buf(s + 1.6); d.add(y, x, 1); if (d.r() < .6) d.add(y, d.modes(1.4, beam.map(([a, g, t]) => [a * 1.5, g, t * 2.4] as Mode)), .5, s * d.rand(.5, .8)); return d.seal(y, .02, .4)
}
export function thunder(d: Dsp): Wave { const s = 6, x = d.buf(s); for (let i = 0; i < 9; i++) { const t = .1 + Math.pow(d.r(), 1.3) * 2.6, w = d.low(d.brown(3), glide(d.hz(240, 620), 60, 2)); d.env(w, d.rand(.05, .35), d.rand(1.4, 3)); d.add(x, w, d.rand(.5, 1.2), t) } return d.seal(x, .05, 1) }
/** The buoy out in the roads: four clappers, a cracked bronze, struck when the swell says so. */
export function buoy(d: Dsp): Wave { const x = d.buf(6.5), f = 392; let t = .1; for (let i = 0; i < 4 && t < 3.4; i++) { const v = d.rand(.45, 1); d.add(x, d.modes(3.4, [[f * .5, .5, 3.2], [f, .8, 2.6], [f * 1.189, .55, 2.1], [f * 1.502, .4, 1.7], [f * 2.01, .5, 1.4], [f * 2.74, .25, .9], [f * 3.76, .15, .6]], .003), v, t); d.add(x, d.env(d.band(d.white(.03), 1900, 1), .0005, .02), v * .35, t); t += d.rand(.55, 1.25) } d.low(x, 2600); return d.seal(x, .001, .8) }

/** The harbour horn. Compressed air through a slotted piston: it grunts, holds a rough low note, and falls off the end. */
export function horn(d: Dsp): Wave {
  const s = 5.4, f = 87.3, line = path([0, f * .62], [.16, f * .97], [.4, f], [4, f * .995], [4.35, f * .62], [5.4, f * .56]), loud = swell([0, 0], [.1, .8], [.5, 1], [3.9, .95], [4.15, .5], [4.35, .9], [5, .5], [5.4, 0])
  const reed = d.pulses(s, line, .05, .32), two = d.pulses(s, t => line(t) * 1.4983, .07, .36), air = d.band(d.white(s), 700, .5)
  const src = d.mix([reed, 1], [two, .55], [air, .22]), bell = d.mix([d.band(src.slice(), 175, 1.6), 1], [d.band(src.slice(), 349, 2.4), .9], [d.band(src.slice(), 610, 2.2), .55], [d.band(src.slice(), 1250, 1.5), .22]); d.gain(d.peak(bell), loud); d.drive(bell, 2.1)
  // Heard across water: the sea wall and the hill give it back.
  return d.seal(d.slap(bell, [.42, .55, .8], .4, 900, .1), .01, .6)
}
/** Slack water: the sea lets its breath go, the last of it runs out between stones, and it is quiet. */
export function release(d: Dsp): Wave { const s = 5.5, x = d.low(d.pink(s), path([0, 380], [.9, 2200], [2.6, 700], [s, 180])); d.gain(x, swell([0, 0], [.9, 1], [2.4, .4], [s, 0])); d.add(x, d.gain(d.bubbles(4.5, t => 120 * Math.exp(-t * .9), 380, 2600, .08), t => Math.min(1, t) * Math.exp(-t * .7)), .3, .8); for (const [f, v] of [[98, .5], [146.8, .4], [220, .28], [246.9, .16]]) d.add(x, d.gain(d.sine(s, f), swell([0, 0], [1.4, 1], [3, .6], [s, 0])), v * .5); return d.seal(x, .02, .6) }
/** Fog on the way, told in slack water: another ship, very far out, that calls twice and gets no answer. */
export function fogComes(d: Dsp): Wave { const s = 7, x = d.buf(s), call = (sec: number, f: number) => { const r = d.pulses(sec, path([0, f * .9], [.3, f], [sec - .4, f], [sec, f * .86]), .03, .4), y = d.mix([d.band(r.slice(), f * 2, 2), 1], [d.band(r, f * 4, 3), .4]); return d.gain(d.peak(y), swell([0, 0], [.35, 1], [sec - .5, .8], [sec, 0])) }; d.add(x, call(1.5, 65.4), 1); d.add(x, call(2.1, 58.3), .8, 2); d.low(x, 520); return d.seal(d.slap(x, [.7, .9], .45, 300, .2), .02, .8) }
/** A rush on the way: the sea is drawn out over stones, much too fast, and chains go slack all along the quay. */
export function rushComes(d: Dsp): Wave {
  const s = 3.6, x = d.band(d.white(s), path([0, 900], [.5, 2600], [2.6, 420], [s, 260]), .5); d.gain(x, swell([0, 0], [.5, 1], [2.2, .7], [3, 0])); let g = 0; const stones = d.high(d.white(s), 1500); d.gain(stones, t => { if (d.r() < .006) g = d.r(); g *= .985; return g * swell([0, 0], [.6, 1], [2.6, 0])(t) }); d.add(x, stones, 1.6)
  for (let k = 0; k < 26; k++) d.add(x, d.modes(.12, [[d.about(840, .2), .5, .09], [d.about(2100, .2), .4, .06]]), d.rand(.1, .4), .7 + d.r() * 1.9); d.add(x, d.gain(d.sine(s, path([0, 62], [2.6, 34])), swell([0, 0], [1.8, 1], [2.9, 0])), .8); return d.seal(x, .01, .3)
}
/** The water reaches the sill. */
export const swash = (d: Dsp): Wave => d.seal(d.mix([splash(d, 1.8, 2.4), .8], [d.gain(d.low(d.pink(2.4), path([0, 500], [.7, 2400], [2.4, 500])), swell([0, 0], [.6, 1], [2.4, 0])), 1.4]), .02, .3)
