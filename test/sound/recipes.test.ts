// Every sound of the game, made here in node: sound numbers, clean ends, the same each time, and apart from each other.
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { HERE } from '../../src/sound/air.ts'
import { bake, order, type Baked } from '../../src/sound/bake.ts'
import { CUES, STAGES } from '../../src/sound/cues.ts'
import { Dsp } from '../../src/sound/dsp.ts'
import { GUN_IDS } from '../../src/sound/make/guns.ts'
import { MEAL } from '../../src/sound/make/things.ts'
import { loudest, truePeak, weigh } from '../../src/sound/measure.ts'
import { cut, insert, read } from '../../src/sound/tape.ts'
import { EAT } from '../../src/stations/meal.ts'

// Once as they are played, on the recorded guns, and the guns once more as they are where the file did not come.
const file = readFileSync('public/sound/guns.bin'),
  tape = file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
  guns = new RegExp(`\\.(${GUN_IDS.join('|')})$`)
insert(tape)
const taped = order().map(([name, i]) => bake(name, i))
insert(null)
const made = order()
  .filter(([name]) => guns.test(name))
  .map(([name, i]) => bake(name, i))
insert(tape)
let all = taped
const of = (name: string) => all.filter(b => b.name === name)
/** Where the weight of a sound lies, in Hz, from how much is left above each octave. */
function centre(b: Baked): number {
  const x = weigh(b.channels[0], b.rate)
  let a = 0,
    d = 0
  for (let i = 1; i < x.length; i++) {
    a += x[i] * x[i]
    d += (x[i] - x[i - 1]) ** 2
  }
  return (Math.sqrt(d / a) * b.rate) / (2 * Math.PI)
}
const mean = (name: string, f: (b: Baked) => number) => of(name).reduce((s, b) => s + f(b), 0) / of(name).length

describe('every sound', () => {
  it('is made of numbers, and is not silence', () => {
    for (const b of all)
      for (const c of b.channels) {
        let peak = 0
        for (const v of c) {
          if (!Number.isFinite(v)) throw new Error(`${b.name} ${b.i} has ${v}`)
          peak = Math.max(peak, Math.abs(v))
        }
        expect(peak, b.name).toBeGreaterThan(0.001)
      }
  })
  it('starts and ends at nothing, so that it cannot click', () => {
    for (const b of all) {
      if (CUES[b.name].loop) continue
      for (const c of b.channels) {
        let peak = 0
        for (const v of c) peak = Math.max(peak, Math.abs(v))
        expect(Math.abs(c[0]) / peak, `${b.name} ${b.i} starts`).toBeLessThan(0.02)
        expect(Math.abs(c[c.length - 1]) / peak, `${b.name} ${b.i} ends`).toBeLessThan(0.002)
      }
    }
  })
  it('goes round without a seam, if it goes round', () => {
    for (const b of all) {
      if (!CUES[b.name].loop || b.name.startsWith('room.')) continue
      for (const c of b.channels) {
        const n = c.length,
          step = (i: number) => Math.abs(c[(i + 1) % n] - c[i])
        let near = 0
        for (let k = 0; k < 200; k++) near = Math.max(near, step(k), step(n - 2 - k))
        expect(step(n - 1), `${b.name} ${b.i}`).toBeLessThanOrEqual(near * 1.05)
      }
    }
  })
  it('comes out at the loudness the table asks for', () => {
    for (const b of all) {
      const cue = CUES[b.name]
      if (b.name.startsWith('room.')) continue
      const x = b.channels.map(c => c.map(v => v * b.gain))
      expect(loudest(x, b.rate, cue.loop ? 1 : 0.2), b.name).toBeCloseTo(cue.level, 1)
      expect(truePeak(x[0]), `${b.name} ${b.i}`).toBeLessThan(7.5)
    }
  })
  it('is the same again from the same seed, and another from another', () => {
    for (const name of ['crack.lmg', 'voice.idle', 'board.break']) {
      expect(bake(name, 1).channels[0]).toEqual(of(name)[1].channels[0])
      expect(bake(name, 0).channels[0].slice(0, 400)).not.toEqual(of(name)[1].channels[0].slice(0, 400))
    }
  })
})
describe('a room', () => {
  it('does not boom on a note that the horn or the music holds', () => {
    for (const id of ['floor', 'cold', 'boiler', 'slip'])
      for (const x of of(`room.${id}`)[0].channels)
        for (const hz of [73.4, 77.8, 87.3, 110, 116.5, 130.8, 146.8, 155.6, 220, 233.1]) {
          let re = 0,
            im = 0
          const w = (2 * Math.PI * hz) / CUES[`room.${id}`].rate
          for (let i = 0; i < x.length; i++) {
            re += x[i] * Math.cos(w * i)
            im += x[i] * Math.sin(w * i)
          }
          expect(10 * Math.log10(re * re + im * im), `${id} at ${hz} Hz`).toBeLessThan(16)
        }
  })
  it('has an air of its own, told by its thirds of an octave from 80 Hz to 10 kHz', () => {
    const hz = Array.from({ length: 22 }, (_, k) => 80 * 2 ** (k / 3)),
      beds = Object.keys(HERE.floor) as (keyof typeof HERE.floor)[],
      ids = Object.keys(HERE) as (keyof typeof HERE)[],
      through = (f: number, cut: number) => 1 / ((1 - (f / cut) ** 2) ** 2 + (f / cut / 0.4) ** 2)
    const weight = new Map(
      beds.map(id => {
        const b = of(id)[0],
          d = new Dsp(b.rate, () => 0.5)
        return [
          id,
          hz.map(f =>
            f > b.rate / 2.4
              ? 0
              : (d.band(Float32Array.from(b.channels[0]), f, 4.3).reduce((s, v) => s + v * v, 0) * b.gain ** 2) /
                b.channels[0].length,
          ),
        ]
      }),
    )
    const shapes = ids.map(r => {
      const dB = hz.map(
          (f, k) =>
            10 *
            Math.log10(
              beds.reduce((s, id) => s + weight.get(id)![k] * HERE[r][id][0] ** 2 * through(f, HERE[r][id][1]), 1e-14),
            ),
        ),
        mid = dB.reduce((s, v) => s + v) / dB.length
      return dB.map(v => v - mid)
    })
    shapes.forEach((a, i) =>
      shapes
        .slice(0, i)
        .forEach((b, k) =>
          expect(
            Math.sqrt(a.reduce((s, v, n) => s + (v - b[n]) ** 2, 0) / a.length),
            `${ids[k]} and ${ids[i]}`,
          ).toBeGreaterThan(4.5),
        ),
    )
  })
})
describe('the tape', () => {
  it('is small, and every cut on it is a sound with clean ends', () => {
    expect(file.length).toBeLessThan(2e6)
    const cuts = read(tape)
    for (const id of ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg']) {
      expect(cuts.get(`${id}.near`), id).toHaveLength(4)
      expect(cuts.get(`${id}.far`), id).toHaveLength(3)
    }
    for (const [name, list] of cuts)
      list.forEach(({ x, at }, i) => {
        expect(at).toBeLessThan(x.length)
        let peak = 0
        for (const v of x) {
          if (!Number.isFinite(v)) throw new Error(`${name} ${i} has ${v}`)
          peak = Math.max(peak, Math.abs(v))
        }
        expect(peak, `${name} ${i}`).toBeGreaterThan(0.85)
        if (name === 'saw.idle' || name === 'saw.run')
          return /* their end is laid over their beginning, see the seams above */
        expect(Math.abs(x[0]), `${name} ${i} starts`).toBeLessThan(0.05)
        expect(Math.abs(x[x.length - 1]), `${name} ${i} ends`).toBeLessThan(0.02)
      })
  })
  it('that is cut off or is something else counts as none, and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const bad of [tape.slice(0, tape.byteLength / 2), new TextEncoder().encode('<!doctype html>').buffer]) {
      insert(bad)
      expect(cut('pump.near', 0)).toBeNull()
    }
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
    insert(tape)
    expect(cut('pump.near', 0)).not.toBeNull()
  })
  it('is heard in every gun that burns powder, and in no other', () => {
    for (const id of GUN_IDS)
      for (const l of ['crack', 'body']) {
        const same = taped
          .find(b => b.name === `${l}.${id}`)!
          .channels[0].every((v, i) => v === made.find(b => b.name === `${l}.${id}`)!.channels[0][i])
        expect(same, `${l}.${id}`).toBe(id === 'harpoon' || (id === 'flare' && l === 'crack'))
      }
  })
})
describe.each([
  ['with the tape', taped],
  ['without it', made],
])('told apart with closed eyes, %s', (_, list) => {
  beforeAll(() => {
    all = list
  })
  afterAll(() => {
    all = taped
  })
  it('no two guns have the same body and crack', () => {
    const ids = ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare'],
      at = ids.map(id => [
        Math.log2(mean(`body.${id}`, centre)),
        Math.log2(mean(`crack.${id}`, centre)),
        Math.log2(mean(`body.${id}`, b => b.channels[0].length / b.rate)),
      ])
    for (let i = 0; i < ids.length; i++)
      for (let k = 0; k < i; k++)
        expect(Math.hypot(...at[i].map((v, n) => v - at[k][n])), `${ids[i]} and ${ids[k]}`).toBeGreaterThan(0.3)
  })
  // The whole shot as it is played, all layers at their level. Pump and lever are worked by hand, later.
  const APART = 0.9,
    RATE = 48000,
    d = new Dsp(RATE, () => 0),
    sum = (x: Float32Array) => {
      let s = 0
      for (const v of x) s += v * v
      return s
    },
    dB = (v: number) => 10 * Math.log10(v)
  const shot = (id: string, k: number) => {
    const x = new Float32Array(RATE * 1.8)
    for (const l of id === 'pump' || id === 'lever'
      ? ['crack', 'body', 'thump']
      : ['crack', 'body', 'thump', 'action']) {
      const list = of(`${l}.${id}`),
        b = list[k % list.length]
      b.channels[0].forEach((v, i) => {
        x[i] += v * b.gain
      })
    }
    return weigh(x, RATE)
  }
  const below = (x: Float32Array, hz: number) => dB(sum(d.low(d.low(new Float32Array(x), hz), hz)) / sum(x)),
    above = (x: Float32Array, hz: number) => dB(sum(d.high(d.high(new Float32Array(x), hz), hz)) / sum(x))
  it('a shot has weight, the heavy guns most of all', () => {
    const low = Object.fromEntries(
      GUN_IDS.map(id => [id, [0, 1, 2].reduce((s, k) => s + below(shot(id, k), 200) / 3, 0)]),
    )
    console.info('under 200 Hz: ' + GUN_IDS.map(id => `${id} ${low[id].toFixed(1)} dB`).join(', '))
    // The submachine gun is light on purpose: seventy milliseconds apart, a low layer would cover the feet of the drowned.
    for (const id of GUN_IDS) expect(low[id], id).toBeGreaterThan(id === 'smg' ? -14 : -10)
    for (const id of ['pump', 'lever', 'lmg']) expect(low[id], id).toBeGreaterThan(-5.5)
    expect(low.smg).toBeLessThan(low.lmg - 3)
    expect(low.sidearm).toBeLessThan(low.pump - 3)
  })
  it('the pistol hits hard on small speakers and clears before the next shot, while the shotgun rolls on', () => {
    // Exclude both the sub-bass and the bright edge. At 400 rpm the pistol fires again after 150 ms.
    const middle = (id: string, take: number) => d.low(d.high(shot(id, take), 150), 600)
    const power = (x: Float32Array, from: number, to: number) =>
      dB(sum(x.subarray(from * RATE, to * RATE)) / ((to - from) * RATE))
    for (let i = 0; i < 4; i++) {
      const pistol = middle('sidearm', i),
        pump = middle('pump', i),
        light = middle('smg', i)
      const first = power(pistol, 0, 0.1)
      expect(first - power(light, 0, 0.1)).toBeGreaterThan(5)
      expect(first - power(pistol, 0.11, 0.15)).toBeGreaterThan(20)
      expect(power(pump, 0.11, 0.15) - power(pistol, 0.11, 0.15)).toBeGreaterThan(12)
    }
  })
  it('the Tallyman slide strikes the rear stop and comes home with the animation', () => {
    for (const b of of('action.sidearm')) {
      const x = b.channels[0],
        total = sum(x)
      const impact = (t: number) => sum(x.subarray((t - 0.004) * RATE, (t + 0.013) * RATE)) / total
      expect(impact(0.025)).toBeGreaterThan(0.12)
      expect(impact(0.075)).toBeGreaterThan(0.2)
      expect(impact(0.05)).toBeLessThan(0.1)
    }
  })
  it('the shotgun spreads behind the initial crack and keeps its low mids when folded to mono', () => {
    for (const b of of('body.pump')) {
      expect(b.channels).toHaveLength(2)
      const [left, right] = b.channels
      expect(left.length).toBe(right.length)
      const mid = left.map((v, i) => (v + right[i]) * 0.5),
        side = left.map((v, i) => (v - right[i]) * 0.5)
      const energy = (x: typeof mid) => sum(d.low(d.high(x, 180), 960).subarray(0.02 * RATE, 0.18 * RATE))
      expect(sum(side.subarray(0, 0.02 * RATE))).toBe(0)
      const width = dB(energy(side) / energy(mid))
      expect(width).toBeGreaterThan(-16)
      expect(width).toBeLessThan(-5)
    }
  })
  it('the eight whole shots are apart in weight, brightness, length and bite', () => {
    const at = GUN_IDS.map(id =>
      [0, 1, 2]
        .map(k => {
          const x = shot(id, k),
            all = sum(x)
          let part = 0,
            n = 0
          while (part < 0.9 * all) part += x[n++] ** 2
          return [below(x, 200) / 3, above(x, 2000) / 3, Math.log2(n), dB(sum(x.slice(0, RATE * 0.01)) / all) / 3]
        })
        .reduce((a, b) => a.map((v, i) => v + b[i] / 3), [0, 0, 0, 0]),
    )
    const pairs = at
      .flatMap((a, i) =>
        at
          .slice(0, i)
          .map((b, k): [string, number] => [
            `${GUN_IDS[i]} and ${GUN_IDS[k]}`,
            Math.hypot(...a.map((v, n) => v - b[n])),
          ]),
      )
      .sort((a, b) => a[1] - b[1])
    console.info(
      pairs
        .slice(0, 4)
        .map(([n, v]) => `${n} ${v.toFixed(2)}`)
        .join(', '),
    )
    for (const [name, far] of pairs) expect(far, name).toBeGreaterThan(APART)
  })
  it('two whole shots of one gun are not copies', () => {
    for (const id of GUN_IDS) {
      const list = [0, 1, 2, 3].map(k => shot(id, k))
      for (let i = 0; i < 4; i++)
        for (let k = 0; k < i; k++) {
          let ab = 0
          list[i].forEach((v, n) => {
            ab += v * list[k][n]
          })
          expect(ab / Math.sqrt(sum(list[i]) * sum(list[k])), `${id} ${k} and ${i}`).toBeLessThan(0.6)
        }
    }
  })
  it('the action is heard after the shot, and is made of other steel in each gun', () => {
    for (const id of ['sidearm', 'carbine', 'smg', 'lmg', 'harpoon'])
      for (const b of of(`action.${id}`)) {
        const x = b.channels[0],
          all = sum(x)
        let part = 0,
          n = 0
        while (part < 0.05 * all) part += x[n++] ** 2
        expect(n / b.rate, b.name).toBeGreaterThan(0.02)
      }
    const list = ['sidearm', 'carbine', 'smg', 'lmg', 'harpoon'].map(id => Math.log2(mean(`action.${id}`, centre)))
    for (let i = 0; i < list.length; i++)
      for (let k = 0; k < i; k++) expect(Math.abs(list[i] - list[k]), `${i} and ${k}`).toBeGreaterThan(0.05)
  })
})
describe.each([
  ['with the tape', taped],
  ['without it', made],
])('the hands at work, %s', (_, list) => {
  const dots = (a: Float32Array, b: Float32Array) => {
    let ab = 0,
      aa = 0,
      bb = 0
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      ab += a[i] * b[i]
      aa += a[i] * a[i]
      bb += b[i] * b[i]
    }
    return Math.abs(ab / Math.sqrt(aa * bb))
  }
  beforeAll(() => {
    all = list
  })
  afterAll(() => {
    all = taped
  })
  it('no stage of a reload is the same for two guns', () => {
    for (const stage of STAGES) {
      const at = GUN_IDS.map(id => of(`${stage}.${id}`)[0])
      for (let i = 0; i < at.length; i++)
        for (let k = 0; k < i; k++) {
          const a = at[i],
            b = at[k]
          expect(dots(a.channels[0], b.channels[0]), `${a.name} and ${b.name}`).toBeLessThan(0.75)
        }
    }
  })
  // The moments of the hands on the screen, in ms after the event: when the hardest hit of each stage comes. The winder of the harpoon has five alike.
  const HITS: Record<string, Record<string, number>> = {
    out: { lever: 51 },
    in: { pump: 8, lever: 47, harpoon: 201, flare: 87, sidearm: 70, carbine: 70, smg: 70, lmg: 70 },
    rack: { lever: 202, flare: 4, sidearm: 158, carbine: 158, smg: 158, lmg: 158 },
  }
  it('a slide that is caught is one hit, and one that comes home is two', () => {
    // How many times the loudness of 4 ms rises to a third of the loudest, at least 25 ms after it did so before.
    const hits = (b: Baked) => {
      const x = b.channels[0],
        w = Math.round(b.rate * 0.004),
        e = Array.from({ length: Math.floor(x.length / w) }, (_, k) =>
          Math.sqrt(x.slice(k * w, k * w + w).reduce((s, v) => s + v * v, 0)),
        ),
        top = Math.max(...e)
      let n = 0,
        last = -99
      e.forEach((v, k) => {
        if (v > top * 0.33) {
          if (k - last > 6) n++
          last = k
        }
      })
      return n
    }
    for (const id of ['sidearm', 'carbine']) {
      for (const b of of(`lock.${id}`)) expect(hits(b), `${b.name} ${b.i}`).toBe(1)
      expect(mean(`action.${id}`, hits), id).toBeGreaterThan(id === 'sidearm' ? 1.7 : 1)
    }
  })
  it('metal meets metal when the hands do', () => {
    for (const stage of ['out', 'in', 'rack', 'knock', 'action', 'throw'])
      for (const id of HITS[stage] ? GUN_IDS : ['pump']) {
        if (stage === 'rack' && id === 'harpoon') continue
        const takes = of(`${stage}.${id}`)
        expect(takes.length).toBeGreaterThan(0)
        for (const b of takes) {
          const x = b.channels[0],
            w = Math.round(b.rate * 0.003)
          let sum = 0,
            most = 0,
            at = 0
          for (let i = 0; i < x.length; i++) {
            sum += x[i] ** 2 - (i >= w ? x[i - w] ** 2 : 0)
            if (sum > most) {
              most = sum
              at = ((i - w / 2) / b.rate) * 1000
            }
          }
          expect(Math.abs(at - (HITS[stage]?.[id] ?? 4)), `${b.name} ${b.i} at ${at.toFixed()} ms`).toBeLessThan(
            id === 'pump' ? 9 : 15,
          )
        }
      }
  })
})
describe('an empty gun', () => {
  it('clicks with its own hammer', () => {
    const at = GUN_IDS.map(id => [
      Math.log2(mean(`dry.${id}`, centre)) * 2,
      ...[500, 2000, 6000].map(hz => {
        const b = of(`dry.${id}`)[0],
          d = new Dsp(b.rate, () => 0),
          x = b.channels[0],
          p = (w: Float32Array) => 10 * Math.log10(w.reduce((s, v) => s + v * v, 0))
        return (p(d.low(d.low(new Float32Array(x), hz), hz)) - p(x)) / 3
      }),
    ])
    for (let i = 0; i < at.length; i++)
      for (let k = 0; k < i; k++)
        expect(Math.hypot(...at[i].map((v, n) => v - at[k][n])), `${GUN_IDS[i]} and ${GUN_IDS[k]}`).toBeGreaterThan(0.3)
  })
})
describe('many of a kind', () => {
  it('a shot is gone at once in the cold store and stands in the packing hall', () => {
    // Seconds until 20 ms of it are 40 dB under the loudest 20 ms, for good.
    const fall = (b: Baked) => {
      const x = b.channels[0],
        w = Math.round(b.rate * 0.02),
        e = Array.from({ length: Math.floor(x.length / w) }, (_, k) =>
          x.slice(k * w, k * w + w).reduce((s, v) => s + v * v, 0),
        ),
        top = Math.max(...e)
      let k = e.length - 1
      while (k > 0 && e[k] < top * 1e-4) k--
      return (k - e.indexOf(top)) * 0.02
    }
    const cold = mean('tail.cold', fall),
      hall = mean('tail.floor', fall)
    expect(cold).toBeLessThan(0.4)
    expect(hall).toBeGreaterThan(cold * 3)
    expect(hall).toBeGreaterThan(1.1)
    for (const r of ['boiler', 'slip']) expect(mean(`tail.${r}`, fall), r).toBeGreaterThan(cold * 3)
  })
  it('a kill is felt below 130 Hz, bone is heard above 1800 Hz, and flesh is neither', () => {
    const part = (b: Baked, side: 'low' | 'high', hz: number) => {
      const d = new Dsp(b.rate, () => 0),
        sum = (x: Float32Array) => x.reduce((s, v) => s + v * v, 0),
        x = b.channels[0].slice()
      return sum(d[side](d[side](x.slice(), hz), hz)) / sum(x)
    }
    const low = (n: string) => mean(n, b => part(b, 'low', 130)),
      high = (n: string) => mean(n, b => part(b, 'high', 1800))
    console.info(
      ['kill', 'flesh', 'head'].map(n => `${n}: ${low(n).toFixed(3)} low, ${high(n).toFixed(3)} high`).join('; '),
    )
    expect(low('kill')).toBeGreaterThan(0.5)
    expect(low('kill') / low('flesh')).toBeGreaterThan(2.5)
    expect(high('head') / high('flesh')).toBeGreaterThan(3)
    expect(high('head') / high('kill')).toBeGreaterThan(6)
  })
  const dots = (a: Float32Array, b: Float32Array) => {
    let ab = 0,
      aa = 0,
      bb = 0
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      ab += a[i] * b[i]
      aa += a[i] * a[i]
      bb += b[i] * b[i]
    }
    return Math.abs(ab / Math.sqrt(aa * bb))
  }
  it('an odd tin is heard as it is seen: the lid in two pulls, both gulps while it is eaten, and the empty one on the floor', () => {
    expect(MEAL.catch).toBe(EAT.catch)
    expect(MEAL.toss).toBe(EAT.toss)
    const [from, to] = EAT.lid
    MEAL.pulls.forEach((t, k) => {
      expect(t).toBeCloseTo(from + (to - from) * [0, 0.54][k], 1)
      expect(t + MEAL.pull).toBeLessThan(from + (to - from) * [0.54, 1.02][k])
    })
    expect(MEAL.air).toBe(to)
    // On the wave itself: from 150 to 320 Hz there is nothing as strong as the gulps, and nothing of them outside of 1.1 to 1.45 s.
    for (const b of of('tin')) {
      const x = b.channels[0],
        hop = Math.round(b.rate * 0.02),
        low = Array.from({ length: Math.floor(x.length / hop) }, (_, k) => {
          let most = 0
          for (const hz of [160, 200, 240, 280]) {
            let re = 0,
              im = 0
            for (let i = 0; i < hop * 2; i++) {
              const v = (x[k * hop + i] ?? 0) * Math.sin((Math.PI * i) / hop / 2) ** 2,
                a = (2 * Math.PI * hz * i) / b.rate
              re += v * Math.cos(a)
              im += v * Math.sin(a)
            }
            most = Math.max(most, Math.hypot(re, im))
          }
          return most
        })
      const top = Math.max(...low),
        strong = low.map((v, k) => (v > top * 0.6 ? (k + 1) * 0.02 : 0)).filter(t => t > 0)
      expect(Math.min(...strong)).toBeGreaterThan(1.1)
      expect(Math.max(...strong)).toBeLessThan(1.45)
      expect(strong.some(t => t < 1.27)).toBe(true)
      expect(strong.some(t => t > 1.3)).toBe(true)
      // The empty tin lands with a clear edge.
      const e = (a: number, z: number) => {
        let v = 0
        for (let i = Math.round(a * b.rate); i < z * b.rate; i++) v += x[i] * x[i]
        return v / (z - a)
      }
      for (const t of MEAL.floor) expect(e(t, t + 0.03) / e(t - 0.04, t - 0.01), `${t}`).toBeGreaterThan(5)
    }
  })
  it('takes of one sound are not copies', () => {
    for (const name of Object.keys(CUES)) {
      const l = of(name)
      for (let i = 0; i < l.length; i++)
        for (let k = 0; k < i; k++)
          expect(dots(l[i].channels[0], l[k].channels[0]), `${name} ${k} and ${i}`).toBeLessThan(0.96)
    }
  })
})
