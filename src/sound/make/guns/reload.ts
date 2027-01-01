import { glide, type Dsp, type Wave } from '../../dsp.ts'
import { casing, clack, rattle, slide } from '../steel.ts'
import { action } from './action.ts'
import { thrown } from './hands.ts'
import { bottle, lid } from './metal.ts'
import { lay } from './recorded.ts'
import { GUNS, heavy } from './specs.ts'

type Moved = 'out' | 'in' | 'rack'
type Stage = 'start' | Moved | 'done'
type Put = (w: Wave, level: number, when?: number) => void

const cloth = (d: Dsp): Wave => d.env(d.band(d.pink(0.2), glide(700, 1500, 0.18), 0.6), 0.05, 0.16)

function handled(d: Dsp, x: Wave, id: string, stage: Moved, i: number): boolean {
  const put = (part: string, at: number, level: number, lead: number, rest: number) =>
    lay(d, x, id, part, i, at, level, { lead, rest })
  if (id === 'lever') {
    if (stage === 'out') {
      if (!put('back', 0.05, 0.9, 0.05, 0.12)) return false
      d.add(x, casing(d, 1.1, 0.5), 0.14, 0.13)
      return true
    }
    return stage === 'in' && put('shell', 0.047, 1, 0.047, 0.12)
  }
  if (id === 'harpoon') {
    if (stage === 'out') {
      if (!put('off', 0.004, 1, 0.004, 0.2)) return false
      d.add(x, d.env(d.high(d.white(0.45), 1800), 0.006, 0.42), 0.3, 0.02)
      return true
    }
    if (stage !== 'in' || !put('on', 0.2, 1, 0.16, 0.2)) return false
    d.add(x, bottle(d), 0.3, 0.2)
    return true
  }
  if (id === 'flare') {
    if (stage === 'out') {
      if (!put('off', 0.004, 1, 0.004, 0.2)) return false
      d.add(x, lid(d), 0.3, 0.05)
      d.add(x, casing(d, 1.9, 0.5), 0.14, 0.14)
      return true
    }
    return stage === 'in' ? put('on', 0.086, 1, 0.08, 0.1) : put('home', 0.004, 1, 0.004, 0.2)
  }
  if (stage === 'out') return put('off', 0.004, 1, 0.004, 0.3)
  if (stage === 'in') return put('on', d.rand(0.066, 0.076), 1, 0.07, 0.16)
  return put('back', 0.055, 0.75, 0.055, 0.06) && put('home', d.about(0.158, 0.02), 1.05, 0.04, 0.16)
}

function pump(d: Dsp, x: Wave, put: Put, stage: 'start' | 'out' | 'in', i: number) {
  if (stage === 'start') {
    put(slide(d, 0.12, 430, 1110), 0.6)
    return
  }
  if (stage === 'out') {
    put(cloth(d), 0.55)
    put(d.peak(clack(d, 1.12, 0.45, 0.7)), 0.78, 0.003)
    put(rattle(d, 0.07, 2, 1.45), 0.18, 0.024)
    put(
      d.modes(
        0.11,
        [
          [914, 0.4, 0.027],
          [2730, 0.26, 0.047],
        ],
        0.031,
      ),
      0.19,
      0.039,
    )
  } else if (!lay(d, x, 'pump', 'shell', i, 0.009, 1, { lead: 0.009, rest: 0.105, pitch: 0.96 })) {
    put(d.peak(clack(d, 1.1, 0.72)), 0.62, 0.006)
    put(
      d.modes(
        0.14,
        [
          [350, 0.8, 0.081],
          [880, 0.45, 0.049],
          [2440, 0.5, 0.086],
          [4600, 0.25, 0.06],
        ],
        0.075,
      ),
      0.66,
      0.007,
    )
    put(d.env(d.sine(0.13, glide(d.rand(250, 310), 151, 0.046)), 0.0008, 0.089), 0.58, 0.007)
  }
  put(d.peak(slide(d, 0.084, 3200, 1300)), 0.16, 0.018)
  put(d.peak(slide(d, 0.22, 730, 420)), 0.21, d.rand(0.048, 0.078))
}

function begin(d: Dsp, put: Put, id: string) {
  put(cloth(d), 0.8)
  put(rattle(d, 0.06, 3, heavy(id)), 0.22, 0.04)
  if (id === 'lmg')
    put(
      d.modes(
        0.3,
        [
          [340, 0.5, 0.2],
          [905, 0.5, 0.18],
          [1710, 0.35, 0.14],
        ],
        0.04,
      ),
      0.6,
      0.09,
    )
}

function grip(d: Dsp, put: Put, id: string) {
  const hz = GUNS[id].thump.from * 1.5
  put(cloth(d), 0.6)
  put(d.env(d.sine(0.1, glide(hz, hz * 0.6, 0.05)), 0.002, 0.075), 0.5, d.rand(0.02, 0.045))
  put(clack(d, heavy(id), 0.3, GUNS[id].crack.bite / 1700), 0.32, d.rand(0.045, 0.07))
}

function lever(d: Dsp, put: Put, stage: Moved, i: number) {
  const s = heavy('lever')
  if (stage === 'out') {
    put(slide(d, 0.06, 900, 2100), 0.6)
    put(clack(d, s, 0.6), 0.8, 0.05)
    put(casing(d, 1.1, 0.5), 0.25, 0.13)
  } else if (stage === 'in') {
    put(slide(d, 0.05, 1200, 2600), 0.55)
    put(clack(d, s * 0.9, 0.35, 0.9), 0.8, 0.045)
    put(d.env(d.sine(0.07, 300), 0.001, 0.045), 0.5, 0.045)
    put(clack(d, s * 0.6, 0.25, 1.2), 0.35, 0.085)
  } else put(action(d, 'lever', i), 1)
}

function harpoon(d: Dsp, put: Put, stage: Moved) {
  if (stage === 'out') {
    const air = d.env(d.high(d.white(0.45), 1800), 0.006, 0.42)
    put(clack(d, 1.5, 0.8), 0.8)
    put(air, 0.45, 0.02)
  } else if (stage === 'in') {
    put(slide(d, 0.2, 700, 1900), 0.7)
    put(bottle(d), 0.6, 0.19)
    put(clack(d, 1.7, 0.9), 1, 0.2)
  } else
    for (let i = 0; i < 5; i++) {
      put(clack(d, 1.1, 0.3, 1 + i * 0.05), 0.6, i * 0.075)
      put(slide(d, 0.05, 800 + i * 160, 1300 + i * 200), 0.3, i * 0.075 + 0.015)
    }
}

function flare(d: Dsp, put: Put, stage: Moved) {
  if (stage === 'out') {
    put(clack(d, 1.35, 0.9), 0.9)
    put(lid(d), 0.5, 0.06)
    put(casing(d, 1.9, 0.5), 0.22, 0.14)
  } else if (stage === 'in') {
    put(slide(d, 0.09, 500, 1300), 0.6)
    const f = d.rand(215, 300)
    put(d.env(d.sine(0.09, glide(f, f * 0.73, 0.05)), 0.001, 0.07), 0.9, d.rand(0.07, 0.095))
    put(clack(d, 1.2, 0.2, 0.7), 0.4, 0.08)
  } else {
    put(clack(d, 1.45, 0.8), 1)
    put(d.env(d.sine(0.1, 175), 0.001, 0.06), 0.7)
  }
}

function magazineFed(d: Dsp, put: Put, stage: Moved, id: string) {
  const s = heavy(id)
  if (stage === 'out') {
    put(clack(d, s * 0.75, 0.3, 1.2), 0.6)
    put(slide(d, 0.11, 2300 / s, 1100 / s), 0.75, 0.02)
    put(d.env(d.sine(0.06, 210 / s), 0.001, 0.04), 0.35, 0.11)
  } else if (stage === 'in') {
    put(slide(d, 0.07, 1000 / s, 1900 / s), 0.6)
    const f = d.rand(215, 300) / s,
      at = d.rand(0.055, 0.08)
    put(clack(d, s * 1.15, 0.45, 0.9), 1, at)
    put(d.env(d.sine(0.1, glide(f, f * 0.58, 0.05)), 0.0008, 0.06), 0.9, at)
    put(rattle(d, 0.04, 3, s), 0.2, 0.1)
  } else {
    put(slide(d, 0.06, 1500 / s, 2900 / s), 0.5)
    put(clack(d, s, 0.7), 0.85, 0.05)
    put(slide(d, 0.035, 2900 / s, 1500 / s), 0.4, d.about(0.125, 0.05))
    put(clack(d, s * 1.1, 0.8, 0.95), 1.1, d.about(0.155, 0.04))
  }
  if (id === 'lmg' && stage !== 'rack') put(rattle(d, 0.22, 11, 1.1), 0.45, 0.08)
}

function made(d: Dsp, put: Put, id: string, stage: Moved, i: number) {
  if (id === 'lever') lever(d, put, stage, i)
  else if (id === 'harpoon') harpoon(d, put, stage)
  else if (id === 'flare') flare(d, put, stage)
  else magazineFed(d, put, stage, id)
}

export function reload(d: Dsp, id: string, stage: Stage, i = 0): Wave {
  if (id === 'pump' && stage === 'rack') return thrown(d, id, i)
  const x = d.buf(0.7),
    put: Put = (w, level, when = 0) => {
      d.add(x, w, level, when)
    }
  if (id === 'pump' && stage !== 'rack' && stage !== 'done') {
    pump(d, x, put, stage, i)
    return d.seal(x, 0.0005, 0.03)
  }
  if (stage === 'start') begin(d, put, id)
  else if (stage === 'done') grip(d, put, id)
  else if (!handled(d, x, id, stage, i)) made(d, put, id, stage, i)
  else if (id === 'lmg' && stage !== 'rack') put(rattle(d, 0.22, 11, 1.1), 0.16, 0.08)
  return d.seal(x, 0.0006, 0.03)
}
