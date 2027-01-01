// What the player has earned, by ear: which knock comes when, how a row ends, and what a tide sounds like that is held.
import { beforeEach, describe, expect, it } from 'vitest'
import { bake } from '../../src/sound/bake.ts'
import { CUES } from '../../src/sound/cues.ts'
import { Feats, rungOf } from '../../src/sound/feats.ts'
import { RUNGS } from '../../src/sound/make/feats.ts'
import type { Mixer } from '../../src/sound/mixer.ts'
import { TIMES } from '../../src/sound/slowmo.ts'

let mix: { now: number; play: (...a: unknown[]) => null },
  feats: Feats,
  heard: { name: string; more: number; after: number; at: number }[]
beforeEach(() => {
  heard = []
  mix = {
    now: 1,
    play: (name, _at, more = 0, _rate, after = 0) => {
      heard.push({
        name: name as string,
        more: more as number,
        after: after as number,
        at: mix.now + (after as number),
      })
      return null
    },
  }
  feats = new Feats(mix as unknown as Mixer)
})
const frame = (slow = false) => {
    feats.frame(slow)
    mix.now += 1 / 60
  },
  names = () => heard.map(h => h.name)

describe('a row of kills', () => {
  it('climbs a step with each one, and from the ninth step on goes back and forth between the last two', () => {
    for (let n = 2; n < 14; n++) {
      feats.row(n, false)
      frame()
      mix.now += 0.5
    }
    expect(names()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 6, 7, 6, 7].map(k => `combo.${k}`))
    expect(rungOf(400)).toBe(6)
    expect(rungOf(401)).toBe(7)
  })
  it('waits until the shot has fallen, and knocks once when three fall in one step', () => {
    feats.row(2, false)
    feats.row(3, false)
    feats.row(4, false)
    frame()
    expect(names()).toEqual(['combo.2'])
    expect(heard[0].after).toBeCloseTo(0.09)
    feats.row(5, false)
    frame()
    expect(heard.length).toBe(1)
    run(0.08)
    feats.row(6, false)
    frame()
    expect(names()[1]).toBe('combo.4')
  })
  it('does not begin in the hole of a freeze frame, but at once when the moment is not shown', () => {
    feats.row(5, false)
    feats.worth(false)
    frame(true)
    expect(heard[0].after).toBeGreaterThan(TIMES.hole + 0.1)
    mix.now += 1
    feats.row(6, false)
    feats.worth(false)
    frame(false)
    expect(heard[1].after).toBeCloseTo(0.09)
  })
  it('two have no end, and three, five and ten each have their own', () => {
    for (const n of [2, 3, 4, 5, 9, 10, 40]) {
      feats.row(n, true)
      frame()
    }
    expect(names()).toEqual([0, 0, 1, 1, 2, 2].map(k => `combo.end.${k}`))
  })
  it('an end takes the knock of the same step with it', () => {
    feats.row(6, false)
    feats.row(6, true)
    frame()
    expect(names()).toEqual(['combo.end.1'])
  })
  it('leaves nothing behind for the next run', () => {
    feats.row(6, false)
    feats.tide()
    feats.reset()
    frame()
    expect(heard).toEqual([])
  })
})
const run = (sec: number) => {
  for (let i = 0; i < sec * 60; i++) frame()
}
describe('the Foreman', () => {
  it('takes the place of a combo knock after a freeze, never the sound of the last kill', () => {
    feats.foremanDown()
    feats.row(5, false)
    feats.worth(false)
    frame(true)
    expect(names()).toEqual(['foreman.down'])
    expect(heard[0].after).toBeGreaterThan(TIMES.hole + 0.1)
    run(1)
    feats.foremanDown()
    feats.row(6, false)
    feats.tide()
    feats.worth(true)
    frame(true)
    expect(names()).toEqual(['foreman.down', 'tide.held'])
  })
  it('clears an unplayed award at the next run', () => {
    feats.foremanDown()
    feats.reset()
    frame()
    expect(heard).toEqual([])
  })
  it('finishes the warning within the wind-up and leaves the threat bus free afterwards', () => {
    const warning = bake('foreman.rush', 0)
    expect(warning.channels[0].length / warning.rate).toBeLessThan(0.86)
    expect(CUES[warning.name].bus).toBe('dead')
    expect(CUES['foreman.down'].bus).toBe('self')
  })
})
describe('a tide that is held', () => {
  it('rings once, louder when the last kill was a moment, and softer after Dead Calm', () => {
    feats.tide()
    run(1)
    feats.worth(true)
    feats.tide()
    run(1)
    feats.calmed()
    feats.tide()
    run(1)
    expect(heard.map(h => [h.name, h.more])).toEqual([
      ['tide.held', 0],
      ['tide.held', 2],
      ['tide.held', -6],
    ])
  })
  it('rings after the hole, and not in it', () => {
    feats.worth(true)
    feats.tide()
    frame(true)
    expect(heard[0].after).toBeGreaterThan(TIMES.hole + 0.1)
  })
})
describe('what it is made of', () => {
  /** How strong a take is at this pitch. */
  const at = (x: Float32Array, rate: number, hz: number) => {
    let re = 0,
      im = 0
    const n = Math.min(x.length, (rate * 0.12) | 0)
    for (let i = 0; i < n; i++) {
      const v = x[i] * Math.sin((Math.PI * i) / n) ** 2,
        p = (2 * Math.PI * hz * i) / rate
      re += v * Math.cos(p)
      im += v * Math.sin(p)
    }
    return re * re + im * im
  }
  it('each knock is higher than the one before, by its strongest note, and never a pure one', () => {
    for (let k = 0; k < RUNGS.length; k++) {
      const {
          channels: [x],
          rate,
        } = bake(`combo.${k}`, 0),
        l = Array.from({ length: 236 }, (_, i) => 180 * 1.012 ** i).map(hz => [at(x, rate, hz), hz]),
        [top, hz] = l.reduce((a, b) => (b[0] > a[0] ? b : a))
      expect(hz / RUNGS[k], `combo.${k}`).toBeGreaterThan(0.95)
      expect(hz / RUNGS[k], `combo.${k}`).toBeLessThan(1.05)
      expect(
        Math.max(
          ...Array.from({ length: 13 }, (_, i) => 0.985 + i * 0.0025).map(j =>
            at(x, rate, RUNGS[k] * (k > 5 ? 2.76 : 2.41) * j),
          ),
        ) / top,
        `combo.${k}`,
      ).toBeGreaterThan(0.02)
    }
  })
  it('is softer than the mark of a kill, and what is higher is softer still', () => {
    for (let k = 0; k < 8; k++) {
      expect(CUES[`combo.${k}`].level).toBeLessThanOrEqual(CUES.kill.level - 5)
      if (k) expect(CUES[`combo.${k}`].level).toBeLessThan(CUES[`combo.${k - 1}`].level)
    }
  })
  it('belongs to the player, so that no slow motion turns it down in pitch', () => {
    for (const n in CUES) if (/^combo\./.test(n)) expect(CUES[n].bus, n).toBe('self')
    expect(CUES['tide.held'].bus).toBe('music')
  })
})
