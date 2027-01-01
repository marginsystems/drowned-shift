import { glide, type Dsp, type Mode, type Wave } from '../dsp.ts'
import { splash } from './splash.ts'

export const FLOORS = ['stone', 'wood', 'grate', 'water'] as const

export type Floor = (typeof FLOORS)[number]

const HOLLOW: Mode[] = [
    [118, 1, 0.12],
    [186, 0.9, 0.09],
    [342, 0.6, 0.06],
    [655, 0.4, 0.035],
    [1130, 0.16, 0.02],
  ],
  GRATING: Mode[] = [
    [312, 0.7, 0.16],
    [688, 0.8, 0.14],
    [1290, 0.55, 0.11],
    [2460, 0.35, 0.07],
  ]

export function under(d: Dsp, x: Wave, floor: Floor, much: number, when = 0): void {
  if (floor === 'wood') {
    d.add(
      x,
      d.modes(
        0.3,
        HOLLOW.map(([f, g, t]) => [f * d.rand(0.94, 1.06), g, t * (1 + much * 0.5)] as Mode),
        0.07,
      ),
      1.5 * much,
      when,
    )
    for (let i = 0; i < much * 4; i++)
      d.add(
        x,
        d.modes(
          0.08,
          HOLLOW.map(([f, g, t]) => [f * 1.7, g, t * 0.4] as Mode),
          0.1,
        ),
        d.rand(0.06, 0.2) * much,
        when + d.rand(0.05, 0.19),
      )
  } else if (floor === 'grate') {
    d.add(
      x,
      d.modes(
        0.45,
        GRATING.map(([f, g, t]) => [f * d.rand(0.95, 1.05), g, t * (1 + much * 0.8)] as Mode),
        0.05,
      ),
      0.62 * much,
      when,
    )
    for (let i = 0; i < much * 6; i++)
      d.add(
        x,
        d.modes(
          0.12,
          GRATING.map(([f, g, t]) => [f * 1.35, g, t * 0.5] as Mode),
          0.12,
        ),
        d.rand(0.05, 0.2) * much,
        when + d.rand(0.03, 0.24),
      )
  } else if (floor === 'water') d.add(x, splash(d, 0.3 + 0.35 * much, 0.4 + much * 0.9), 1.1 * much, when)
  else {
    d.add(x, d.env(d.band(d.white(0.09), glide(2700, 1100, 0.06), 0.7), 0.0006, 0.035 + 0.03 * much), 1.1 * much, when)
    d.add(x, d.env(d.band(d.white(0.12), glide(760, 420, 0.08), 0.8), 0.001, 0.05 + 0.03 * much), 1.3 * much, when)
    for (let i = 0; i < 3; i++)
      d.add(
        x,
        d.env(d.band(d.white(0.02), d.hz(1800, 4600), 2), 0.0004, 0.012),
        d.rand(0.04, 0.14),
        when + d.rand(0.01, 0.1),
      )
  }
}
