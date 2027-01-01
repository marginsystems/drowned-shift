// What a bullet meets, and what it did. A miss is dry and has a material. Flesh is a wet slap in the middle, the head a
// bright bone crack over it, a kill drops the floor away underneath: three places on the scale, so eyes shut still works.
import type { Surface } from '../../contract.ts'
import { deal, type Dsp, glide, path, type Mode, type Wave } from '../dsp.ts'
import { clack } from './guns.ts'
import { BONE, splash } from './dead.ts'

const PIPE: Mode[] = [[640, .8, .3], [1410, 1, .24], [2380, .7, .2], [3720, .5, .14], [5230, .3, .09]]
const PLANK: Mode[] = [[210, 1, .06], [395, .8, .05], [730, .5, .035], [1240, .3, .02]]
const PANE: Mode[] = [[2350, .7, .16], [3480, 1, .13], [4870, .8, .1], [6700, .6, .08], [9100, .4, .05]]
const ICE: Mode[] = [[1250, .6, .05], [2140, 1, .06], [3890, .8, .05], [6120, .5, .03]]

function grit(d: Dsp, x: Wave, count: number, lo: number, hi: number, level: number, from: number, over: number) { for (let i = 0; i < count; i++) { const f = d.hz(lo, hi); d.add(x, d.env(d.band(d.white(.03), f, 2), .0006, d.rand(.008, .025)), level * d.rand(.2, 1), from + Math.pow(d.r(), 1.6) * over) } }

/** A shot that hits the building. */
export function impact(d: Dsp, surface: Surface): Wave {
  const x = d.buf(.8), tick = (f: number, fade: number) => d.env(d.high(d.white(fade * 1.5), f), .00015, fade), thud = (f: number, fade: number) => d.env(d.sine(fade * 1.5, glide(f * 1.7, f, fade * .3)), .0006, fade)
  if (surface === 'metal') { d.add(x, tick(2500, .018), .8); d.add(x, d.modes(.4, PIPE.map(([f, g, t]) => [f * d.about(1, .12), g, t] as Mode), .03), .75); if (d.r() < .45) { const s = d.rand(.18, .32); d.add(x, d.env(d.sine(s, glide(d.hz(3600, 5200), d.hz(1300, 2100), s)), .02, s * .9), .16, .015) } }
  else if (surface === 'wood') { d.add(x, tick(900, .02), .7); d.add(x, d.modes(.12, PLANK, .12), 1.1); d.add(x, thud(120, .06), .5); grit(d, x, 9, 900, 3200, .4, .02, .22) }
  else if (surface === 'water') { d.add(x, splash(d, .5, .6), 1); d.add(x, tick(1500, .02), .35) }
  else if (surface === 'ice') { d.add(x, tick(3000, .015), .7); d.add(x, d.modes(.1, ICE, .1), .9); grit(d, x, 22, 2200, 8000, .4, .015, .3) }
  else if (surface === 'glass') { d.add(x, tick(3500, .012), .6); d.add(x, d.modes(.22, PANE, .08), .9); for (let i = 0; i < 14; i++) d.add(x, d.modes(.08, [[d.hz(2600, 9000), .6, d.rand(.03, .08)]]), d.rand(.1, .5), .03 + Math.pow(d.r(), 1.4) * .5) }
  else if (surface === 'flesh') return flesh(d)
  else { const soft = surface === 'brick'; d.add(x, tick(soft ? 1100 : 1900, soft ? .03 : .02), 1); d.add(x, d.env(d.band(d.white(.09), soft ? 760 : 1250, 1), .0004, soft ? .055 : .04), 1); d.add(x, thud(soft ? 130 : 165, .05), .55); grit(d, x, soft ? 20 : 13, soft ? 500 : 1300, soft ? 2600 : 5200, .38, .025, .35) }
  return d.seal(x, .0001, .04)
}

/** A whole shell in a wall: one dull blow that shakes it, a crunch of what gives way, and no single crumb to be told from the next. */
export function slam(d: Dsp): Wave {
  const x = d.buf(.55), blow = d.env(d.sine(.4, glide(d.about(128, .22), d.about(54, .16), d.rand(.05, .09))), .0012, d.rand(.15, .22)); d.drive(blow, 2.4)
  d.add(x, blow, 1); d.add(x, d.env(d.low(d.white(.3), glide(d.about(2600, .25), 320, .12)), .0008, d.rand(.08, .12)), d.rand(.75, 1)); d.add(x, d.env(d.band(d.white(.2), d.about(620, .15), .8), .004, .1), .55, .008)
  d.drive(x, 1.5); return d.seal(x, .0004, .06)
}

/** Wet meat: a slap around 300 to 900 Hz, hardly anything high in it. */
export function flesh(d: Dsp): Wave {
  const x = d.buf(.3), slap = d.env(d.low(d.high(d.white(.12), 240), glide(1500, 420, .06), 1.1), .0006, .085); d.drive(d.peak(slap), 2.2)
  d.add(x, slap, .8); d.add(x, d.env(d.sine(.12, glide(d.hz(210, 260), 105, .05)), .0012, .09), .8)
  d.add(x, d.env(d.band(d.white(.12), glide(d.hz(420, 650), d.hz(900, 1250), .1), 2.8), .02, .1), .7, .025); d.add(x, d.gain(d.bubbles(.2, 90, 300, 1100, .25), t => Math.exp(-t * 14)), .35, .02)
  return d.seal(x, .0002, .03)
}
/** Bone: two cracks a hair apart, bright, with the shell ringing for a moment. */
export function head(d: Dsp): Wave {
  const x = d.buf(.34), crack = (f: number) => d.mix([d.modes(.05, BONE.map(([a, g, t]) => [a * f, g, t] as Mode), .06), 1], [d.env(d.band(d.white(.04), 3900 * f, .9), .0002, .03), 2.4])
  d.add(x, crack(d.rand(1.15, 1.35)), 1); d.add(x, crack(d.rand(.85, 1)), .8, d.rand(.009, .016)); d.add(x, d.modes(.16, [[2680, .6, .13], [4020, .5, .1]], .03), .7, .002); d.high(x, 700); d.add(x, flesh(d), .3, .012)
  d.drive(x, 1.6); return d.seal(x, .0001, .04)
}
/** It stops. A drop you feel, a gulp of water let go, and no more. */
export function kill(d: Dsp, i: number): Wave {
  const x = d.buf(.7), k = 1 + deal(i, 4) * .12, drop = d.env(d.sine(.55, glide(d.about(104, .03) * k, 40 * k, d.rand(.12, .19))), .003, .42); d.drive(drop, 1.9)
  d.add(x, drop, 1); d.add(x, d.env(d.low(d.white(.2), glide(1300, 240, .12)), .001, .14), .55); d.add(x, d.gain(d.bubbles(.45, t => 90 * Math.exp(-t * 5) + 6, 240, 900, .3), t => Math.exp(-t * 5)), .4, .05)
  // A short, pitched-down reply to the initial hit. The falling bass alone disappears on a phone.
  const knock = d.env(d.sine(.15, glide(425 * k, 161 * k, .042)), .001, .125)
  d.add(x, d.drive(knock, 1.8, .15), .63, .012)
  d.add(x, d.peak(d.env(d.band(d.pink(.1), glide(1350, 330, .038), 1.3), .001, .09)), .75, .022)
  return d.seal(x, .0006, .06)
}
/** The mark on top for the head: a cracked bell under the bone, falling a little. */
export function headKill(d: Dsp): Wave { const f = d.about(1175, .02); return d.seal(d.mix([d.modes(.55, [[f, .7, .45], [f * 1.506, .5, .34], [f * 2.74, .35, .2], [f * 4.1, .2, .1]]), .6], [d.env(d.high(d.white(.05), 3000), .0002, .03), .5], [d.env(d.sine(.3, glide(180, 60, .1)), .001, .2), .6]), .0002, .08) }
/** The pipe wrench: air, or a blunt end in something soft. */
export function melee(d: Dsp, hit: boolean): Wave {
  if (!hit) { const s = .26, x = d.band(d.pink(s), path([0, 380], [s * .55, 2100], [s, 600]), 1.3); d.gain(x, t => Math.sin(Math.PI * Math.min(1, t / s)) ** 2); return d.seal(x, .004, .03) }
  const x = d.buf(.45), thud = d.env(d.sine(.3, glide(165, 58, .07)), .001, .2); d.drive(thud, 2); d.add(x, thud, 1); d.add(x, d.modes(.05, BONE.map(([a, g, t]) => [a * .7, g, t * 1.2] as Mode), .08), .5, .002); d.add(x, flesh(d), .7, .004); d.add(x, d.modes(.35, [[530, .4, .3], [1460, .3, .22], [2790, .2, .14]], .02), .22)
  return d.seal(x, .0004, .05)
}
export { clack }
