import { deal, glide, type Dsp, type Wave } from '../../dsp.ts'
import { ring } from './metal.ts'
import { played, REAL } from './recorded.ts'
import { GUNS } from './specs.ts'

export function crack(d: Dsp, id: string, i = 0): Wave {
  const g = GUNS[id].crack,
    ms = d.about(g.ms, 0.14),
    [from, pitch, gas] = REAL[id] ?? [id, 1, null],
    real = gas !== null ? played(d, `${from}.near`, i, pitch * d.about(1, 0.05)) : null
  if (real) {
    const breath = d.env(d.high(d.white(0.01 + g.fade * 1.4), d.about(g.bite * 0.6, 0.1)), 0.0008, g.fade * 0.8)
    const out = d.mix(
      [d.env(real.x, 0.00008, g.fade * 2.2, 0.004), 1],
      [breath, gas ?? 0, d.rand(0.001, 0.003)],
      ...(id === 'lever' ? [[ring(d), 0.3, 0.001] as [Wave, number, number]] : []),
    )
    if (id === 'pump') {
      const edge = played(d, 'pump.near', i + 1, d.about(1.08, 0.05))
      if (edge) d.add(out, d.peak(d.env(d.high(edge.x, 1800), 0.0002, 0.08)), 0.9, d.rand(0.004, 0.008))
    }
    if (id === 'sidearm') d.low(out, glide(6700, 2150, 0.013))
    return d.seal(d.drive(d.peak(d.high(out, id === 'pump' ? 150 : 260)), 1.6 + g.push * 1.1, 0.1), 0.0001, 0.01)
  }
  const x = d.blast(0.012 + g.fade * 1.6, ms),
    hiss = d.env(d.high(d.white(0.01 + g.fade * 1.6), d.about(g.bite * 0.55, 0.1)), 0.00025, g.fade)

  const tear = d.env(d.band(d.white(g.fade * 1.4), d.about(g.bite, 0.12), 0.8), 0.0008, g.fade * 0.7)
  let out = d.drive(d.mix([x, 1.5], [hiss, 0.75], [tear, 0.8, d.rand(0.002, 0.005)]), g.push, 0.12)
  if (id === 'sidearm') d.low(out, glide(6700, 2150, 0.013))
  if (id === 'lever') out = d.mix([out, 1], [ring(d), 0.8, 0.001])
  if (id === 'harpoon')
    out = d.mix([d.env(d.band(d.white(0.5), glide(5200, 1900, 0.3), 0.7), 0.004, 0.26), 1], [d.high(out, 700), 0.25])
  return d.seal(d.high(out, id === 'pump' || id === 'flare' || id === 'harpoon' ? 120 : 260), 0.0001, 0.01)
}

function spread(d: Dsp, mono: Wave): [Wave, Wave] {
  const rush = (hz: number, sec: number) => {
    const x = d.band(d.pink(sec), glide(hz, hz * 0.45, sec * 0.6), 0.7)
    d.high(x, 104)
    const rate = d.rand(25, 36)
    d.drive(d.peak(x), 4, 0.15)
    d.gain(x, t => 0.73 + 0.27 * Math.sin(t * 6.283 * rate))
    return d.env(x, 0.006, sec * 1.4, sec * 0.17)
  }
  d.add(mono, rush(d.about(490, 0.12), 0.25), 2.1, 0.036)
  d.add(mono, rush(d.about(780, 0.12), 0.19), 1.8, 0.119)
  d.add(mono, d.low(rush(d.about(148, 0.1), 0.25), 255), 3.3, 0.024)
  const side = () => {
    const x = mono.slice()
    d.add(x, rush(d.about(1290, 0.2), 0.17), 1.8, d.rand(0.026, 0.051))
    d.add(x, rush(d.about(660, 0.2), 0.19), 1.45, d.rand(0.081, 0.12))
    return d.seal(d.drive(x, 0.2), 0.0002, 0.03)
  }
  const a = side(),
    b = side(),
    n = Math.max(a.length, b.length)
  return [d.add(new Float32Array(n), a), d.add(new Float32Array(n), b)]
}

export function body(d: Dsp, id: string, i = 0): Wave | [Wave, Wave] {
  const g = GUNS[id].body,
    sec = g.fade * 1.7,
    src = d.white(sec),
    out = d.buf(sec)
  for (const [f, level] of g.bands)
    d.add(
      out,
      d.env(d.band(src.slice(), d.about(f, 0.08), 1.5), 0.0009, d.about(g.fade * Math.pow(400 / f, 0.16), 0.12)),
      level * d.about(1, 0.15),
    )
  d.drive(d.peak(out, 1), g.push, 0.08)
  d.low(out, glide(g.close[0], g.close[1], g.fade), 0.8)

  const [from, pitch] = REAL[id] ?? [id, 1],
    real = played(d, `${from}.far`, i, pitch * d.about(1, 0.06))?.x

  if (real) {
    d.low(d.env(real, 0.0004, g.fade * 1.9, 0.01), glide(g.close[0] * 1.6, g.close[1] * 1.8, g.fade * 1.6), 0.7)
    d.drive(d.peak(real), g.push * 1.3, 0.08)
  }
  const all = d.high(
    d.mix(
      [d.peak(out), real ? 0.42 : 0.8],
      [d.env(d.low(d.white(sec), 420), 0.002, g.fade * 0.8), real ? 0.2 : 0.35],
      ...(real ? [[d.peak(real), 0.9] as [Wave, number]] : []),
    ),
    g.bands[0][0] * 0.4,
  )
  if (id === 'sidearm' || id === 'pump') {
    const pump = id === 'pump',
      at = d.rand(0.004, 0.008)
    const pressure = d.band(d.pink(sec), glide(pump ? 340 : 385, pump ? 120 : 215, pump ? 0.115 : 0.058), 0.85)
    d.env(pressure, 0.0012, g.fade * 0.74, pump ? 0.018 : 0.007)
    d.add(all, d.drive(d.peak(pressure), 2.8, 0.17), 0.95, at)
    if (pump) return spread(d, all)

    const bark = d.sine(0.09, glide(d.about(465, 0.1), d.about(236, 0.08), 0.026))
    d.add(bark, d.peak(d.band(d.pink(0.09), 580, 0.8)), 0.8)
    d.drive(bark, 1.85, 0.24)
    d.add(all, d.env(d.high(bark, 195), 0.001, 0.095, 0.009), 1.1, 0.002)

    d.drive(d.peak(all), 2.25)
  }
  if (id === 'harpoon') {
    d.add(
      all,
      d.modes(
        0.4,
        [
          [208, 0.5, 0.3],
          [521, 0.35, 0.22],
          [1127, 0.22, 0.16],
          [1893, 0.14, 0.1],
        ],
        0.02,
      ),
      0.7,
    )
    const run = d.band(d.pulses(0.55, glide(310, 74, 0.5), 0.35, 0.3), glide(3600, 1500, 0.5), 1.4)
    d.env(run, 0.03, 0.62)
    const long = d.buf(0.7)
    d.add(long, all)
    d.add(long, d.peak(run), 0.3, 0.02)
    return d.seal(long, 0.0002, 0.05)
  }
  if (id === 'flare') {
    const burn = d.high(d.white(1.5), 1500)
    let spit = 0
    d.gain(burn, () => {
      if (d.r() < 0.0012) spit = 1
      spit *= 0.9965
      return 0.22 + spit * 0.9
    })
    d.gain(burn, t => Math.min(1, t / 0.12) * Math.exp(-t * 2.6))
    d.low(burn, glide(9000, 2600, 1.4))
    const long = d.buf(1.55)
    d.add(long, all)
    d.add(long, burn, 0.34, 0.05)
    return d.seal(long, 0.0002, 0.12)
  }
  return d.seal(all, 0.0002, 0.03)
}

export function thump(d: Dsp, id: string, i: number): Wave {
  const t = GUNS[id].thump,
    up = 1 + deal(i, 4) * 0.1,
    sec = t.fade * 2.1,
    x = d.sine(
      sec,
      glide(
        d.about(t.from * up, 0.04),
        d.about(t.to * up, 0.04),
        t.drop ? d.about(t.drop, 0.15) : t.fade * d.rand(0.3, 0.55),
      ),
      0.5,
    )
  d.env(x, 0.0018, t.fade * 1.7, t.fade * 0.22)

  d.drive(x, 1.1 + t.grit, 0.45)
  d.low(x, 520)

  return d.seal(
    d.high(
      d.high(d.mix([d.peak(x), 1, 0.003], [d.env(d.low(d.white(0.07), 420), 0.0008, 0.05), 0.5, 0.002]), t.to * 0.6),
      t.to * 0.6,
    ),
    0.0004,
    0.05,
  )
}

export function blast(d: Dsp): Wave {
  const x = d.buf(2.4),
    air = d.drive(d.mix([d.blast(0.06, 7), 2], [d.env(d.white(0.5), 0.0006, 0.3), 0.9]), 3.4)
  d.add(x, d.low(air, glide(7000, 500, 0.4)), 0.9)
  d.add(x, d.drive(d.env(d.sine(1, glide(92, 24, 0.5), 0.5), 0.002, 0.95), 2.4), 1.1)
  d.add(x, d.env(d.low(d.brown(2), glide(900, 90, 1.4)), 0.02, 1.9), 1.6)
  for (let i = 0; i < 46; i++)
    d.add(
      x,
      d.env(d.band(d.white(0.05), d.hz(500, 4200), 1.6), 0.001, d.rand(0.02, 0.05)),
      d.rand(0.03, 0.14),
      0.25 + Math.pow(d.r(), 1.4) * 1.7,
    )
  return d.seal(x, 0.0002, 0.3)
}
