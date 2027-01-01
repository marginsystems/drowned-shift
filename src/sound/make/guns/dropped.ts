import { glide, type Dsp, type Mode, type Wave } from '../../dsp.ts'
import { type Floor, under } from '../floors.ts'
import { slide } from '../steel.ts'

const BOX: Mode[] = [
  [540, 0.7, 0.07],
  [905, 1, 0.06],
  [1480, 0.8, 0.045],
  [2620, 0.5, 0.03],
  [4100, 0.25, 0.018],
]

const FEEL: Record<Floor, number> = { stone: 0.3, wood: 0.55, grate: 0.5, water: 0.55 }

export function spent(d: Dsp, floor: Floor, hull: boolean): Wave {
  const x = d.buf(0.75),
    size = hull ? d.rand(1.5, 1.8) : d.rand(0.92, 1.2),
    f = 3900 / size
  if (floor === 'water') {
    d.add(x, d.env(d.band(d.white(0.07), 3100, 0.7), 0.0008, 0.045), 0.5)
    for (let i = 0, t = 0.014; i < 2; i++) {
      const b = d.hz(420, 760) / size
      d.add(x, d.env(d.sine(0.12, glide(b, b * 2.1, 0.07)), 0.003, 0.06), 1 - 0.5 * i, t)
      t += d.rand(0.05, 0.09)
    }
    return d.seal(x, 0.0004, 0.04)
  }
  const wood = floor === 'wood',
    sheet = floor === 'grate',
    ring = (hull ? 0.35 : 1) * (wood ? 0.3 : 1)
  let t = 0,
    gap = d.rand(0.1, 0.15) * (wood ? 0.7 : 1),
    v = 1
  while (t < 0.6 && gap > 0.014) {
    d.add(
      x,
      d.modes(
        0.1,
        [
          [f, 0.7, 0.06],
          [f * 1.73, 0.5, 0.045],
          [f * 2.41, 0.3, 0.03],
        ].map(([a, b, c]) => [a, b * ring, c * (wood ? 0.45 : 1)] as Mode),
        0.05,
      ),
      v,
      t,
    )
    if (hull)
      d.add(
        x,
        d.modes(
          0.05,
          [
            [840, 1, 0.022],
            [1530, 0.7, 0.016],
          ],
          0.08,
        ),
        0.7 * v,
        t,
      )
    if (wood)
      d.add(
        x,
        d.modes(
          0.08,
          [
            [245, 1, 0.05],
            [470, 0.8, 0.04],
            [880, 0.5, 0.025],
          ],
          0.08,
        ),
        0.8 * v,
        t,
      )
    if (sheet)
      d.add(
        x,
        d.modes(
          0.3,
          [
            [590, 0.7, 0.22],
            [1160, 0.8, 0.17],
            [2070, 0.5, 0.1],
          ],
          0.05,
        ),
        0.6 * v,
        t,
      )
    t += gap
    gap *= wood ? 0.58 : 0.68
    v *= wood ? 0.42 : 0.62
  }

  if (!wood) {
    const roll = d.band(d.white(0.22), 2600 / size, 1.2)
    d.gain(roll, u => (1 - u / 0.22) * (0.4 + 0.6 * Math.sin(u * 95) ** 2))
    d.add(x, d.peak(roll), 0.06, Math.min(0.5, t))
  }
  return d.seal(x, 0.0004, 0.04)
}

export function magazine(d: Dsp, floor: Floor): Wave {
  const x = d.buf(0.8),
    k = d.rand(0.9, 1.12),
    soft = floor === 'water' ? 0.3 : floor === 'wood' ? 0.75 : 1
  let t = 0,
    gap = d.rand(0.085, 0.125),
    v = 1
  for (let i = 0; i < (floor === 'water' ? 1 : 4); i++) {
    d.add(
      x,
      d.peak(
        d.modes(
          0.12,
          BOX.map(
            ([f, g, s]) => [f * k * d.about(1, 0.06), g * d.rand(0.5, 1), s * (floor === 'grate' ? 1.5 : 1)] as Mode,
          ),
          0.05,
        ),
      ),
      0.8 * v * soft,
      t,
    )
    d.add(x, d.env(d.high(d.white(0.02), 2200), 0.0002, 0.008), 0.5 * v * soft, t)
    under(d, x, floor, FEEL[floor] * v, t)
    t += gap
    gap *= d.rand(0.6, 0.75)
    v *= 0.55
  }
  if (floor !== 'water') d.add(x, slide(d, 0.12, 1500 * k, 800 * k), 0.16, t)
  return d.seal(x, 0.0003, 0.06)
}
