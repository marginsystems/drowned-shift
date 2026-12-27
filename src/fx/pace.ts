// How much picture this computer can draw. It starts with as many points as the graphics card should manage, then goes by the time a frame takes:
// down only when that makes the game run better, and up again when things have been calm. A screen that is held at 30 frames a second does not get
// faster from a smaller picture.
/** How sharp, as a part of the sharpest. Each step down has 28 % fewer points. */
export const SCALES = [1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.31, 0.26, 0.22]
/** Points of the canvas for one of the page. */
export const ratio = (low: boolean, dense: number) => Math.min(dense || 1, low ? 1 : 2)
/** Points of the picture. least: high goes no lower than this, low is better then. low: what the first picture on low has at most. bottom: nothing goes below. */
export const POINTS = { usual: 1.5e6, low: 1.2e6, least: 0.45e6, bottom: 0.35e6 }
const SLOW = 20.5, CALM = 1500, HELPED = 0.93, PATIENT = 3 // ms; frames; part of the old frame time; steps down without any gain
/** Frames that make a look, and frames that are left out after a change. At first, when nobody has seen the picture for long, both are short. */
const FIRST = { window: 12, settle: 3, hitches: 2 }, LATER = { window: 40, settle: 12, hitches: 4 }
/** From so many ms on it goes down by two, three and four steps at once. */
const FAR = [35, 50, 66]

export interface Pace {
  /** The length of one frame in ms. Returns true when sharpness or low have changed. rise: whether it may get sharper now. */
  frame(ms: number, rise?: boolean): boolean
  /** The size of the page, and how dense its screen is. Keeps the number of points of the picture about as it is. */
  fit(width: number, height: number, dense: number): void
  /** Points of the canvas for one of the page. */
  readonly ratio: number
  readonly scale: number
  readonly low: boolean
  /** Begins anew on this quality, with as many points as the card should manage. */
  set(low: boolean): void
}
interface Step { low: boolean; scale: number; points: number }

/** points: how many the graphics card should manage on high. */
export function createPace(startLow: boolean, points = POINTS.usual): Pace {
  let steps: Step[] = [], dense = 1, w = 1280, h = 720
  /** One ladder: every sharpness on high, then on low, from one that is no larger than low can start with. */
  function build() {
    const all = (low: boolean, least: number) => SCALES.map(scale => ({ low, scale, points: w * h * (ratio(low, dense) * scale) ** 2 })).filter((s, i) => !i || s.points >= least)
    const low = all(true, POINTS.bottom), from = low.findIndex(s => s.points <= POINTS.low * 1.1)
    steps = [...all(false, POINTS.least), ...low.slice(from < 0 ? low.length - 1 : from)]
  }
  /** The sharpest step of this quality with no more points than that, or its last one. */
  const place = (low: boolean, most: number) => { const own = steps.filter(s => s.low === low), i = own.findIndex(s => s.points <= most * 1.1); return steps.indexOf(own[i < 0 ? own.length - 1 : i]!) }
  build()
  // aim: the points to begin with, and those it came down to. from and before: where the way down began, and how long a frame took there.
  let at = place(startLow, points), aim = points, from = at, before = 0, look = FIRST, skip = look.settle, count = 0, calm = 0, patience = CALM, trying = false, stuck = false
  const times = new Float32Array(LATER.window)
  const go = (to: number) => { at = to; count = 0; skip = look.settle; aim = steps[at]!.points; return true }
  /** How long a frame takes, without the longest of those looked at: a hitch says nothing. Not the one in the middle: on a screen with 60 pictures
   *  a second, work of 22 ms gives two frames of 16.7 for each of 33. */
  const usual = () => { const t = times.subarray(0, look.window), n = look.window - look.hitches; t.sort(); let s = 0; for (let i = 0; i < n; i++) s += t[i]!; return s / n }
  return {
    get scale() { return steps[at]!.scale },
    get low() { return steps[at]!.low },
    get ratio() { return ratio(steps[at]!.low, dense) * steps[at]!.scale },
    fit(width, height, d) {
      if (width === w && height === h && d === dense) return
      const { low } = steps[at]!; w = width; h = height; dense = d; build()
      at = from = place(low, low ? Math.min(aim, POINTS.low) : aim); before = calm = count = 0; stuck = trying = false; look = FIRST; skip = look.settle
    },
    set(v) { aim = points; at = from = place(v, points); before = calm = count = 0; stuck = trying = false; patience = CALM; look = FIRST; skip = look.settle },
    frame(ms, rise = true) {
      if (skip > 0) { skip--; return false }
      times[count++] = ms
      if (count < look.window) return false
      count = 0
      const now = usual()
      if (trying) { // the first look after a step up
        trying = false
        if (now > SLOW) { patience *= 2; calm = 0; return go(at + 1) }
      }
      if (now > SLOW) {
        calm = 0
        if (stuck) return false
        if (!before) { before = now; from = at }
        else if (now < before * HELPED) { before = now; from = at } // it helps: go on from here
        else if (at - from >= PATIENT) { stuck = true; before = 0; return go(from) } // it is not the picture that costs, so it gets its sharpness back
        if (at === steps.length - 1) return false
        // Low is another picture, so nobody gets there in one leap: the last step on high is looked at first.
        const to = Math.min(steps.length - 1, at + 1 + FAR.filter(f => now > f).length), last = steps.findIndex(s => s.low) - 1
        return go(at < last ? Math.min(to, last) : to)
      }
      before = 0; look = LATER; if (rise) calm += LATER.window // calm in the menu says nothing about play
      if (rise && calm > patience && at > 0) { calm = 0; stuck = false; trying = true; return go(at - 1) }
      return false
    },
  }
}

const name = (gl: WebGLRenderingContext | WebGL2RenderingContext) => { const about = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) }
/** A first guess from the name of the graphics card. Wrong guesses are put right by the frame time, downwards. */
export function weak(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const n = name(gl)
  if (/arc|geforce|rtx|gtx|quadro|radeon(\(tm\))? (rx|pro)|apple m\d/i.test(n)) return false
  return /swiftshader|llvmpipe|software|basic render|intel|iris|uhd|radeon|vega|mali|adreno|powervr|videocore/i.test(n)
}
/** How many points it should manage on high, sixty times a second. An Apple M2 was measured. The others are guesses from how much faster they are. */
export function manages(gl: WebGLRenderingContext | WebGL2RenderingContext): number {
  const n = name(gl)
  return /rtx|radeon(\(tm\))? rx|apple m\d+ (max|ultra)/i.test(n) ? 3.7e6 : /apple m\d+ pro/i.test(n) ? 2.4e6 : POINTS.usual
}

/** How many to make, always a whole number: the loops count down to exactly 0, and from 4.5 they would never end. */
export const whole = (n: number, half: boolean) => Math.max(0, Math.ceil(half ? n * 0.5 : n))
