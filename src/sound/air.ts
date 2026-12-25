// Everything that sounds without anybody doing it: sea, wind, rain, lamps, boiler, drips, steel, the buoy, the music. It
// also knows when to hold its breath: before a tide, and when only one of them is left.
import type { Ctx } from '../contract.ts'
import { clamp, lerp, type Rand } from './dsp.ts'
import type { Room } from './make/rooms.ts'
import { type Mixer, type Place } from './mixer.ts'

type Bed = 'sea' | 'wind' | 'rain' | 'lamps' | 'boiler' | 'frost'
const BEDS: Bed[] = ['sea', 'wind', 'rain', 'lamps', 'boiler', 'frost'], TUNES = ['music.under', 'music.near', 'music.tread', 'music.thin'] as const
/** Level 0..1 and dullness in Hz of each, room by room. */
const HERE: Record<Room, Record<Bed, [number, number]>> = {
  floor: { sea: [.5, 900], wind: [.5, 1500], rain: [.75, 6500], lamps: [1, 5000], boiler: [.1, 260], frost: [0, 500] },
  cold: { sea: [.22, 320], wind: [.16, 500], rain: [.16, 700], lamps: [.7, 5000], boiler: [.06, 200], frost: [1, 9000] },
  boiler: { sea: [.2, 380], wind: [.3, 900], rain: [.32, 2200], lamps: [.5, 4000], boiler: [1, 12000], frost: [0, 500] },
  slip: { sea: [1.15, 12000], wind: [1.1, 9000], rain: [1.1, 14000], lamps: [.35, 4000], boiler: [.06, 200], frost: [0, 500] },
}
interface Line { gain: GainNode; low: BiquadFilterNode; src: AudioBufferSourceNode | null; was: number; hz: number; base: number }

export class Air {
  private readonly lines = new Map<string, Line>(); private readonly due: Record<string, number> = { drip: 1, groan: 12, thunder: 25, buoy: 6, swash: 8 }
  private gust = .5; private gustTo = .5; private wait = 0; private lamp = 1; private lampTo = 1; private danger = 0
  /** 0 as usual .. 1 nearly silent. */
  hush = 0; hushTo = 0
  /** 0 clear .. 1 fog: everything outside is further away and has no edges. */
  fogTo = 0; private fog = 0
  readonly seaward: Place = { x: 0, y: 1, z: -1 }
  constructor(private readonly ctx: Ctx, private readonly mix: Mixer, private readonly rand: Rand) {
    for (const id of [...BEDS, ...TUNES]) { const gain = mix.ac.createGain(), low = mix.ac.createBiquadFilter(); gain.gain.value = 0; low.type = 'lowpass'; low.Q.value = .4; low.frequency.value = 3000; low.connect(gain).connect(mix.bus[id.startsWith('music') ? 'music' : 'place']); this.lines.set(id, { gain, low, src: null, was: -1, hz: 0, base: 0 }) }
  }
  /** The side the sea is on, from the windows of the start zone. */
  look() { const { windows, start } = this.ctx.world; let x = 0, z = 0; for (const w of windows) if (w.zone === start.zone) { x += w.outside.x - w.inside.x; z += w.outside.z - w.inside.z } const l = Math.hypot(x, z); if (l > .1) { this.seaward.x = x / l; this.seaward.z = z / l } }
  private set(id: string, level: number, hz: number, tau: number) {
    const l = this.lines.get(id)!, t = this.mix.now
    if (!l.src) { const k = this.mix.bank.get(id)?.[0]; if (!k || level <= .0005) return; const s = this.mix.ac.createBufferSource(); s.buffer = k.buffer; s.loop = true; s.connect(l.low); s.start(t, this.rand() * k.buffer.duration); l.src = s; l.base = k.gain; l.was = -1 }
    const v = level * l.base; if (Math.abs(v - l.was) > .0004 + l.was * .02) { l.was = v; l.gain.gain.setTargetAtTime(v, t, tau) } if (Math.abs(hz - l.hz) > l.hz * .04) { l.hz = hz; l.low.frequency.setTargetAtTime(hz, t, tau) }
  }
  /** Lamps go down with the water coming up. */
  dipLamps(to: number) { this.lampTo = to }
  private near(from: number, to: number, y: number): Place { const a = this.rand() * 6.283, r = lerp(from, to, this.rand()); return { x: this.mix.at.x + Math.cos(a) * r, y: this.mix.at.y + y, z: this.mix.at.z + Math.sin(a) * r } }
  private out(d: number): Place { const { x, z } = this.seaward, a = (this.rand() - .5) * .5; return { x: this.mix.at.x + (x * Math.cos(a) - z * Math.sin(a)) * d, y: 1, z: this.mix.at.z + (x * Math.sin(a) + z * Math.cos(a)) * d } }
  /** hurt is 0 well .. 1 nearly gone. alone when one of them is left. close 0..1 when one is near: the rain steps back, so that you hear it. still 0..1 when it is close and out of sight: all of it falls away. */
  frame(dt: number, o: { playing: boolean; room: Room; tide: boolean; danger: number; hurt: number; alone: boolean; close: number; still: number }) {
    this.hush += (this.hushTo - this.hush) * Math.min(1, dt * (this.hushTo > this.hush ? 2.2 : 5)); this.lamp += (this.lampTo - this.lamp) * Math.min(1, dt * 1.6); this.fog += (this.fogTo - this.fog) * Math.min(1, dt * .5); this.danger += (o.danger - this.danger) * Math.min(1, dt * (o.danger > this.danger ? .7 : .22))
    for (const k in this.due) this.due[k] -= dt
    if ((this.wait -= dt) > 0) return; this.wait = .12; if (this.rand() < .05) this.gustTo = this.rand(); this.gust += (this.gustTo - this.gust) * .05
    const { mix } = this, open = (1 - .94 * this.hush) * (o.alone ? .5 : 1) * (1 - .44 * o.close) * (1 - .8 * o.still), here = HERE[o.room]
    for (const id of BEDS) {
      let [v, hz] = here[id]; if (id === 'sea') v *= o.tide ? 1.35 : .85; if (id === 'wind') { v *= .35 + 1.1 * this.gust; hz *= .45 + .9 * this.gust } if (id === 'rain') v *= .75 + .4 * this.gust; if (id === 'lamps') v *= this.lamp * this.lamp; else if (id !== 'boiler' && id !== 'frost') { hz *= 1 - .65 * this.fog; v *= 1 - .3 * this.fog }
      this.set(id, v * open, hz, id === 'lamps' ? .05 : .4)
    }
    if (this.lines.get('lamps')!.src) this.lines.get('lamps')!.src!.playbackRate.setTargetAtTime(.72 + .28 * this.lamp, mix.now, .08)
    const d = this.danger, s = (a: number, b: number) => { const u = clamp((d - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) }, quiet = (1 - .9 * this.hush) * (1 - .85 * o.still)
    this.set('music.under', (o.playing ? .45 + .55 * s(.05, .6) : .4) * quiet, 420 + 900 * d, .8); this.set('music.near', o.playing ? s(.3, .85) * quiet : 0, 500 + 1500 * d, .8); this.set('music.tread', o.playing ? s(.55, .95) * quiet : 0, 900, .8); this.set('music.thin', o.playing ? o.hurt * o.hurt : 0, 6000, .5)
    if (this.hush > .25 || o.still > .5) return
    const due = (k: string, a: number, b: number) => { if (this.due[k] > 0) return false; this.due[k] = lerp(a, b, this.rand()); return true }
    if (due('drip', .5, o.room === 'boiler' ? 6 : 3.4)) mix.play('drip', this.near(2.5, 10, this.rand() * 1.5 - 1)); if (due('buoy', 17, 34)) mix.play('buoy', this.out(70), o.room === 'slip' ? 3 : -2, 1, 0, (o.room === 'slip' ? 4000 : 900) * (1 - .7 * this.fog))
    if (due('groan', 13, 38)) mix.play('groan', this.near(8, 18, 4), o.tide ? 2 : 0); if (due('thunder', 45, 110)) mix.play('thunder', this.out(90), 0, 1, 0, o.room === 'slip' ? 2200 : 500)
    if (o.playing && due('swash', o.tide ? 5 : 16, o.tide ? 12 : 30)) mix.play('swash', this.out(o.room === 'slip' ? 9 : 14), o.tide ? 3 : 0, 1, 0, o.room === 'slip' ? 9000 : 1100)
  }
  /** Stops the loops, for the end of the page's life or a test. */
  stop() { for (const l of this.lines.values()) { l.src?.stop(); l.src = null } }
}
