// How much picture this computer can draw. It gives up sharpness only when that makes the game run better, and tries for
// more when things have been calm: a screen that is held at 30 frames a second does not get faster from a smaller picture.
export const SCALES = [1, 0.85, 0.7, 0.6]
/** One ladder: every sharpness on high, then every sharpness on low. */
const STEPS = SCALES.length * 2
const WINDOW = 40, SLOW = 20.5, SETTLE = 12, CALM = 1500, HELPED = 0.93, PATIENT = 3 // frames; ms; frames; frames; part of the old frame time; steps down without any gain

export interface Pace {
  /** The length of one frame in ms. Returns true when scale or low have changed. */
  frame(ms: number): boolean
  readonly scale: number
  readonly low: boolean
  set(low: boolean): void
}
export function createPace(startLow: boolean): Pace {
  // from and before: where the way down began, and how long a frame took there.
  let at = startLow ? SCALES.length : 0, from = at, before = 0, skip = SETTLE, count = 0, calm = 0, patience = CALM, trying = false, stuck = false
  const times = new Float32Array(WINDOW), sorted = new Float32Array(WINDOW)
  const go = (to: number) => { at = to; count = 0; skip = SETTLE; return true }
  return {
    get scale() { return SCALES[at % SCALES.length]! },
    get low() { return at >= SCALES.length },
    set(v) { from = v ? SCALES.length : 0; before = calm = 0; stuck = trying = false; patience = CALM; go(from) },
    frame(ms) {
      if (skip > 0) { skip--; return false }
      times[count++] = ms
      if (count < WINDOW) return false
      count = 0
      sorted.set(times); sorted.sort()
      const now = sorted[WINDOW >> 1]! // the usual frame: one hitch says nothing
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
        return at < STEPS - 1 ? go(at + 1) : false
      }
      before = 0; calm += WINDOW
      if (calm > patience && at > 0) { calm = 0; stuck = false; trying = true; return go(at - 1) }
      return false
    },
  }
}

/** A first guess from the name of the graphics card. Wrong guesses are put right by the frame time, downwards. */
export function weak(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const about = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  if (/arc|geforce|rtx|gtx|quadro|radeon(\(tm\))? (rx|pro)|apple m\d/i.test(name)) return false
  return /swiftshader|llvmpipe|software|basic render|intel|iris|uhd|radeon|vega|mali|adreno|powervr|videocore/i.test(name)
}

/** How many to make, always a whole number: the loops count down to exactly 0, and from 4.5 they would never end. */
export const whole = (n: number, half: boolean) => Math.max(0, Math.ceil(half ? n * 0.5 : n))
