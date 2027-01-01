// Eight guns, each in layers that are drawn again for every shot: the crack at the muzzle, the body, the
// thump you feel in the chest, and the action working, each of its own steel. The room adds its own tail (see rooms.ts). No two shots are alike,
// because the layers are picked, pitched and levelled one by one.
import { deal, type Dsp, glide, swell, type Mode, type Wave } from '../dsp.ts'
import { cut, TAPE_RATE } from '../tape.ts'
import { under, type Floor } from './dead.ts'

interface Gun {
  /** Muzzle blast: ms to zero pressure, bite of the hiss in Hz, its fade in s, how hard it is pushed. */
  crack: { ms: number; bite: number; fade: number; push: number }
  /** What rings in barrel and room air: bands [Hz, level], fade in s. */
  body: { bands: [number, number][]; fade: number; push: number; close: [number, number] }
  /**
   * What pushes you: a low note that falls from one pitch to another, holds, and fades (s). grit bends it, which gives it the
   * overtones that carry it on speakers too small for the note itself. drop: seconds of the fall, if it is to be over quickly: a fall that is over
   * while the crack still rings is a punch, a long one is a rumble that comes after it.
   */
  thump: { from: number; to: number; fade: number; grit: number; drop?: number }
  /** What the working parts are made of: Hz, level, seconds. No two guns share it. */
  steel: Mode[]
  /** The action, in seconds after the shot: late enough that the shot no longer covers it. */
  action: [when: number, kind: 'knock' | 'spring' | 'belt' | 'air', level: number][]
}
export const GUNS: Record<string, Gun> = {
  // A heavy slide with a sharp attack and a short, low report. Leave space for the slide to close before the next shot.
  sidearm: {
    crack: { ms: 1.4, bite: 2340, fade: .046, push: 3.6 },
    body: { bands: [[232, 1.5], [370, 1.25], [740, .6], [1420, .3]], fade: .195, push: 3.5, close: [3400, 310] },
    thump: { from: 185, to: 76, fade: .135, grit: 2.7, drop: .022 },
    steel: [[1420, 1, .042], [2930, .75, .031], [4960, .4, .021]], action: [[.025, 'knock', .84], [.075, 'knock', 1]],
  },
  // A long blast with a bright leading edge. Both barrels stay locked until the reload.
  pump: {
    crack: { ms: 2.45, bite: 2900, fade: .11, push: 4.8 },
    body: { bands: [[105, 1.25], [225, 1.3], [385, .95], [850, .5]], fade: .52, push: 4.2, close: [4800, 185] },
    thump: { from: 155, to: 54, fade: .43, grit: 3.6, drop: .045 },
    steel: [], action: [],
  },
  // A hard, high whip crack over a tight body, and the spring in the stock that sings after it.
  carbine: { crack: { ms: .38, bite: 4600, fade: .06, push: 5 }, body: { bands: [[230, 1], [520, .7], [2700, .5]], fade: .15, push: 3.2, close: [8200, 480] }, thump: { from: 150, to: 62, fade: .17, grit: 2 }, steel: [[1640, .8, .05], [2870, 1, .045], [4720, .5, .03]], action: [[.04, 'knock', .8], [.05, 'spring', .75], [.1, 'knock', .9]] },
  // Light and papery: a tin box that chatters. What chest it has lies above 150 Hz, because running feet are heard under it, at 60 to 130 Hz.
  smg: { crack: { ms: .5, bite: 1500, fade: .028, push: 2.6 }, body: { bands: [[290, 1], [610, .75], [1250, .7]], fade: .055, push: 2.2, close: [3800, 700] }, thump: { from: 240, to: 178, fade: .05, grit: 1.2 }, steel: [[690, .9, .03], [1180, 1, .028], [1930, .8, .025], [3140, .5, .018]], action: [[.03, 'knock', 1], [.052, 'knock', .7]] },
  // A long hunting rifle: a clang in the crack, a slow bloom under it, brass and steel by hand after.
  lever: { crack: { ms: .8, bite: 3200, fade: .1, push: 5 }, body: { bands: [[165, 1.2], [350, .7], [1180, .8]], fade: .32, push: 3.4, close: [6400, 260] }, thump: { from: 138, to: 55, fade: .31, grit: 1.5 }, steel: [], action: [] },
  // Heavy and square, with a belt that rattles through it.
  lmg: { crack: { ms: 1.2, bite: 2100, fade: .045, push: 4.4 }, body: { bands: [[118, 1.4], [255, 1], [540, .55]], fade: .13, push: 4, close: [3600, 300] }, thump: { from: 116, to: 54, fade: .15, grit: 3.2 }, steel: [[470, 1, .06], [1010, .9, .05], [1730, .7, .04], [3300, .35, .02]], action: [[.034, 'knock', 1], [.05, 'belt', .8]] },
  // No powder at all: a valve, a steel tube and a line that runs out.
  harpoon: { crack: { ms: 3.5, bite: 4200, fade: .2, push: 1.4 }, body: { bands: [[208, 1], [415, .7], [930, .35]], fade: .2, push: 1.5, close: [2600, 900] }, thump: { from: 98, to: 58, fade: .2, grit: .8 }, steel: [[612, 1, .16], [1231, .7, .12], [2510, .4, .07]], action: [[.03, 'air', .9], [.06, 'knock', .9], [.075, 'spring', .5]] },
  // A hollow tube that coughs, then something that burns.
  flare: { crack: { ms: 4.2, bite: 650, fade: .1, push: 1.6 }, body: { bands: [[232, 1.2], [478, .8], [715, .3]], fade: .22, push: 1.7, close: [1300, 360] }, thump: { from: 142, to: 66, fade: .17, grit: 1 }, steel: [[840, 1, .07], [1490, .7, .05], [2600, .3, .03]], action: [[.07, 'knock', .6]] },
}
export const GUN_IDS = Object.keys(GUNS)

/** A cut of the tape at another pitch, or null where there is no tape. `at` is when it is loudest, in seconds. */
function played(d: Dsp, name: string, i: number, pitch: number): { x: Wave; at: number } | null {
  const c = cut(name, i); if (!c) return null
  const { x } = c, step = pitch * TAPE_RATE / d.rate, n = x.length, y: Wave = new Float32Array(Math.floor((n - 3) / step))
  for (let k = 0; k < y.length; k++) { const p = k * step, j = p | 0, u = p - j, a = j ? x[j - 1] : 0, b = x[j], c = x[j + 1], e = x[j + 2] ?? 0; y[k] = b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - e + u * (3 * (b - c) + e - a))) }
  return { x: y, at: c.at / TAPE_RATE / pitch }
}
/**
 * What each gun is made of: how fast its parts run (slower is bigger), Hz of the blow that goes through it when they meet, how much of that,
 * and up to where it is bright. The recordings are all edge: metal as a microphone hears it that is a hand away and holds nothing.
 */
const METAL: Record<string, [pitch: number, blow: number, weight: number, top: number]> = {
  sidearm: [1.03, 205, .4, 12000], pump: [.86, 118, .85, 8500], carbine: [1, 168, .55, 11000], smg: [.9, 236, .45, 5600], lever: [.97, 150, .6, 9800], lmg: [.74, 92, 1.1, 6800], harpoon: [.7, 104, 1, 6000], flare: [.62, 176, .7, 5200],
}
/**
 * A part of a gun at work, laid so that it is loudest at `at` seconds. What it does before that is heard for `lead` seconds at most, and what comes
 * after it for `rest`. Under it lies the same metal an octave and a half lower, and the blow. False where there is no tape.
 */
function lay(d: Dsp, out: Wave, id: string, part: string, i: number, at: number, level = 1, o: { lead?: number; rest?: number; weight?: number; pitch?: number } = {}): boolean {
  const [pitch, blow, weight, top] = METAL[id], { lead = .09, rest = .5, weight: more = 1, pitch: bend = 1 } = o, p = pitch * bend * d.about(1, .04), hit = played(d, `${id}.${part}`, i, p), low = played(d, `${id}.${part}`, i, p * .36); if (!hit || !low) return false
  const trim = (w: { x: Wave; at: number }, before: number, after: number) => d.gain(w.x, t => t < w.at - before ? 0 : t < w.at - before + .006 ? (t - w.at + before) / .006 : t < w.at + after ? 1 : Math.max(0, 1 - (t - w.at - after) / .03))
  const put = (w: { x: Wave; at: number }, gain: number) => d.add(out, w.x, gain * level, at - w.at)
  trim(hit, lead, rest); d.low(hit.x, d.about(top, .06), .6); d.peak(hit.x); put(hit, 1)
  trim(low, .004, .05); d.low(low.x, 1100, .6); d.high(low.x, blow); d.peak(low.x); put(low, .34 * weight * more)
  d.add(out, d.env(d.sine(.12, glide(blow * 1.35, blow * .8, .04)), .0009, .085), .5 * weight * more * level, at); return true
}
/** The recorded gun under each of ours, how fast it runs (slower is bigger), and how much torn gas is heard over its blast. Null: only
 *  the body is recorded. A flare coughs, so its crack is made, and a dull shotgun blast lies under it. */
const REAL: Record<string, [name: string, pitch: number, breath: number | null]> = { sidearm: ['sidearm', .82, .15], pump: ['pump', .79, .15], carbine: ['carbine', 1.1, .62], smg: ['smg', 1, .12], lever: ['lever', 1.02, .2], lmg: ['lmg', .92, .12], flare: ['pump', .7, null] }

/** The long receiver of the lever gun rings on after its shot, as a bell that was hit with a rag around it. */
const ring = (d: Dsp) => d.modes(.16, [[2140, .3, .14], [3275, .2, .1], [4610, .1, .07]], .015)

export function crack(d: Dsp, id: string, i = 0): Wave {
  const g = GUNS[id].crack, ms = d.about(g.ms, .14), [from, pitch, gas] = REAL[id] ?? [id, 1, null], real = gas !== null ? played(d, `${from}.near`, i, pitch * d.about(1, .05)) : null
  if (real) {
    // The blast as a microphone at the muzzle got it, and only a breath of torn gas over it. The push makes it as dense as an ear that is hit by it.
    const breath = d.env(d.high(d.white(.01 + g.fade * 1.4), d.about(g.bite * .6, .1)), .0008, g.fade * .8)
    const out = d.mix([d.env(real.x, .00008, g.fade * 2.2, .004), 1], [breath, gas ?? 0, d.rand(.001, .003)], ...id === 'lever' ? [[ring(d), .3, .001] as [Wave, number, number]] : [])
    if (id === 'pump') {
      // A short burst above the rumble. Keep this brighter and shorter than the main recording.
      const edge = played(d, 'pump.near', i + 1, d.about(1.08, .05))
      if (edge) d.add(out, d.peak(d.env(d.high(edge.x, 1800), .0002, .08)), .9, d.rand(.004, .008))
    }
    if (id === 'sidearm') d.low(out, glide(6700, 2150, .013))
    return d.seal(d.drive(d.peak(d.high(out, id === 'pump' ? 150 : 260)), 1.6 + g.push * 1.1, .1), .0001, .01)
  }
  const x = d.blast(.012 + g.fade * 1.6, ms), hiss = d.env(d.high(d.white(.01 + g.fade * 1.6), d.about(g.bite * .55, .1)), .00025, g.fade)
  // The gas is torn, not smooth: it comes in two or three breaths.
  const tear = d.env(d.band(d.white(g.fade * 1.4), d.about(g.bite, .12), .8), .0008, g.fade * .7)
  let out = d.drive(d.mix([x, 1.5], [hiss, .75], [tear, .8, d.rand(.002, .005)]), g.push, .12)
  if (id === 'sidearm') d.low(out, glide(6700, 2150, .013))
  if (id === 'lever') out = d.mix([out, 1], [ring(d), .8, .001])
  if (id === 'harpoon') out = d.mix([d.env(d.band(d.white(.5), glide(5200, 1900, .3), .7), .004, .26), 1], [d.high(out, 700), .25])
  return d.seal(d.high(out, id === 'pump' || id === 'flare' || id === 'harpoon' ? 120 : 260), .0001, .01)
}

/** Keep the blast in the middle and let the air spread out behind it. The first swell is shared
 *  by both ears so that the low mids survive on a phone. The shorter bursts to either side
 *  break up the tail. */
function spread(d: Dsp, mono: Wave): [Wave, Wave] {
  const rush = (hz: number, sec: number) => {
    const x = d.band(d.pink(sec), glide(hz, hz * .45, sec * .6), .7)
    d.high(x, 104)
    const rate = d.rand(25, 36)
    d.drive(d.peak(x), 4, .15)
    d.gain(x, t => .73 + .27 * Math.sin(t * 6.283 * rate))
    return d.env(x, .006, sec * 1.4, sec * .17)
  }
  d.add(mono, rush(d.about(490, .12), .25), 2.1, .036)
  d.add(mono, rush(d.about(780, .12), .19), 1.8, .119)
  d.add(mono, d.low(rush(d.about(148, .1), .25), 255), 3.3, .024)
  const side = () => {
    const x = mono.slice()
    d.add(x, rush(d.about(1290, .2), .17), 1.8, d.rand(.026, .051))
    d.add(x, rush(d.about(660, .2), .19), 1.45, d.rand(.081, .12))
    return d.seal(d.drive(x, .2), .0002, .03)
  }
  const a = side(), b = side(), n = Math.max(a.length, b.length)
  return [d.add(new Float32Array(n), a), d.add(new Float32Array(n), b)]
}

export function body(d: Dsp, id: string, i = 0): Wave | [Wave, Wave] {
  const g = GUNS[id].body, sec = g.fade * 1.7, src = d.white(sec), out = d.buf(sec)
  for (const [f, level] of g.bands) d.add(out, d.env(d.band(src.slice(), d.about(f, .08), 1.5), .0009, d.about(g.fade * Math.pow(400 / f, .16), .12)), level * d.about(1, .15))
  d.drive(d.peak(out, 1), g.push, .08); d.low(out, glide(g.close[0], g.close[1], g.fade), .8)
  // The lowest octave is the thump's: here it would be noise on top of it.
  const [from, pitch] = REAL[id] ?? [id, 1], real = played(d, `${from}.far`, i, pitch * d.about(1, .06))?.x
  // Recorded behind the shooter: the shot as it leans on the air. It grows dull as it fades, as every body here does, because its upper part is the
  // crack's. played() gave us a copy of our own, so it is shaped in place. What is made lies quieter under it, for the lowest bands a field does not give back.
  if (real) { d.low(d.env(real, .0004, g.fade * 1.9, .01), glide(g.close[0] * 1.6, g.close[1] * 1.8, g.fade * 1.6), .7); d.drive(d.peak(real), g.push * 1.3, .08) }
  const all = d.high(d.mix([d.peak(out), real ? .42 : .8], [d.env(d.low(d.white(sec), 420), .002, g.fade * .8), real ? .2 : .35], ...real ? [[d.peak(real), .9] as [Wave, number]] : []), g.bands[0][0] * .4)
  if (id === 'sidearm' || id === 'pump') {
    // The first push of gas and the ragged part just behind it. Carry the blow up into the low mids,
    // where a phone speaker can still play it. Leave the long reflections to the room.
    const pump = id === 'pump', at = d.rand(.004, .008)
    const pressure = d.band(d.pink(sec), glide(pump ? 340 : 385, pump ? 120 : 215, pump ? .115 : .058), .85)
    d.env(pressure, .0012, g.fade * .74, pump ? .018 : .007)
    d.add(all, d.drive(d.peak(pressure), 2.8, .17), .95, at)
    if (pump) return spread(d, all)
    // A short pressure front through the grip. Keep the lowest part in the thump layer.
    // Carry its harmonics into the range of a phone speaker, then clear the slide and the hit.
    const bark = d.sine(.09, glide(d.about(465, .1), d.about(236, .08), .026))
    d.add(bark, d.peak(d.band(d.pink(.09), 580, .8)), .8)
    d.drive(bark, 1.85, .24)
    d.add(all, d.env(d.high(bark, 195), .001, .095, .009), 1.1, .002)
    // Round off coincident peaks before loudness matching so the limiter doesn't swallow the slide.
    d.drive(d.peak(all), 2.25)
  }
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

/** What you feel rather than hear: the gun pushing you, one note that falls and stays a moment. It is its own layer, so that it can vary by itself. */
export function thump(d: Dsp, id: string, i: number): Wave {
  const t = GUNS[id].thump, up = 1 + deal(i, 4) * .1, sec = t.fade * 2.1, x = d.sine(sec, glide(d.about(t.from * up, .04), d.about(t.to * up, .04), t.drop ? d.about(t.drop, .15) : t.fade * d.rand(.3, .55)), .5); d.env(x, .0018, t.fade * 1.7, t.fade * .22)
  // Bent more one way than the other, it has its octave as well as its fifth above that.
  d.drive(x, 1.1 + t.grit, .45); d.low(x, 520)
  // It begins 3 ms into the shot, a moment after the crack.
  // Nothing is left under the note itself: that would only cover the feet of the drowned.
  return d.seal(d.high(d.high(d.mix([d.peak(x), 1, .003], [d.env(d.low(d.white(.07), 420), .0008, .05), .5, .002]), t.to * .6), t.to * .6), .0004, .05)
}

const STEEL: Mode[] = [[1870, .7, .05], [2960, .9, .06], [4130, .6, .045], [5720, .45, .035], [7480, .25, .02]]
/** Steel on steel, small: a short knock with a ring, over a scrape of oil and grit. */
export function clack(d: Dsp, size: number, ring: number, bright = 1): Wave {
  const hit = d.env(d.band(d.white(.03), 2600 * bright / size, .7), .0003, .014 * size)
  return d.mix([d.modes(.02 + .16 * ring, STEEL.map(([f, g, t]) => [f * bright / size * d.about(1, .05), g, t * ring] as Mode)), .55], [hit, .9], [d.env(d.sine(.05, 260 / size), .0006, .03), .5])
}
/** Something sliding in a steel track. */
export function slide(d: Dsp, sec: number, from: number, to: number): Wave { const x = d.band(d.white(sec), glide(from, to, sec), 1.1); d.gain(x, t => { const u = t / sec; return (.35 + .65 * Math.sin(Math.PI * u)) * (.7 + .3 * d.r()) }); return d.env(x, sec * .2, sec * 3) }

/** Thumb lever releases. The barrels swing under their own weight on an oiled pin.
 *  Keep the stop separate so it only sounds if the gun actually reaches full travel. */
export function hinge(d: Dsp, i: number): Wave {
  const x = d.buf(.32)
  lay(d, x, 'pump', 'dry', i, .005, .8, { lead: .005, rest: .038, pitch: .92 })
  d.add(x, d.peak(clack(d, 1.12, .95)), .85, .004)
  d.add(x, d.peak(clack(d, 1.45, .45)), .44, d.rand(.018, .026))
  d.add(x, d.peak(slide(d, .20, 1450, 460)), .27, .035)
  d.add(x, d.peak(slide(d, .14, 2200, 3600)), .1, .051)
  return d.seal(x, .0004, .03)
}

export function action(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(id === 'lever' ? .55 : .2), put = (w: Wave, level: number, when: number) => d.add(x, w, level, when)
  if (id === 'pump') {
    // A single extractor lifts the spent shells together, only on opening.
    // Where there is a recorded take of it, that is the extractor: the made clack, twang and slide only stand in for it.
    if (!lay(d, x, id, 'back', i, .006, .86, { lead: .006, rest: .025, weight: .4, pitch: 1.24 })) {
      put(d.peak(clack(d, .85, .95, 1.18)), .8, .005)
      put(d.peak(twang(d, 915)), .27, .008)
      put(d.peak(slide(d, .06, 1500, 4100)), .19, .012)
    }
  }
  else if (id === 'lever' && lay(d, x, id, 'back', i, .055, .62, { lead: .055, rest: .1 })) { lay(d, x, id, 'home', i, d.about(.202, .02), 1.05, { lead: .1, rest: .2 }); put(ring(d), .12, .204) }
  else if (id === 'lever') { put(clack(d, 1.05, 1.1, 1.1), .8, 0); put(slide(d, .06, 1700, 3400), .35, .02); put(d.modes(.12, [[1510, .5, .1], [2660, .4, .08], [3890, .3, .06]], .03), .5, .085); put(clack(d, 1.2, 1.2), 1.05, d.about(.2, .05)) }
  else for (const [n, [when, kind, level]] of GUNS[id].action.entries()) {
    // The slide or bolt of the real one goes back at the first knock and home at the second, cut close, because the next shot is near. Its own steel still rings in it.
    // Tallyman's rear and forward stops follow the slide contacts in cycle.ts.
    const pistol = id === 'sidearm', t = pistol ? when : d.about(when, .1)
    const real = kind === 'knock' && lay(d, x, id, n ? 'home' : 'back', i, t, level * .8, { lead: pistol ? .004 : .012, rest: .03, weight: pistol ? 1.15 : .5 })
    if (pistol) put(d.modes(.06, [[365, .6, .046], [930, .35, .031]], .04), level * (real ? .75 : .28), t)
    put(kind === 'belt' ? rattle(d, .06, 5, 1.1) : kind === 'spring' ? twang(d, id === 'harpoon' ? 190 : 415) : kind === 'air' ? d.env(d.high(d.white(.12), 2600), .004, .09) : knock(d, GUNS[id].steel), real ? level * .5 : level, t)
  }
  return d.seal(x, .0004, .02)
}
/** The last round is out: back it goes, and there it is caught and stays. One hit, and the empty gun that rings after it. */
export function lock(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(.34), { steel } = GUNS[id], t = id === 'sidearm' ? .025 : d.about(.062, .06), real = lay(d, x, id, 'back', i, t, 1, { lead: id === 'sidearm' ? .004 : .014, rest: .16, weight: .8 })
  d.add(x, d.peak(knock(d, steel)), real ? .3 : 1, t); d.add(x, d.peak(d.modes(.24, steel.map(([f, g, s]) => [f * .82, g, s * 3.2] as Mode), .02)), .22, t + .002); return d.seal(x, .0004, .04)
}
/** The guns that can jam: those that feed themselves. */
export const JAMS = ['sidearm', 'carbine', 'smg', 'lmg'] as const
/** Seconds from the hand at the bolt until it is right back, as weapons moves it, and how much sooner that is with Quick Hands. The takes are made for quick hands. */
export const RACK: Record<string, number> = { sidearm: .266, carbine: .31, smg: .28, lmg: .355 }, QUICK = 1.45
/** A round that does not go in. stops: the bolt runs into brass and stands still, and nothing rings after it. back: the hand tears it back. home: it runs home, and this time all the way. */
export function jam(d: Dsp, id: string, what: 'stops' | 'back' | 'home', i = 0): Wave {
  const x = d.buf(what === 'stops' ? .3 : .45), s = heavy(id), { steel } = GUNS[id]
  if (what === 'stops') {
    // Brass bends under it: a short bite and no ring, for the hand still feels it.
    const t = d.about(.05, .06), real = lay(d, x, id, 'home', i, t, .9, { lead: .045, rest: .008, weight: .7, pitch: .92 }), bite = d.env(d.ring(d.white(.06), [[3050, 1, .012], [4720, .8, .01], [6900, .4, .008]], .05), .001, .045)
    d.add(x, d.peak(d.low(clack(d, s * 1.2, .08, .8), 2600)), real ? .5 : 1, t); d.add(x, d.peak(bite), .4, t + .004); d.add(x, d.env(d.sine(.07, glide(260 / s, 150 / s, .03)), .001, .04), .7, t); d.add(x, d.peak(clack(d, .5, .1, 1.2)), .16, t + d.rand(.07, .1)); return d.seal(x, .0004, .03)
  }
  const back = what === 'back', t = back ? RACK[id] / QUICK : .004, real = lay(d, x, id, what, i, t, 1, { lead: back ? .06 : .004, rest: back ? .08 : .2, weight: back ? .9 : 1.2 })
  d.add(x, d.peak(knock(d, steel)), real ? .25 : .9, t); d.add(x, d.peak(clack(d, s * (back ? 1.1 : 1.2), back ? .5 : .8, .95)), real ? .22 : back ? .7 : 1.1, t); if (back) { d.add(x, d.peak(clack(d, s * .8, .2, .8)), .22, .003); d.add(x, d.peak(slide(d, .07, 1400 / s, 2900 / s)), .22, t - .07) }
  return d.seal(x, .0004, .04)
}
/** One part of a gun against another: what it is made of rings, over a short dry tap. */
function knock(d: Dsp, steel: readonly Mode[]): Wave { const f = steel[0][0]; return d.mix([d.modes(.02 + steel[0][2] * 1.2, steel, .04), .7], [d.env(d.band(d.white(.02), f * 1.6, .8), .0003, .01), .7], [d.env(d.sine(.04, Math.min(300, f * .3)), .0005, .022), .4]) }
/** A coil that is pushed together and sings as it opens. */
function twang(d: Dsp, f: number): Wave { const x = d.modes(.16, [[f, .8, .12], [f * 1.94, 1, .1], [f * 3.07, .7, .075], [f * 5.4, .4, .05]], .02); return d.gain(x, t => .65 + .35 * Math.sin(t * 6.283 * 46)) }
/** Loose metal shaken: many little knocks. */
export function rattle(d: Dsp, sec: number, count: number, size: number): Wave { const x = d.buf(sec + .08); for (let i = 0; i < count; i++) d.add(x, clack(d, size * d.rand(.6, 1.1), .5, d.rand(.8, 1.3)), d.rand(.25, .8), sec * (i + d.r()) / count); return x }
/** What an empty case or the hull of a shell says to the floor it falls on. A hull is paper with a brass foot: more of a tock than a ring. */
export function spent(d: Dsp, floor: Floor, hull: boolean): Wave {
  const x = d.buf(.75), size = hull ? d.rand(1.5, 1.8) : d.rand(.92, 1.2), f = 3900 / size
  if (floor === 'water') {
    d.add(x, d.env(d.band(d.white(.07), 3100, .7), .0008, .045), .5); for (let i = 0, t = .014; i < 2; i++) { const b = d.hz(420, 760) / size; d.add(x, d.env(d.sine(.12, glide(b, b * 2.1, .07)), .003, .06), 1 - .5 * i, t); t += d.rand(.05, .09) }
    return d.seal(x, .0004, .04)
  }
  const wood = floor === 'wood', sheet = floor === 'grate', ring = (hull ? .35 : 1) * (wood ? .3 : 1); let t = 0, gap = d.rand(.1, .15) * (wood ? .7 : 1), v = 1
  while (t < .6 && gap > .014) {
    d.add(x, d.modes(.1, [[f, .7, .06], [f * 1.73, .5, .045], [f * 2.41, .3, .03]].map(([a, b, c]) => [a, b * ring, c * (wood ? .45 : 1)] as Mode), .05), v, t); if (hull) d.add(x, d.modes(.05, [[840, 1, .022], [1530, .7, .016]], .08), .7 * v, t)
    if (wood) d.add(x, d.modes(.08, [[245, 1, .05], [470, .8, .04], [880, .5, .025]], .08), .8 * v, t); if (sheet) d.add(x, d.modes(.3, [[590, .7, .22], [1160, .8, .17], [2070, .5, .1]], .05), .6 * v, t)
    t += gap; gap *= wood ? .58 : .68; v *= wood ? .42 : .62
  }
  // The last of it: it rolls a hand's breadth.
  if (!wood) { const roll = d.band(d.white(.22), 2600 / size, 1.2); d.gain(roll, u => (1 - u / .22) * (.4 + .6 * Math.sin(u * 95) ** 2)); d.add(x, d.peak(roll), .06, Math.min(.5, t)) }
  return d.seal(x, .0004, .04)
}
/** A spent case, dropped: it rings, bounces quicker and quicker, and rolls. */
export function casing(d: Dsp, size: number, sec = .7): Wave {
  const x = d.buf(sec), f = 3900 / size; let t = 0, gap = d.rand(.1, .15), v = 1
  while (t < sec - .05 && gap > .012) { d.add(x, d.modes(.09, [[f, .7, .06], [f * 1.73, .5, .045], [f * 2.41, .3, .03]], .05), v, t); t += gap; gap *= .68; v *= .62 }
  return d.seal(x, .0004, .04)
}

/** Dry: the hammer falls on nothing. Each gun has its own, and on the submachine gun it is the whole bolt that runs home. */
export function dry(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(.3); if (lay(d, x, id, 'dry', i, .02, 1, { weight: id === 'smg' ? 1 : .45 })) { if (id === 'harpoon') d.add(x, d.env(d.band(d.white(.16), glide(3800, 1600, .12), 1), .004, .1), .3, .03); return d.seal(x, .0004, .02) }
  if (id === 'harpoon' || id === 'flare') return d.seal(d.mix([clack(d, 1.5, .6, .9), .8], [d.env(d.band(d.white(.16), glide(3800, 1600, .12), 1), .004, .1), .35, .015]))
  return d.seal(d.mix([clack(d, .8, .35, 1.15), 1], [d.env(d.sine(.04, 410), .0005, .02), .5], [clack(d, .6, .2, 1.3), .25, .034]))
}

const heavy = (id: string) => id === 'lmg' ? 1.55 : id === 'harpoon' || id === 'pump' ? 1.35 : id === 'sidearm' ? .85 : id === 'smg' ? .95 : 1.1
type Stage = 'start' | 'out' | 'in' | 'rack' | 'done'
/**
 * What the hands do, from the recordings. Metal meets metal at the same moment as in the made ones below, because that moment belongs to the
 * hands one sees. False where there is no tape, and for what is not metal on metal.
 */
function handled(d: Dsp, x: Wave, id: string, stage: Stage, i: number): boolean {
  const put = (part: string, at: number, level: number, lead: number, rest: number) => lay(d, x, id, part, i, at, level, { lead, rest })
  if (id === 'lever') {
    if (stage === 'out') { if (!put('back', .05, .9, .05, .12)) return false; d.add(x, casing(d, 1.1, .5), .14, .13); return true }
    return stage === 'in' && put('shell', .047, 1, .047, .12)
  }
  if (id === 'harpoon') {
    if (stage === 'out') { if (!put('off', .004, 1, .004, .2)) return false; d.add(x, d.env(d.high(d.white(.45), 1800), .006, .42), .3, .02); return true }
    if (stage !== 'in' || !put('on', .2, 1, .16, .2)) return false
    d.add(x, d.modes(.4, [[412, .6, .3], [1003, .5, .25], [2210, .3, .16]], .02), .3, .2); return true
  }
  if (id === 'flare') {
    if (stage === 'out') { if (!put('off', .004, 1, .004, .2)) return false; d.add(x, d.modes(.18, [[640, .6, .12], [1320, .4, .1]], .03), .3, .05); d.add(x, casing(d, 1.9, .5), .14, .14); return true }
    return stage === 'in' ? put('on', .086, 1, .08, .1) : stage === 'rack' && put('home', .004, 1, .004, .2)
  }
  if (stage === 'out') return put('off', .004, 1, .004, .3)
  if (stage === 'in') return put('on', d.rand(.066, .076), 1, .07, .16)
  return stage === 'rack' && put('back', .055, .75, .055, .06) && put('home', d.about(.158, .02), 1.05, .04, .16)
}
/** One sound for each thing the hands do. Guns that are fed shell by shell have their own. */
export function reload(d: Dsp, id: string, stage: Stage, i = 0): Wave {
  const s = heavy(id), x = d.buf(.7), put = (w: Wave, level: number, when = 0) => d.add(x, w, level, when)
  const cloth = () => { const c = d.band(d.pink(.2), glide(700, 1500, .18), .6); return d.env(c, .05, .16) }
  if (id === 'pump' && stage !== 'done') {
    if (stage === 'rack') return thrown(d, id, i)
    if (stage === 'start') put(slide(d, .12, 430, 1110), .6)
    if (stage === 'out') {
      // The hand reaches the cartridge pocket after the ejectors have sprung.
      put(cloth(), .55)
      put(d.peak(clack(d, 1.12, .45, .7)), .78, .003)
      put(rattle(d, .07, 2, 1.45), .18, .024)
      put(d.modes(.11, [[914, .4, .027], [2730, .26, .047]], .031), .19, .039)
    }
    if (stage === 'in') {
      // One rim meeting the lip of its chamber. No second click baked into the take.
      // Where there is a recorded take of the rim meeting the lip, the made clack and ring only stand in for it.
      if (!lay(d, x, id, 'shell', i, .009, 1, { lead: .009, rest: .105, pitch: .96 })) {
        put(d.peak(clack(d, 1.1, .72)), .62, .006)
        put(d.modes(.14, [[350, .8, .081], [880, .45, .049], [2440, .5, .086], [4600, .25, .06]], .075), .66, .007)
        put(d.env(d.sine(.13, glide(d.rand(250, 310), 151, .046)), .0008, .089), .58, .007)
      }
    }
    // The loading hand draws away after reaching the pocket and after seating each round.
    if (stage !== 'start') {
      put(d.peak(slide(d, .084, 3200, 1300)), .16, .018)
      put(d.peak(slide(d, .22, 730, 420)), .21, d.rand(.048, .078))
    }
    return d.seal(x, .0005, .03)
  }
  if (stage !== 'start' && stage !== 'done' && handled(d, x, id, stage, i)) { if (id === 'lmg' && stage !== 'rack') put(rattle(d, .22, 11, 1.1), .16, .08); return d.seal(x, .0006, .03) }
  if (stage === 'start') { put(cloth(), .8); put(rattle(d, .06, 3, s), .22, .04); if (id === 'lmg') put(d.modes(.3, [[340, .5, .2], [905, .5, .18], [1710, .35, .14]], .04), .6, .09) }
  else if (stage === 'done') {
    // Both hands close on it: how low that sounds is how heavy it is, and what rings along is its own steel.
    const hz = GUNS[id].thump.from * 1.5; put(cloth(), .6); put(d.env(d.sine(.1, glide(hz, hz * .6, .05)), .002, .075), .5, d.rand(.02, .045)); put(clack(d, s, .3, GUNS[id].crack.bite / 1700), .32, d.rand(.045, .07)) }
  else if (id === 'lever') {
    if (stage === 'out') { put(slide(d, .06, 900, 2100), .6); put(clack(d, s, .6), .8, .05); put(casing(d, 1.1, .5), .25, .13) }
    if (stage === 'in') { put(slide(d, .05, 1200, 2600), .55); put(clack(d, s * .9, .35, .9), .8, .045); put(d.env(d.sine(.07, 300), .001, .045), .5, .045); put(clack(d, s * .6, .25, 1.2), .35, .085) }
    if (stage === 'rack') put(action(d, id, i), 1)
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
const BOX: Mode[] = [[540, .7, .07], [905, 1, .06], [1480, .8, .045], [2620, .5, .03], [4100, .25, .018]]
/** How much the floor itself has to say about something so light. */
const FEEL: Record<Floor, number> = { stone: .3, wood: .55, grate: .5, water: .55 }
/** An empty magazine on the floor: a thin steel box that lands on a corner, falls over, and slides to a stop. Water swallows all of that. */
export function magazine(d: Dsp, floor: Floor): Wave {
  const x = d.buf(.8), k = d.rand(.9, 1.12), soft = floor === 'water' ? .3 : floor === 'wood' ? .75 : 1; let t = 0, gap = d.rand(.085, .125), v = 1
  for (let i = 0; i < (floor === 'water' ? 1 : 4); i++) { d.add(x, d.peak(d.modes(.12, BOX.map(([f, g, s]) => [f * k * d.about(1, .06), g * d.rand(.5, 1), s * (floor === 'grate' ? 1.5 : 1)] as Mode), .05)), .8 * v * soft, t); d.add(x, d.env(d.high(d.white(.02), 2200), .0002, .008), .5 * v * soft, t); under(d, x, floor, FEEL[floor] * v, t); t += gap; gap *= d.rand(.6, .75); v *= .55 }
  if (floor !== 'water') d.add(x, slide(d, .12, 1500 * k, 800 * k), .16, t); return d.seal(x, .0003, .06)
}
/** A hand hits the gun once more: the palm under a magazine, the flat hand on the side of a rifle, on a lid of sheet steel, and on a bottle full of air. */
export function blow(d: Dsp, id: string): Wave {
  const x = d.buf(.5), flat = (f: number) => d.mix([d.env(d.band(d.white(.05), f, .7), .0004, .022), 1.2], [d.env(d.sine(.08, glide(f * .26, f * .16, .03)), .0008, .05), .7]); d.add(x, d.peak(flat(id === 'smg' ? 820 : id === 'carbine' ? 700 : 620)), .7)
  if (id === 'smg') { d.add(x, d.peak(clack(d, 1, .35, .85)), .75, .003); d.add(x, rattle(d, .03, 2, .9), .16, .03) }
  else if (id === 'carbine') { d.add(x, d.peak(d.modes(.14, [[335, 1, .05], [610, .6, .035], [1640, .5, .06], [2870, .35, .045]], .04)), .6, .001); d.add(x, rattle(d, .07, 4, .9), .2, .012) }
  else if (id === 'lmg') { d.add(x, d.peak(d.modes(.26, [[228, 1, .11], [415, .8, .09], [702, .6, .06], [1180, .35, .04]], .04)), .85, .001); d.add(x, rattle(d, .16, 7, 1.1), .3, .02) }
  else d.add(x, d.peak(d.modes(.42, [[486, 1, .2], [1015, .7, .16], [1790, .45, .1], [2960, .2, .06]], .02)), .7, .001)
  return d.seal(x, .0004, .05)
}
/** Once around the finger: the air of it, twice as it goes over and under, and the guard that ticks on the knuckle. Short, for it may be broken off. */
export function spin(d: Dsp): Wave {
  const s = d.rand(.27, .32), x = d.band(d.pink(s), t => 480 + 620 * Math.sin(Math.PI * t / s) ** 2 + 260 * Math.sin(4 * Math.PI * t / s), 1.2); d.gain(x, t => (.25 + .75 * Math.sin(2 * Math.PI * t / s) ** 2) * Math.sin(Math.PI * Math.min(1, t / s)) ** .5); const y = d.buf(s + .05); d.add(y, d.peak(x), .8)
  for (let i = 0; i < 3; i++) d.add(y, clack(d, .55, .2, 1.3), d.rand(.05, .12), s * (.12 + .3 * i + d.r() * .08)); return d.seal(y, .008, .05)
}
/** The rim slips off the glove, then a short rush of air. The chamber gets its own sound on arrival. */
export function flick(d: Dsp): Wave {
  const leather = d.env(d.band(d.white(.03), glide(1900, 3900, .015), 1.2), .003, .026)
  const air = d.env(d.band(d.pink(.105), glide(d.rand(1450, 1850), 460, .065), .85), .014, .09)
  return d.seal(d.mix([d.peak(leather), .72], [d.peak(air), 1, .002]), .001, .015)
}
/** Thrown shut with one hand: everything it weighs comes home at once, harder than the other hand would do it. */
export function thrown(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(.6), s = id === 'pump' ? 1.4 : id === 'flare' ? 1.45 : 1.15, real = lay(d, x, id, 'home', i, .004, 1, { lead: .004, rest: .3, weight: 1.6 }); d.add(x, d.peak(clack(d, s, id === 'lever' ? 1.2 : .8, id === 'lever' ? 1.08 : .92)), real ? .25 : 1); d.add(x, d.env(d.sine(.12, glide(id === 'lever' ? 210 : 165, 82, .04)), .0008, .07), .8); d.add(x, d.peak(clack(d, s * .8, .4, 1.15)), real ? .1 : .3, d.rand(.014, .03))
  if (id === 'lever') d.add(x, d.peak(d.modes(.3, [[1510, .5, .2], [2660, .4, .15], [3890, .3, .1]], .03)), .5, .002)
  else if (id === 'pump') {
    // The breech lands flush, then the spring-loaded locking bolt drives home.
    d.add(x, d.peak(knock(d, [[354, 1, .13], [739, .84, .094], [1810, .64, .072]])), .79, .004)
    d.add(x, d.peak(clack(d, 1.04, 1.2)), .64, .022)
  } else d.add(x, d.modes(.18, [[640, .6, .12], [1320, .4, .1]], .03), .4, .002)
  const air = d.band(d.pink(.12), glide(1500, 500, .12), .8); d.gain(air, swell([0, .6], [.02, 1], [.12, 0])); d.add(x, d.peak(air), .1, .02); return d.seal(x, .0004, .05)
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
