import * as THREE from 'three'

type Colour = [number, number, number]

export const CUBE = { from: -12, to: 4, side: 32 }

const CURVE = { grey: -4.07, at: 0.3, slope: 0.162, toe: 1.62, shoulder: 2.6, black: 0.028 }

const RUN = 0.5

const GRADE = {
  strong: 0.12,
  cold: [235, 95, 0.35],
  warm: [58, 46, -0.22],
  blood: [22, 26, 0.16],
  brass: [108, 45, 19],
  shade: 0.009,
} as const

const AGX = [
  [0.842479062253094, 0.0784335999999992, 0.0792237451477643],
  [0.0423282422610123, 0.878468636469772, 0.0791661274605434],
  [0.0423756549057051, 0.0784336, 0.879142973793104],
]

const row = (m: number[], [r, g, b]: Colour) => m[0] * r + m[1] * g + m[2] * b
const times = (m: number[][], c: Colour): Colour => [row(m[0], c), row(m[1], c), row(m[2], c)]

function inverse([[a, b, c], [d, e, f], [g, h, i]]: number[][]): number[][] {
  const A = e * i - f * h,
    B = f * g - d * i,
    C = d * h - e * g,
    k = 1 / (a * A + b * B + c * C)
  return [
    [A * k, (c * h - b * i) * k, (b * f - c * e) * k],
    [B * k, (a * i - c * g) * k, (c * d - a * f) * k],
    [C * k, (b * g - a * h) * k, (a * e - b * d) * k],
  ]
}

const INTO = AGX.map((line, y) => line.map((v, x) => v * RUN + (x === y ? 1 - RUN : 0))),
  BACK = inverse(INTO)

const LMS = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
]

const LAB = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
]

const FROM_LMS = inverse(LMS),
  FROM_LAB = inverse(LAB)

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const encode = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)
const decode = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)

const near = (hue: number, [at, wide]: readonly [number, number, number]) => {
  const d = Math.abs(((hue - at + 540) % 360) - 180) / wide
  return d < 1 ? (1 - d * d) ** 2 : 0
}

export function curve(light: number): number {
  const { grey, at, slope, toe, shoulder, black } = CURVE,
    d = slope * (Math.log2(Math.max(light, 1e-9)) - grey)
  if (d >= 0) return at + d / (1 + (d / (1 - at)) ** shoulder) ** (1 / shoulder)
  const low = at + d / (1 + (-d / at) ** toe) ** (1 / toe)
  return Math.max(0, low - black * (1 - low / at) ** 10)
}

export function tone(light: Colour): Colour {
  const c = times(BACK, times(INTO, light).map(v => decode(curve(v))) as Colour).map(v => Math.max(0, v)) as Colour
  const [L, a, b] = times(LAB, times(LMS, c).map(Math.cbrt) as Colour),
    hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  const { strong, cold, warm, blood, brass, shade } = GRADE,
    size = Math.hypot(a, b),
    more = cold[2] * near(hue, cold) + warm[2] * near(hue, warm) + blood[2] * near(hue, blood)
  const chroma = size * (1 + (more > 0 ? more * Math.exp(-((size / strong) ** 2)) : more))
  const turned = ((hue - brass[2] * near(hue, brass)) * Math.PI) / 180,
    dark = clamp(1 - L / 0.5) ** 1.5 * clamp(L / 0.12) * shade
  const lab: Colour = [L, chroma * Math.cos(turned) - dark * 0.7, chroma * Math.sin(turned) - dark]
  return times(FROM_LMS, times(FROM_LAB, lab).map(v => v ** 3) as Colour).map(v => encode(clamp(v))) as Colour
}

export function toneCube(): THREE.Data3DTexture {
  const { from, to, side } = CUBE,
    data = new Uint16Array(side ** 3 * 4),
    light = Array.from({ length: side }, (_, i) => 2 ** (from + ((to - from) * i) / (side - 1)))
  let at = 0
  for (const b of light)
    for (const g of light)
      for (const r of light) {
        for (const v of tone([r, g, b])) data[at++] = THREE.DataUtils.toHalfFloat(v)
        data[at++] = 0x3c00
      }
  const cube = new THREE.Data3DTexture(data, side, side, side)
  cube.type = THREE.HalfFloatType
  cube.format = THREE.RGBAFormat
  cube.minFilter = cube.magFilter = THREE.LinearFilter
  cube.needsUpdate = true
  return cube
}

export const TONED = `
  uniform highp sampler3D tones;
  vec3 toned(vec3 c){return texture(tones,(clamp((log2(max(c,1e-9))-(${CUBE.from.toFixed(1)}))/${(CUBE.to - CUBE.from).toFixed(1)},0.,1.)*${(CUBE.side - 1).toFixed(1)}+.5)/${CUBE.side.toFixed(1)}).rgb;}`
