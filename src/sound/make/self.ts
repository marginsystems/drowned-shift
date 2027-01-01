// You: boots, breath, heart, and what a blow does to them.
import type { Surface } from '../../contract.ts'
import { deal, type Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { splash } from './dead.ts'

const GRATE: Mode[] = [[312, .7, .12], [688, .8, .1], [1290, .5, .08], [2460, .3, .05]]
/** i is the foot: no two of the same five come down alike. */
export function boot(d: Dsp, surface: Surface, i: number): Wave {
  const x = d.buf(.4), k = 1 + deal(i * 2, 5) * .17, much = d.rand(.65, 1), heel = (f: number, v: number) => d.add(x, d.env(d.sine(.09, glide(f * k * 1.6, f * k, d.rand(.018, .034))), .0015, .06), v * much), sole = (f: number, q: number, fade: number, v: number, when = 0) => d.add(x, d.env(d.band(d.white(fade * 1.6), f, q), .002, fade), v, when), roll = d.rand(.055, .08)
  if (surface === 'metal') { heel(105, .7); d.add(x, d.modes(.16, GRATE, .06), .5); sole(1900, .7, .04, .35); d.add(x, d.modes(.1, GRATE, .1), .2, roll) }
  else if (surface === 'wood') { heel(92, .8); d.add(x, d.modes(.1, [[186, 1, .07], [342, .7, .05], [655, .3, .03]], .08), .9); sole(900, .8, .04, .4); sole(1300, .8, .04, .22, roll) }
  else if (surface === 'water') { heel(78, .5); d.add(x, splash(d, .34, .45), 1) }
  else if (surface === 'ice') { heel(98, .6); for (let i = 0; i < 9; i++) sole(d.hz(1700, 6200), 1.6, d.rand(.008, .02), d.rand(.15, .6), i * .011); sole(3100, .8, .05, .25, roll) }
  else if (surface === 'flesh') { heel(74, .8); sole(520, 1.4, .08, .9); sole(1100, 2.4, .05, .5, .05) }
  else if (surface === 'glass') { heel(100, .5); for (let i = 0; i < 8; i++) d.add(x, d.modes(.05, [[d.hz(2600, 8200), .5, .035]]), d.rand(.2, .6), d.r() * .09) }
  else { const b = surface === 'brick'; heel(b ? 88 : 96, .9); sole(b ? 850 : 1250, .7, .05, .65); sole(b ? 1500 : 2300, .9, .055, .32, roll); for (let i = 0; i < 4; i++) sole(d.hz(1800, 4800), 2, .012, d.rand(.05, .2), d.rand(.01, .12)) }
  return d.seal(x, .0006, .04)
}
/** Both feet, and the knees. */
export function land(d: Dsp, i: number): Wave { const x = d.buf(.5), k = 1 + deal(i, 3) * .14, t = d.env(d.sine(.3, glide(120 * k, 46 * k, .07)), .002, .2); d.drive(t, 1.6); d.add(x, t, 1); d.add(x, d.env(d.low(d.white(.15), glide(2400, 320, .08)), .001, .11), .6); d.add(x, d.env(d.band(d.pink(.3), 800, .7), .03, .24), .6, .03); return d.seal(x, .0006, .05) }
/** Nails through a coat, and the air knocked out. No voice of anyone in particular. */
export function hurt(d: Dsp): Wave {
  const x = d.buf(.75), hit = d.env(d.sine(.24, glide(150, 52, .06)), .0008, .17); d.drive(hit, 2.4); d.add(x, hit, 1); d.add(x, d.env(d.low(d.white(.12), glide(3800, 420, .06)), .0006, .08), .8)
  const rip = d.band(d.white(.15), path([0, 1700], [.15, 3300]), 1.2); d.gain(rip, t => (d.r() < .5 ? 1 : .35) * Math.sin(Math.PI * t / .15)); d.add(x, rip, .4, .015)
  const air = d.mix([d.band(d.white(.34), path([0, 620], [.34, 420]), 3), 1], [d.band(d.white(.34), path([0, 1380], [.34, 1050]), 4), .6], [d.band(d.pulses(.34, glide(148, 96, .3), .25), 560, 2), .3]); d.gain(air, swell([0, 0], [.05, 1], [.15, .6], [.34, 0])); d.add(x, d.peak(air), .5, .07); return d.seal(x, .0004, .06)
}
/** Down: knees, the lamp swings away, water in the ears. */
export function down(d: Dsp): Wave { const x = d.buf(2.4); d.add(x, land(d, 0), 1); d.add(x, land(d, 2), .8, .32); const low = d.env(d.sine(2, glide(96, 31, 1.4)), .05, 2.2); d.add(x, low, .8, .3); const w = d.low(d.pink(2), path([0, 2600], [.8, 420], [2, 160])); d.gain(w, swell([0, 0], [.35, 1], [2, 0])); d.add(x, w, 1, .35); d.add(x, d.gain(d.bubbles(1.8, 26, 120, 600, .2), t => Math.exp(-t)), .5, .5); return d.seal(x, .0006, .3) }
/** Up again, once: the breath a drowning man gets. */
export function gasp(d: Dsp): Wave { const s = .8, x = d.mix([d.band(d.white(s), path([0, 500], [.6, 1500]), 2), 1], [d.band(d.white(s), path([0, 1500], [.6, 2900]), 3), .6]); d.gain(x, swell([0, 0], [.55, 1], [.68, .2], [s, 0])); const y = d.buf(2); d.add(y, d.peak(x), .8); d.add(y, d.env(d.sine(1.1, glide(55, 165, .8)), .2, 1.2), .6, .1); d.add(y, d.modes(1.1, [[220, .5, 1], [330, .4, .9], [495, .25, .7]], .003), .4, .62); return d.seal(y, .01, .2) }
/** One beat: two valves. The second is the smaller. */
export function heart(d: Dsp): Wave { const x = d.buf(.5), b = (f: number) => d.env(d.sine(.16, glide(f * 1.5, f, .04)), .006, .12); d.add(x, b(50), 1); d.add(x, b(62), .68, .2); d.add(x, d.env(d.band(d.white(.06), 210, 1), .004, .04), .35); d.add(x, d.env(d.band(d.white(.06), 260, 1), .004, .035), .25, .2); return d.seal(d.drive(x, 1.5), .003, .06) }
/** What stays in the ear after a blast. */
export function whine(d: Dsp): Wave { const s = 4.5, x = d.buf(s); for (const [f, v] of [[3310, 1], [3311.3, .7], [4730, .4], [6120, .2]]) d.add(x, d.sine(s, f), v); d.gain(x, t => Math.min(1, t / .06) * Math.exp(-t * 1.05)); return d.seal(x, .02, .5) }
