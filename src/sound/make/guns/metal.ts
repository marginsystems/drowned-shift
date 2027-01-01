import type { Dsp, Mode, Wave } from '../../dsp.ts'

export const ring = (d: Dsp): Wave =>
  d.modes(
    0.16,
    [
      [2140, 0.3, 0.14],
      [3275, 0.2, 0.1],
      [4610, 0.1, 0.07],
    ],
    0.015,
  )

export function knock(d: Dsp, steel: readonly Mode[]): Wave {
  const f = steel[0][0]
  return d.mix(
    [d.modes(0.02 + steel[0][2] * 1.2, steel, 0.04), 0.7],
    [d.env(d.band(d.white(0.02), f * 1.6, 0.8), 0.0003, 0.01), 0.7],
    [d.env(d.sine(0.04, Math.min(300, f * 0.3)), 0.0005, 0.022), 0.4],
  )
}

export function twang(d: Dsp, f: number): Wave {
  const x = d.modes(
    0.16,
    [
      [f, 0.8, 0.12],
      [f * 1.94, 1, 0.1],
      [f * 3.07, 0.7, 0.075],
      [f * 5.4, 0.4, 0.05],
    ],
    0.02,
  )
  return d.gain(x, t => 0.65 + 0.35 * Math.sin(t * 6.283 * 46))
}

export const bottle = (d: Dsp): Wave =>
  d.modes(
    0.4,
    [
      [412, 0.6, 0.3],
      [1003, 0.5, 0.25],
      [2210, 0.3, 0.16],
    ],
    0.02,
  )

export const lid = (d: Dsp): Wave =>
  d.modes(
    0.18,
    [
      [640, 0.6, 0.12],
      [1320, 0.4, 0.1],
    ],
    0.03,
  )
