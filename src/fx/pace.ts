export const SCALES = [1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.31, 0.26, 0.22]

export const ratio = (low: boolean, dense: number): number => Math.min(dense || 1, low ? 1 : 2)

export const keen = (share: number): number => 0.7 * Math.min(1, Math.max(0, 1 - share) * 2)

export const POINTS = { usual: 1.5e6, low: 1.2e6, least: 0.45e6, bottom: 0.35e6 }

const SLOW = 20.5,
  POOR = 25,
  HELD = 38,
  CALM = 1500,
  HELPED = 0.93,
  PATIENT = 3

const FIRST = { window: 12, settle: 3, hitches: 2 },
  LATER = { window: 40, settle: 12, hitches: 4 }

const FAR = [35, 50, 66]

export interface Pace {
  frame(ms: number, rise?: boolean): boolean
  fit(width: number, height: number, dense: number): void
  readonly ratio: number
  readonly scale: number
  readonly low: boolean
  readonly wish: 'high' | 'low' | null
  set(low: boolean): void
}

interface Step {
  scale: number
  points: number
}

export function createPace(low: boolean, points = POINTS.usual): Pace {
  let steps: Step[] = [],
    dense = 1,
    w = 1280,
    h = 720
  const build = () => {
    steps = SCALES.map(scale => ({ scale, points: w * h * (ratio(low, dense) * scale) ** 2 })).filter(
      (s, i) => !i || s.points >= (low ? POINTS.bottom : POINTS.least),
    )
  }

  const place = (most: number) => {
    const i = steps.findIndex(s => s.points <= most * 1.1)
    return i < 0 ? steps.length - 1 : i
  }
  const first = () => (low ? Math.min(points, POINTS.low) : points)
  build()

  let aim = first(),
    at = place(aim),
    from = at,
    before = 0,
    look = FIRST,
    skip = look.settle,
    count = 0,
    calm = 0,
    patience = CALM,
    trying = false,
    stuck = false,
    helped = false,
    poor = 0,
    rich = false,
    failed = false
  const times = new Float32Array(LATER.window)
  const go = (to: number) => {
    at = to
    count = 0
    skip = look.settle
    aim = steps[at].points
    return true
  }
  const anew = () => {
    from = at
    before = calm = count = 0
    stuck = trying = helped = false
    look = FIRST
    skip = look.settle
  }

  const usual = () => {
    const t = times.subarray(0, look.window),
      n = look.window - look.hitches
    t.sort()
    let s = 0
    for (let i = 0; i < n; i++) s += t[i]
    return s / n
  }
  return {
    get scale() {
      return steps[at].scale
    },
    get low() {
      return low
    },
    get ratio() {
      return ratio(low, dense) * steps[at].scale
    },
    get wish() {
      return poor > 1 ? 'low' : rich ? 'high' : null
    },
    fit(width, height, d) {
      if (width === w && height === h && d === dense) return
      w = width
      h = height
      dense = d
      build()
      at = place(aim)
      anew()
      if (poor < 2) poor = 0
    },
    set(v) {
      failed ||= poor > 1
      low = v
      build()
      aim = first()
      at = place(aim)
      patience = CALM
      poor = 0
      rich = false
      anew()
    },
    frame(ms, rise = true) {
      if (skip > 0) {
        skip--
        return false
      }
      times[count++] = ms
      if (count < look.window) return false
      count = 0
      const now = usual()
      if (trying) {
        trying = false
        if (now > SLOW) {
          patience *= 2
          calm = 0
          return go(at + 1)
        }
      }
      if (now > SLOW) {
        calm = 0
        rich = false
        if (stuck) {
          if (poor < 2) poor = !low && now > HELD ? poor + 1 : 0
          return false
        }
        const end = at === steps.length - 1
        if (!before) {
          before = now
          from = at
          helped = false
        } else if (now < before * HELPED) {
          before = now
          from = at
          helped = true
        } else if (!(helped && end) && (at - from >= PATIENT || (at > from && end))) {
          stuck = true
          before = 0
          if (!low && now > HELD) poor = 2
          return go(from)
        }
        if (end) {
          if (poor < 2) poor = !low && now > POOR ? poor + 1 : 0
          return false
        }
        return go(Math.min(steps.length - 1, at + 1 + FAR.filter(f => now > f).length))
      }
      if (poor < 2) poor = 0
      before = 0
      look = LATER
      if (rise) calm += LATER.window
      if (!rise || calm <= patience) return false
      if (at === 0) {
        rich = low && !failed
        return false
      }
      calm = 0
      stuck = false
      trying = true
      return go(at - 1)
    },
  }
}

const name = (gl: WebGLRenderingContext | WebGL2RenderingContext) => {
  const about = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

export function weak(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const n = name(gl)
  if (/arc|geforce|rtx|gtx|quadro|radeon(\(tm\))? (rx|pro)|apple m\d/i.test(n)) return false
  return /swiftshader|llvmpipe|software|basic render|intel|iris|uhd|radeon|vega|mali|adreno|powervr|videocore/i.test(n)
}

export function manages(gl: WebGLRenderingContext | WebGL2RenderingContext): number {
  const n = name(gl)
  return /rtx|radeon(\(tm\))? rx|apple m\d+ (max|ultra)/i.test(n)
    ? 3.7e6
    : /apple m\d+ pro/i.test(n)
      ? 2.4e6
      : POINTS.usual
}

export const whole = (n: number, half: boolean): number => Math.max(0, Math.ceil(half ? n * 0.5 : n))
