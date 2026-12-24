// Eight guns, each in layers that are drawn again for every shot: the crack at the muzzle, the body, the
// thump you feel in the chest, and the action working. The room adds its own tail (see rooms.ts). No two shots are alike,
// because the layers are picked, pitched and levelled one by one.
import { deal, Dsp, glide, type Mode, type Wave } from '../dsp.ts'

interface Gun {
  /** Muzzle blast: ms to zero pressure, bite of the hiss in Hz, its fade in s, how hard it is pushed. */
  crack: { ms: number; bite: number; fade: number; push: number }
  /** What rings in barrel and room air: bands [Hz, level], fade in s. */
  body: { bands: [number, number][]; fade: number; push: number; close: [number, number] }
  /** One low note that falls: Hz from and to, fade in s, how hard. */
  thump: { from: number; to: number; fade: number; level: number }
  /** The action, in seconds after the shot. */
  action: [when: number, kind: 'bolt' | 'slide' | 'pump' | 'lever' | 'belt' | 'case', level: number][]
}
export const GUNS: Record<string, Gun> = {
  // A small, quick, dry snap with a slide.
  sidearm: { crack: { ms: .55, bite: 2300, fade: .05, push: 3.2 }, body: { bands: [[430, 1], [820, .7], [1700, .4]], fade: .13, push: 2.4, close: [5200, 700] }, thump: { from: 175, to: 68, fade: .12, level: .75 }, action: [[.018, 'slide', .8], [.062, 'slide', 1]] },
  // A wide, slow roar. The pump is part of it.
  pump: { crack: { ms: 2.6, bite: 1100, fade: .12, push: 4.5 }, body: { bands: [[135, 1.2], [290, 1], [640, .6]], fade: .34, push: 3.6, close: [3600, 260] }, thump: { from: 118, to: 34, fade: .34, level: 1.25 }, action: [] },
  // A hard, high whip crack over a tight body.
  carbine: { crack: { ms: .38, bite: 4300, fade: .055, push: 5 }, body: { bands: [[255, 1], [560, .8], [2400, .5]], fade: .16, push: 3.2, close: [7800, 600] }, thump: { from: 150, to: 50, fade: .17, level: .95 }, action: [[.022, 'bolt', .9], [.071, 'bolt', .75]] },
  // Light, papery and dry: mostly tat, hardly any chest.
  smg: { crack: { ms: .42, bite: 1500, fade: .03, push: 2.6 }, body: { bands: [[980, 1], [1450, .7], [520, .5]], fade: .062, push: 2, close: [4400, 1100] }, thump: { from: 215, to: 105, fade: .06, level: .5 }, action: [[.012, 'bolt', .75], [.04, 'bolt', .6]] },
  // A long hunting rifle: a clang in the crack, a slow bloom under it, brass and steel by hand after.
  lever: { crack: { ms: .8, bite: 3000, fade: .1, push: 5 }, body: { bands: [[178, 1.1], [390, .7], [1180, .8]], fade: .3, push: 3.4, close: [6000, 320] }, thump: { from: 135, to: 42, fade: .27, level: 1.1 }, action: [] },
  // Heavy and square, with a belt that rattles through it.
  lmg: { crack: { ms: 1.1, bite: 2700, fade: .06, push: 4.4 }, body: { bands: [[122, 1.2], [330, 1], [760, .55]], fade: .17, push: 4, close: [5000, 380] }, thump: { from: 128, to: 47, fade: .19, level: 1.15 }, action: [[.016, 'bolt', 1], [.035, 'belt', .8], [.07, 'belt', .55]] },
  // No powder at all: a valve, a steel tube and a line that runs out.
  harpoon: { crack: { ms: 3.5, bite: 3400, fade: .2, push: 1.4 }, body: { bands: [[208, 1], [415, .7], [930, .35]], fade: .2, push: 1.5, close: [2600, 900] }, thump: { from: 98, to: 58, fade: .16, level: .9 }, action: [] },
  // A hollow tube that coughs, then something that burns.
  flare: { crack: { ms: 4.2, bite: 900, fade: .09, push: 1.8 }, body: { bands: [[232, 1.2], [478, .8], [715, .3]], fade: .2, push: 1.7, close: [1700, 420] }, thump: { from: 142, to: 60, fade: .2, level: 1 }, action: [] },
}
export const GUN_IDS = Object.keys(GUNS)

export function crack(d: Dsp, id: string): Wave {
  const g = GUNS[id].crack, ms = d.about(g.ms, .14)
  const x = d.blast(.012 + g.fade * 1.6, ms), hiss = d.env(d.high(d.white(.01 + g.fade * 1.6), d.about(g.bite * .55, .1)), .00025, g.fade)
  // The gas is torn, not smooth: it comes in two or three breaths.
  const tear = d.env(d.band(d.white(g.fade * 1.4), d.about(g.bite, .12), .8), .0008, g.fade * .7)
  let out = d.drive(d.mix([x, 1.5], [hiss, .75], [tear, .8, d.rand(.002, .005)]), g.push, .12)
  if (id === 'lever') out = d.mix([out, 1], [d.modes(.16, [[2140, .3, .14], [3275, .2, .1], [4610, .1, .07]], .015), .8, .001])
  if (id === 'harpoon') out = d.mix([d.env(d.band(d.white(.3), glide(5200, 2100, .2), .7), .004, .22), 1], [d.high(out, 700), .25])
  return d.seal(d.high(out, id === 'pump' || id === 'flare' || id === 'harpoon' ? 120 : 260), .0001, .01)
}

export function body(d: Dsp, id: string): Wave {
  const g = GUNS[id].body, sec = g.fade * 1.7, src = d.white(sec), out = d.buf(sec)
  for (const [f, level] of g.bands) d.add(out, d.env(d.band(src.slice(), d.about(f, .08), 1.5), .0009, d.about(g.fade * Math.pow(400 / f, .16), .12)), level * d.about(1, .15))
  d.drive(d.peak(out, 1), g.push, .08); d.low(out, glide(g.close[0], g.close[1], g.fade), .8)
  const all = d.mix([d.peak(out), .8], [d.env(d.low(d.white(sec), 420), .002, g.fade * .8), .35])
  if (id === 'harpoon') {
    // The tube rings, the spring settles, the line runs out behind it and slows down.
    d.add(all, d.modes(.4, [[208, .5, .3], [521, .35, .22], [1127, .22, .16], [1893, .14, .1]], .02), .7)
    const run = d.band(d.pulses(.55, glide(310, 74, .5), .35, .3), glide(3600, 1500, .5), 1.4); d.env(run, .03, .62)
    const long = d.buf(.7); d.add(long, all); d.add(long, d.peak(run), .3, .02); return d.seal(long, .0002, .05)
  }
  if (id === 'flare') {
    const burn = d.high(d.white(1.5), 1500); let spit = 0
    d.gain(burn, () => { if (d.r() < .0012) spit = 1; spit *= .9965; return .22 + spit * .9 }); d.gain(burn, t => Math.min(1, t / .12) * Math.exp(-t * 2.6)); d.low(burn, glide(9000, 2600, 1.4))
    const long = d.buf(1.55); d.add(long, all); d.add(long, burn, .34, .05); return d.seal(long, .0002, .12)
  }
  return d.seal(all, .0002, .03)
}

/** What you feel rather than hear: the gun pushing you, one note that falls. It is its own layer, so that it can vary by itself. */
export function thump(d: Dsp, id: string, i: number): Wave {
  const t = GUNS[id].thump, up = 1 + deal(i, 3) * .13, x = d.env(d.sine(t.fade * 2, glide(d.about(t.from * up, .04), d.about(t.to * up, .04), t.fade * d.rand(.4, .7)), .6), .0014, t.fade * 1.5); d.drive(x, 1.6 + t.level * .5)
  return d.seal(d.mix([x, 1], [d.env(d.low(d.white(.05), 700), .0005, .03), .35]), .0004, .05)
}

const STEEL: Mode[] = [[1870, .7, .05], [2960, .9, .06], [4130, .6, .045], [5720, .45, .035], [7480, .25, .02]]
/** Steel on steel, small: a short knock with a ring, over a scrape of oil and grit. */
export function clack(d: Dsp, size: number, ring: number, bright = 1): Wave {
  const hit = d.env(d.band(d.white(.03), 2600 * bright / size, .7), .0003, .014 * size)
  return d.mix([d.modes(.02 + .16 * ring, STEEL.map(([f, g, t]) => [f * bright / size * d.about(1, .05), g, t * ring] as Mode)), .55], [hit, .9], [d.env(d.sine(.05, 260 / size), .0006, .03), .5])
}
/** Something sliding in a steel track. */
export function slide(d: Dsp, sec: number, from: number, to: number): Wave { const x = d.band(d.white(sec), glide(from, to, sec), 1.1); d.gain(x, t => { const u = t / sec; return (.35 + .65 * Math.sin(Math.PI * u)) * (.7 + .3 * d.r()) }); return d.env(x, sec * .2, sec * 3) }

export function action(d: Dsp, id: string): Wave {
  const x = d.buf(id === 'pump' ? .9 : id === 'lever' ? .5 : .2), put = (w: Wave, level: number, when: number) => d.add(x, w, level, when)
  if (id === 'pump') { put(slide(d, .07, 900, 2300), .5, 0); put(clack(d, 1.5, .9), 1, .06); put(slide(d, .06, 2100, 1000), .5, d.about(.17, .06)); put(clack(d, 1.35, .7, .9), 1.15, d.about(.235, .04)); put(casing(d, 1.6, .55), .18, .3) }
  else if (id === 'lever') { put(clack(d, 1.05, 1.1, 1.1), .8, 0); put(slide(d, .06, 1700, 3400), .35, .02); put(d.modes(.12, [[1510, .5, .1], [2660, .4, .08], [3890, .3, .06]], .03), .5, .085); put(clack(d, 1.2, 1.2), 1.05, d.about(.2, .05)) }
  else for (const [when, kind, level] of GUNS[id].action) put(kind === 'belt' ? rattle(d, .07, 6, 1.1) : clack(d, kind === 'slide' ? .85 : id === 'lmg' ? 1.3 : 1, kind === 'slide' ? .8 : .65), level, d.about(when, .12))
  if (id === 'flare') put(clack(d, 1.2, .6), .5, .03); if (id === 'harpoon') { put(clack(d, 1.6, 1.4, .8), .9, .012); put(d.modes(.18, [[612, .6, .14], [1231, .4, .1]], .02), .5, .05) }
  return d.seal(x, .0004, .02)
}
/** Loose metal shaken: many little knocks. */
export function rattle(d: Dsp, sec: number, count: number, size: number): Wave { const x = d.buf(sec + .08); for (let i = 0; i < count; i++) d.add(x, clack(d, size * d.rand(.6, 1.1), .5, d.rand(.8, 1.3)), d.rand(.25, .8), sec * (i + d.r()) / count); return x }
/** A spent case, dropped: it rings, bounces quicker and quicker, and rolls. */
export function casing(d: Dsp, size: number, sec = .7): Wave {
  const x = d.buf(sec), f = 3900 / size; let t = 0, gap = d.rand(.1, .15), v = 1
  while (t < sec - .05 && gap > .012) { d.add(x, d.modes(.09, [[f, .7, .06], [f * 1.73, .5, .045], [f * 2.41, .3, .03]], .05), v, t); t += gap; gap *= .68; v *= .62 }
  return d.seal(x, .0004, .04)
}

/** Dry: the hammer falls on nothing. */
export function dry(d: Dsp, special: boolean): Wave {
  if (special) return d.seal(d.mix([clack(d, 1.5, .6, .9), .8], [d.env(d.band(d.white(.16), glide(3800, 1600, .12), 1), .004, .1), .35, .015]))
  return d.seal(d.mix([clack(d, .8, .35, 1.15), 1], [d.env(d.sine(.04, 410), .0005, .02), .5], [clack(d, .6, .2, 1.3), .25, .034]))
}

const heavy = (id: string) => id === 'lmg' ? 1.55 : id === 'harpoon' || id === 'pump' ? 1.35 : id === 'sidearm' ? .85 : id === 'smg' ? .95 : 1.1
/** One sound for each thing the hands do. Guns that are fed shell by shell have their own. */
export function reload(d: Dsp, id: string, stage: 'start' | 'out' | 'in' | 'rack' | 'done'): Wave {
  const s = heavy(id), x = d.buf(id === 'pump' && stage === 'rack' ? .9 : .7), put = (w: Wave, level: number, when = 0) => d.add(x, w, level, when)
  const cloth = () => { const c = d.band(d.pink(.2), glide(700, 1500, .18), .6); return d.env(c, .05, .16) }
  if (stage === 'start') { put(cloth(), .8); put(rattle(d, .06, 3, s), .22, .04); if (id === 'lmg') put(d.modes(.3, [[340, .5, .2], [905, .5, .18], [1710, .35, .14]], .04), .6, .09) }
  else if (stage === 'done') {
    // Both hands close on it: how low that sounds is how heavy it is, and what rings along is its own steel.
    const hz = GUNS[id].thump.from * 1.5; put(cloth(), .6); put(d.env(d.sine(.1, glide(hz, hz * .6, .05)), .002, .075), .5, d.rand(.02, .045)); put(clack(d, s, .3, GUNS[id].crack.bite / 1700), .32, d.rand(.045, .07)) }
  else if (id === 'pump' || id === 'lever') {
    if (stage === 'out') { put(slide(d, .06, 900, 2100), .6); put(clack(d, s, .6), .8, .05); put(casing(d, id === 'pump' ? 1.7 : 1.1, .5), .25, .13) }
    if (stage === 'in') { put(slide(d, .05, 1200, 2600), .55); put(clack(d, s * .9, .35, .9), .8, .045); put(d.env(d.sine(.07, 300), .001, .045), .5, .045); put(clack(d, s * .6, .25, 1.2), .35, .085) }
    if (stage === 'rack') put(action(d, id), 1)
  } else if (id === 'harpoon') {
    if (stage === 'out') { const air = d.env(d.high(d.white(.45), 1800), .006, .42); put(clack(d, 1.5, .8), .8); put(air, .45, .02) }
    if (stage === 'in') { put(slide(d, .2, 700, 1900), .7); put(d.modes(.4, [[412, .6, .3], [1003, .5, .25], [2210, .3, .16]], .02), .6, .19); put(clack(d, 1.7, .9), 1, .2) }
    if (stage === 'rack') for (let i = 0; i < 5; i++) { put(clack(d, 1.1, .3, 1 + i * .05), .6, i * .075); put(slide(d, .05, 800 + i * 160, 1300 + i * 200), .3, i * .075 + .015) }
  } else if (id === 'flare') {
    if (stage === 'out') { put(clack(d, 1.35, .9), .9); put(d.modes(.18, [[640, .6, .12], [1320, .4, .1]], .03), .5, .06); put(casing(d, 1.9, .5), .22, .14) }
    if (stage === 'in') { put(slide(d, .09, 500, 1300), .6); const f = d.rand(215, 300); put(d.env(d.sine(.09, glide(f, f * .73, .05)), .001, .07), .9, d.rand(.07, .095)); put(clack(d, 1.2, .2, .7), .4, .08) }
    if (stage === 'rack') { put(clack(d, 1.45, .8), 1); put(d.env(d.sine(.1, 175), .001, .06), .7) }
  } else {
    if (stage === 'out') { put(clack(d, s * .75, .3, 1.2), .6); put(slide(d, .11, 2300 / s, 1100 / s), .75, .02); put(d.env(d.sine(.06, 210 / s), .001, .04), .35, .11) }
    if (stage === 'in') { put(slide(d, .07, 1000 / s, 1900 / s), .6); const f = d.rand(215, 300) / s, at = d.rand(.055, .08); put(clack(d, s * 1.15, .45, .9), 1, at); put(d.env(d.sine(.1, glide(f, f * .58, .05)), .0008, .06), .9, at); put(rattle(d, .04, 3, s), .2, .1) }
    if (stage === 'rack') { put(slide(d, .06, 1500 / s, 2900 / s), .5); put(clack(d, s, .7), .85, .05); put(slide(d, .035, 2900 / s, 1500 / s), .4, d.about(.125, .05)); put(clack(d, s * 1.1, .8, .95), 1.1, d.about(.155, .04)) }
    if (id === 'lmg' && stage !== 'rack') put(rattle(d, .22, 11, 1.1), .45, .08)
  }
  return d.seal(x, .0006, .03)
}
/** The gun in hand changes: canvas, a strap, the weight arriving. */
export function swap(d: Dsp): Wave {
  const x = d.env(d.band(d.pink(.34), glide(420, 1700, .2), .6), .06, .26)
  return d.seal(d.mix([x, 1.4], [clack(d, d.rand(.9, 1.3), .35), .5, .13], [d.env(d.sine(.1, 150), .003, .07), .5, .14], [rattle(d, .05, 3, 1), .16, .17]), .002, .04)
}
/** A blast close by: a wall of air, earth, and what it threw up coming down again. */
export function blast(d: Dsp): Wave {
  const x = d.buf(2.4), air = d.drive(d.mix([d.blast(.06, 7), 2], [d.env(d.white(.5), .0006, .3), .9]), 3.4)
  d.add(x, d.low(air, glide(7000, 500, .4)), .9); d.add(x, d.drive(d.env(d.sine(1, glide(92, 24, .5), .5), .002, .95), 2.4), 1.1)
  d.add(x, d.env(d.low(d.brown(2), glide(900, 90, 1.4)), .02, 1.9), 1.6)
  for (let i = 0; i < 46; i++) d.add(x, d.env(d.band(d.white(.05), d.hz(500, 4200), 1.6), .001, d.rand(.02, .05)), d.rand(.03, .14), .25 + Math.pow(d.r(), 1.4) * 1.7)
  return d.seal(x, .0002, .3)
}
