// The roller gate at the dock: each moment of its machine has its sound, and what runs between them stops with the machine.
import * as THREE from 'three'
import { expect, it } from 'vitest'
import type { Events } from '../../src/contract.ts'
import { bake } from '../../src/sound/bake.ts'
import { CUES } from '../../src/sound/cues.ts'
import { Gate } from '../../src/sound/gate.ts'
import { RUN } from '../../src/sound/make/gate.ts'
import type { Strip } from '../../src/sound/mixer.ts'

const at = new THREE.Vector3(3, 2, 1),
  all = ['contactor', 'motor', 'chain', 'free', 'slat', 'off', 'stop'] as const
function stand() {
  const heard: string[] = [],
    stopped: string[] = [],
    gate = new Gate(
      name => {
        expect(CUES[name], name).toBeDefined()
        heard.push(name)
        return { name } as Strip
      },
      s => {
        stopped.push(s.name)
        s.name = ''
      },
    )
  return {
    heard,
    stopped,
    gate,
    say: (what: Events['door:machine']['what'], door = 'dock') => gate.machine({ door, what, at }),
  }
}
it('every moment has a sound of its own, and motor and curtain stop with the switch', () => {
  const { heard, stopped, say } = stand()
  for (const what of all) {
    say(what)
    if (what === 'slat') expect(stopped).toEqual([])
  }
  expect(new Set(heard).size).toBe(9)
  expect(heard.at(-1)).toBe('gate.rest')
  expect(heard.indexOf('gate.shoes')).toBeGreaterThan(heard.indexOf('gate.off'))
  expect(heard[1]).toBe('gate.motor')
  expect(heard).toContain('gate.curtain')
  expect(stopped).toEqual(['gate.motor', 'gate.curtain'])
})
it('a machine that begins again, and one that is cut short, leave nothing running', () => {
  const { heard, stopped, say, gate } = stand()
  say('motor')
  say('free')
  say('motor')
  expect(stopped).toEqual(['gate.motor', 'gate.curtain'])
  say('free')
  gate.reset()
  expect(stopped).toHaveLength(4)
  say('off')
  expect(stopped).toHaveLength(4)
  expect(heard.filter(n => n === 'gate.motor')).toHaveLength(2)
})
it('a strip that somebody else has by now is left alone', () => {
  const strips: Strip[] = [],
    stopped: Strip[] = [],
    gate = new Gate(
      name => {
        const s = { name } as Strip
        strips.push(s)
        return s
      },
      s => stopped.push(s),
    )
  gate.machine({ door: 'dock', what: 'motor', at })
  strips[0].name = 'impact.metal'
  gate.machine({ door: 'dock', what: 'off', at })
  expect(stopped).toEqual([])
})
it('the hard hit comes at the moment of its event', () => {
  for (const what of ['contactor', 'chain', 'free', 'slat', 'off', 'shoes', 'rest'])
    for (let i = 0; i < CUES[`gate.${what}`].n; i++) {
      const {
          channels: [x],
          rate,
        } = bake(`gate.${what}`, i),
        w = Math.round(rate * 0.004)
      let sum = 0,
        most = 0,
        when = 0
      for (let k = 0; k < x.length; k++) {
        sum += x[k] ** 2 - (k >= w ? x[k - w] ** 2 : 0)
        if (sum > most) {
          most = sum
          when = k / rate
        }
      }
      expect(when, `${what} ${i}`).toBeLessThan(0.05)
    }
})
it('motor and curtain last as long as the longest run, and one hears the slats go by', () => {
  for (const what of ['motor', 'curtain']) {
    const {
      channels: [x],
      rate,
    } = bake(`gate.${what}`, 0)
    expect(x.length / rate).toBeGreaterThan(RUN - 0.4)
  }
  const {
      channels: [x],
      rate,
    } = bake('gate.curtain', 0),
    w = Math.round(rate * 0.01),
    e = Array.from({ length: Math.floor(x.length / w) }, (_, k) =>
      Math.sqrt(x.slice(k * w, k * w + w).reduce((s, v) => s + v * v, 0)),
    )
  const knocks = (from: number, to: number) => {
    let n = 0
    for (let k = from * 100; k < to * 100; k++) if (e[k] > e[k - 2] * 1.6 && e[k] >= e[k - 1] && e[k] > e[k + 1]) n++
    return n / (to - from)
  }
  expect(knocks(0.4, 1.5)).toBeGreaterThan(7)
  expect(knocks(0.4, 1.5)).toBeLessThan(15)
  expect(knocks(2, 3.5)).toBeGreaterThan(knocks(0.4, 1.5))
  expect(knocks(1.65, 1.77), 'one hangs').toBeLessThan(knocks(0.4, 1.5))
})
it('the motor stalls against the stuck curtain, and half so when a slat hangs', () => {
  const {
      channels: [x],
      rate,
    } = bake('gate.motor', 0),
    full = (at: number) => {
      let a = 0,
        b = 0
      const from = Math.round((at - 0.04) * rate),
        n = Math.round(0.08 * rate)
      for (const f of [1216, 1226, 1236, 1246, 1256]) {
        let c = 0,
          s = 0
        for (let k = 0; k < n; k++) {
          const u = (2 * Math.PI * f * k) / rate,
            h = Math.sin((Math.PI * k) / n) ** 2
          c += x[from + k] * h * Math.cos(u)
          s += x[from + k] * h * Math.sin(u)
        }
        a += c * c + s * s
      }
      for (let k = 0; k < n; k++) b += x[from + k] ** 2
      return a / b
    }
  for (const [slow, fast] of [
    [0.56, 1.5],
    [2.38, 1.5],
    [2.38, 3],
  ])
    expect(full(slow), `${slow} s`).toBeLessThan(full(fast) * 0.5)
})
