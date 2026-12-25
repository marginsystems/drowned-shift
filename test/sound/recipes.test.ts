// Every sound of the game, made here in node: sound numbers, clean ends, the same each time, and apart from each other.
import { describe, expect, it } from 'vitest'
import { bake, order, type Baked } from '../../src/sound/bake.ts'
import { CUES, STAGES } from '../../src/sound/cues.ts'
import { Dsp } from '../../src/sound/dsp.ts'
import { GUN_IDS } from '../../src/sound/make/guns.ts'
import { loudest, truePeak, weigh } from '../../src/sound/measure.ts'

const all = order().map(([name, i]) => bake(name, i)), of = (name: string) => all.filter(b => b.name === name)
/** Where the weight of a sound lies, in Hz, from how much is left above each octave. */
function centre(b: Baked): number { const x = weigh(b.channels[0], b.rate); let a = 0, d = 0; for (let i = 1; i < x.length; i++) { a += x[i] * x[i]; d += (x[i] - x[i - 1]) ** 2 } return Math.sqrt(d / a) * b.rate / (2 * Math.PI) }
const mean = (name: string, f: (b: Baked) => number) => of(name).reduce((s, b) => s + f(b), 0) / of(name).length

describe('every sound', () => {
  it('is made of numbers, and is not silence', () => { for (const b of all) for (const c of b.channels) { let peak = 0; for (const v of c) { if (!Number.isFinite(v)) throw new Error(`${b.name} ${b.i} has ${v}`); peak = Math.max(peak, Math.abs(v)) } expect(peak, b.name).toBeGreaterThan(.001) } })
  it('starts and ends at nothing, so that it cannot click', () => {
    for (const b of all) { if (CUES[b.name].loop) continue; for (const c of b.channels) { let peak = 0; for (const v of c) peak = Math.max(peak, Math.abs(v)); expect(Math.abs(c[0]) / peak, `${b.name} ${b.i} starts`).toBeLessThan(.02); expect(Math.abs(c[c.length - 1]) / peak, `${b.name} ${b.i} ends`).toBeLessThan(.002) } }
  })
  it('goes round without a seam, if it goes round', () => {
    for (const b of all) { if (!CUES[b.name].loop || b.name.startsWith('room.')) continue; for (const c of b.channels) { const n = c.length, step = (i: number) => Math.abs(c[(i + 1) % n] - c[i]); let near = 0; for (let k = 0; k < 200; k++) near = Math.max(near, step(k), step(n - 2 - k)); expect(step(n - 1), `${b.name} ${b.i}`).toBeLessThanOrEqual(near * 1.05) } }
  })
  it('comes out at the loudness the table asks for', () => { for (const b of all) { const cue = CUES[b.name]; if (b.name.startsWith('room.')) continue; const x = b.channels.map(c => c.map(v => v * b.gain)); expect(loudest(x, b.rate, cue.loop ? 1 : .2), b.name).toBeCloseTo(cue.level, 1); expect(truePeak(x[0]), `${b.name} ${b.i}`).toBeLessThan(7.5) } })
  it('is the same again from the same seed, and another from another', () => { for (const name of ['crack.lmg', 'voice.idle', 'board.break']) { expect(bake(name, 1).channels[0]).toEqual(of(name)[1].channels[0]); expect(bake(name, 0).channels[0].slice(0, 400)).not.toEqual(of(name)[1].channels[0].slice(0, 400)) } })
})
describe('a room', () => {
  it('does not boom on a note that the horn or the music holds', () => {
    for (const id of ['floor', 'cold', 'boiler', 'slip']) for (const x of of(`room.${id}`)[0].channels) for (const hz of [73.4, 87.3, 110, 116.5, 130.8, 146.8, 155.6, 220, 233.1]) {
      let re = 0, im = 0; const w = 2 * Math.PI * hz / CUES[`room.${id}`].rate; for (let i = 0; i < x.length; i++) { re += x[i] * Math.cos(w * i); im += x[i] * Math.sin(w * i) } expect(10 * Math.log10(re * re + im * im), `${id} at ${hz} Hz`).toBeLessThan(16)
    }
  })
})
describe('told apart with closed eyes', () => {
  it('no two guns have the same body and crack', () => {
    const ids = ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare'], at = ids.map(id => [Math.log2(mean(`body.${id}`, centre)), Math.log2(mean(`crack.${id}`, centre)), Math.log2(mean(`body.${id}`, b => b.channels[0].length / b.rate))])
    for (let i = 0; i < ids.length; i++) for (let k = 0; k < i; k++) expect(Math.hypot(...at[i].map((v, n) => v - at[k][n])), `${ids[i]} and ${ids[k]}`).toBeGreaterThan(.3)
  })
  // The whole shot as it is played, all layers at their level. Pump and lever are worked by hand, later.
  const APART = .9, RATE = 48000, d = new Dsp(RATE, () => 0), sum = (x: Float32Array) => { let s = 0; for (const v of x) s += v * v; return s }, dB = (v: number) => 10 * Math.log10(v)
  const shot = (id: string, k: number) => { const x = new Float32Array(RATE * 1.8); for (const l of id === 'pump' || id === 'lever' ? ['crack', 'body', 'thump'] : ['crack', 'body', 'thump', 'action']) { const list = of(`${l}.${id}`), b = list[k % list.length]; b.channels[0].forEach((v, i) => { x[i] += v * b.gain }) } return weigh(x, RATE) }
  const below = (x: Float32Array, hz: number) => dB(sum(d.low(d.low(new Float32Array(x), hz), hz)) / sum(x)), above = (x: Float32Array, hz: number) => dB(sum(d.high(d.high(new Float32Array(x), hz), hz)) / sum(x))
  it('a shot has weight, the heavy guns most of all', () => {
    const low = Object.fromEntries(GUN_IDS.map(id => [id, [0, 1, 2].reduce((s, k) => s + below(shot(id, k), 200) / 3, 0)])); console.info('under 200 Hz: ' + GUN_IDS.map(id => `${id} ${low[id].toFixed(1)} dB`).join(', '))
    // The submachine gun is light on purpose: seventy milliseconds apart, a low layer would cover the feet of the drowned.
    for (const id of GUN_IDS) expect(low[id], id).toBeGreaterThan(id === 'smg' ? -14 : -10); for (const id of ['pump', 'lever', 'lmg']) expect(low[id], id).toBeGreaterThan(-5.5); expect(low.smg).toBeLessThan(low.lmg - 3); expect(low.sidearm).toBeLessThan(low.pump - 3)
  })
  it('the eight whole shots are apart in weight, brightness, length and bite', () => {
    const at = GUN_IDS.map(id => [0, 1, 2].map(k => { const x = shot(id, k), all = sum(x); let part = 0, n = 0; while (part < .9 * all) part += x[n++] ** 2; return [below(x, 200) / 3, above(x, 2000) / 3, Math.log2(n), dB(sum(x.slice(0, RATE * .01)) / all) / 3] }).reduce((a, b) => a.map((v, i) => v + b[i] / 3), [0, 0, 0, 0]))
    const pairs = at.flatMap((a, i) => at.slice(0, i).map((b, k): [string, number] => [`${GUN_IDS[i]} and ${GUN_IDS[k]}`, Math.hypot(...a.map((v, n) => v - b[n]))])).sort((a, b) => a[1] - b[1]); console.info(pairs.slice(0, 4).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(', '))
    for (const [name, far] of pairs) expect(far, name).toBeGreaterThan(APART)
  })
  it('two whole shots of one gun are not copies', () => {
    for (const id of GUN_IDS) { const list = [0, 1, 2, 3].map(k => shot(id, k)); for (let i = 0; i < 4; i++) for (let k = 0; k < i; k++) { let ab = 0; list[i].forEach((v, n) => { ab += v * list[k][n] }); expect(ab / Math.sqrt(sum(list[i]) * sum(list[k])), `${id} ${k} and ${i}`).toBeLessThan(.6) } }
  })
  it('the action is heard after the shot, and is made of other steel in each gun', () => {
    for (const id of ['sidearm', 'carbine', 'smg', 'lmg', 'harpoon']) for (const b of of(`action.${id}`)) { const x = b.channels[0], all = sum(x); let part = 0, n = 0; while (part < .05 * all) part += x[n++] ** 2; expect(n / b.rate, b.name).toBeGreaterThan(.02) }
    const list = ['sidearm', 'carbine', 'smg', 'lmg', 'harpoon'].map(id => Math.log2(mean(`action.${id}`, centre))); for (let i = 0; i < list.length; i++) for (let k = 0; k < i; k++) expect(Math.abs(list[i] - list[k]), `${i} and ${k}`).toBeGreaterThan(.05)
  })
  it('a kill is felt below 130 Hz, bone is heard above 1800 Hz, and flesh is neither', () => {
    const part = (b: Baked, side: 'low' | 'high', hz: number) => { const d = new Dsp(b.rate, () => 0), sum = (x: Float32Array) => x.reduce((s, v) => s + v * v, 0), x = b.channels[0].slice(); return sum(d[side](d[side](x.slice(), hz), hz)) / sum(x) }
    const low = (n: string) => mean(n, b => part(b, 'low', 130)), high = (n: string) => mean(n, b => part(b, 'high', 1800)); console.info(['kill', 'flesh', 'head'].map(n => `${n}: ${low(n).toFixed(3)} low, ${high(n).toFixed(3)} high`).join('; '))
    expect(low('kill')).toBeGreaterThan(.5); expect(low('kill') / low('flesh')).toBeGreaterThan(2.5); expect(high('head') / high('flesh')).toBeGreaterThan(3); expect(high('head') / high('kill')).toBeGreaterThan(6)
  })
})
describe('many of a kind', () => {
  const dots = (a: Float32Array, b: Float32Array) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i] } return Math.abs(ab / Math.sqrt(aa * bb)) }
  it('no stage of a reload is the same for two guns', () => {
    for (const stage of STAGES) { const at = GUN_IDS.map(id => of(`${stage}.${id}`)[0]); for (let i = 0; i < at.length; i++) for (let k = 0; k < i; k++) { const a = at[i], b = at[k]; expect(dots(a.channels[0], b.channels[0]), `${a.name} and ${b.name}`).toBeLessThan(.75) } }
  })
  it('takes of one sound are not copies', () => { for (const name of Object.keys(CUES)) { const l = of(name); for (let i = 0; i < l.length; i++) for (let k = 0; k < i; k++) expect(dots(l[i].channels[0], l[k].channels[0]), `${name} ${k} and ${i}`).toBeLessThan(.96) } })
})
