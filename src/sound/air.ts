import type { Ctx } from '../contract.ts'
import { clamp, lerp, type Rand } from './dsp.ts'
import { ROOM_IDS, type Room } from './make/rooms.ts'
import { type Mixer, type Place } from './mixer.ts'

type Bed = 'sea' | 'wind' | 'rain' | 'roof' | 'lamps' | 'boiler' | 'frost'

const BEDS: Bed[] = ['sea', 'wind', 'rain', 'roof', 'lamps', 'boiler', 'frost'],
  TUNES = [
    'music.under',
    'music.near',
    'music.tread',
    'music.climb',
    'music.quick',
    'music.strain',
    'music.thin',
  ] as const

export const HERE: Record<Room, Record<Bed, [number, number]>> = {
  floor: {
    sea: [0.4, 700],
    wind: [0.45, 1300],
    rain: [0.4, 5200],
    roof: [0.45, 4200],
    lamps: [1, 5000],
    boiler: [0.08, 240],
    frost: [0, 500],
  },
  cold: {
    sea: [0.12, 240],
    wind: [0.08, 350],
    rain: [0.07, 500],
    roof: [0.05, 400],
    lamps: [0.7, 5000],
    boiler: [0.05, 200],
    frost: [1.15, 9000],
  },
  boiler: {
    sea: [0.12, 300],
    wind: [0.14, 600],
    rain: [0.1, 1300],
    roof: [0.16, 900],
    lamps: [0.5, 4000],
    boiler: [1.15, 6500],
    frost: [0, 500],
  },
  slip: {
    sea: [1.15, 12000],
    wind: [1.1, 9000],
    rain: [1.1, 20000],
    roof: [0, 500],
    lamps: [0.35, 4000],
    boiler: [0.06, 200],
    frost: [0, 500],
  },
}

export const OUTSIDE: Record<Bed, [number, number]> = {
  sea: [2.5, 14000],
  wind: [2.6, 9000],
  rain: [1.5, 16000],
  roof: [0, 500],
  lamps: [0, 500],
  boiler: [0, 200],
  frost: [0, 500],
}

export const HOME: Record<Room, [name: string, from: number, to: number, far: number, up: number][]> = {
  floor: [
    ['hooks', 9, 24, 6, 2.5],
    ['flap', 13, 34, 9, 4],
    ['drip', 0.5, 3.4, 5, 0],
  ],
  cold: [
    ['ice', 7, 22, 6, 0.5],
    ['sway', 6, 17, 5, 0.8],
  ],
  boiler: [
    ['valve', 11, 28, 7, 1],
    ['pipe', 9, 25, 7, 2],
    ['sizzle', 2.5, 9, 4, 1],
  ],
  slip: [
    ['rope', 6, 16, 6, -0.5],
    ['halyard', 10, 26, 11, 3],
    ['lap', 2.5, 6.5, 4, -1.5],
  ],
}

const CLOSE = 0.7

const CALM = 25

interface Line {
  gain: GainNode
  low: BiquadFilterNode
  src: AudioBufferSourceNode | null
  was: number
  hz: number
  base: number
}

export interface Around {
  playing: boolean
  room: Room
  tide: boolean
  climb: number
  danger: number
  hurt: number
  alone: boolean
  close: number
  still: number
  storm: number
  dark: number
  quick: boolean
}

export class Air {
  private readonly lines = new Map<string, Line>()
  private readonly due: Record<string, number> = { groan: 12, thunder: CALM, buoy: 6, swash: 8 }
  private readonly mine = ROOM_IDS.map(id => HOME[id].map(([, from]) => from * 0.4))
  private climb = 0
  private gust = 0.5
  private gustTo = 0.5
  private wait = 0
  private lamp = 1
  private lampTo = 1
  private danger = 0
  hush = 0
  hushTo = 0
  fogTo = 0
  private fog = 0
  private roll = -1
  private by = 0
  readonly seaward: Place = { x: 0, y: 1, z: -1 }
  private readonly ctx: Ctx
  private readonly mix: Mixer
  private readonly rand: Rand

  constructor(ctx: Ctx, mix: Mixer, rand: Rand) {
    this.ctx = ctx
    this.mix = mix
    this.rand = rand
    for (const id of [...BEDS, ...TUNES]) {
      const gain = mix.ac.createGain(),
        low = mix.ac.createBiquadFilter()
      gain.gain.value = 0
      low.type = 'lowpass'
      low.Q.value = 0.4
      low.frequency.value = 3000
      low.connect(gain).connect(mix.bus[id.startsWith('music') ? 'music' : 'place'])
      this.lines.set(id, { gain, low, src: null, was: -1, hz: 0, base: 0 })
    }
  }

  look(): void {
    const { windows, start } = this.ctx.world
    let x = 0,
      z = 0
    for (const w of windows)
      if (w.zone === start.zone) {
        x += w.outside.x - w.inside.x
        z += w.outside.z - w.inside.z
      }
    const l = Math.hypot(x, z)
    if (l > 0.1) {
      this.seaward.x = x / l
      this.seaward.z = z / l
    }
  }

  private set(id: string, level: number, hz: number, tau: number) {
    const l = this.lines.get(id)!,
      t = this.mix.now
    if (!l.src) {
      const k = this.mix.bank.get(id)?.[0]
      if (!k || level <= 0.0005) return
      const s = this.mix.ac.createBufferSource()
      s.buffer = k.buffer
      s.loop = true
      s.playbackRate.value = id.startsWith('music') ? 1 : this.mix.slow
      s.connect(l.low)
      s.start(t, this.rand() * k.buffer.duration)
      l.src = s
      l.base = k.gain
      l.was = -1
    }
    const v = level * l.base
    if (Math.abs(v - l.was) > 0.0004 + l.was * 0.02) {
      l.was = v
      l.gain.gain.setTargetAtTime(v, t, tau)
    }
    if (Math.abs(hz - l.hz) > l.hz * 0.04) {
      l.hz = hz
      l.low.frequency.setTargetAtTime(hz, t, tau)
    }
  }

  dipLamps(to: number): void {
    this.lampTo = to
  }

  private near(from: number, to: number, y: number): Place {
    const a = this.rand() * 6.283,
      r = lerp(from, to, this.rand())
    return { x: this.mix.at.x + Math.cos(a) * r, y: this.mix.at.y + y, z: this.mix.at.z + Math.sin(a) * r }
  }

  out(d: number): Place {
    const { x, z } = this.seaward,
      a = (this.rand() - 0.5) * 0.5
    return {
      x: this.mix.at.x + (x * Math.cos(a) - z * Math.sin(a)) * d,
      y: 1,
      z: this.mix.at.z + (x * Math.sin(a) + z * Math.cos(a)) * d,
    }
  }

  strike(late: number): void {
    if (this.due.thunder > 0 || this.roll >= 0) return
    this.by = this.rand()
    this.roll = late + lerp(3.8, 0.9, this.by)
  }

  forget(): void {
    this.roll = -1
    this.due.thunder = CALM
  }

  frame(dt: number, o: Around): void {
    this.hush += (this.hushTo - this.hush) * Math.min(1, dt * (this.hushTo > this.hush ? 2.2 : 5))
    this.lamp += (this.lampTo - this.lamp) * Math.min(1, dt * 1.6)
    this.fog += (this.fogTo - this.fog) * Math.min(1, dt * 0.5)
    this.danger += (o.danger - this.danger) * Math.min(1, dt * (o.danger > this.danger ? 0.7 : 0.22))
    this.climb += (o.climb - this.climb) * Math.min(1, dt * (o.climb > this.climb ? 0.25 : 0.9))
    const own = HOME[o.room],
      mine = this.mine[ROOM_IDS.indexOf(o.room)]

    const held = this.hush > 0.25 || o.still > 0.5 || o.storm > 0 || o.dark > 0
    if (this.roll >= 0 && (this.roll -= dt) < 0 && !held) this.thunder(this.by, o.room)
    if (!held) {
      for (const k in this.due) this.due[k] -= dt
      if (!o.tide) for (let i = 0; i < mine.length; i++) mine[i] -= dt
    }
    if ((this.wait -= dt) > 0 && !o.quick) return
    this.wait = 0.12
    if (this.rand() < 0.05) this.gustTo = this.rand()
    this.gust += (this.gustTo - this.gust) * 0.05
    const { mix } = this,
      open = (1 - 0.94 * this.hush) * (o.alone ? 0.5 : 1) * (1 - 0.44 * o.close) * (1 - 0.8 * o.still),
      here = HERE[o.room]
    for (const id of BEDS) {
      const far = id === 'lamps' ? o.dark : o.storm
      let v = lerp(here[id][0], OUTSIDE[id][0], far),
        hz = here[id][1] * (OUTSIDE[id][1] / here[id][1]) ** far
      if (id === 'sea') v *= o.tide ? 1.35 : 0.85
      if (id === 'wind') {
        v *= 0.35 + 1.1 * this.gust
        hz *= 0.45 + 0.9 * this.gust
      }
      if (id === 'rain' || id === 'roof') v *= 0.75 + 0.4 * this.gust
      if (id === 'lamps') v *= this.lamp * this.lamp
      else if (id !== 'boiler' && id !== 'frost') {
        hz *= 1 - 0.65 * this.fog
        v *= 1 - 0.3 * this.fog
      }
      this.set(id, v * open, hz, id === 'lamps' ? 0.05 : o.quick ? 0.07 : 0.4)
    }
    if (this.lines.get('lamps')!.src)
      this.lines.get('lamps')!.src!.playbackRate.setTargetAtTime((0.72 + 0.28 * this.lamp) * mix.slow, mix.now, 0.08)
    const d = this.danger,
      s = (a: number, b: number) => {
        const u = clamp((d - a) / (b - a), 0, 1)
        return u * u * (3 - 2 * u)
      },
      quiet = (1 - 0.9 * this.hush) * (1 - 0.85 * o.still)

    const on = o.playing && o.tide ? quiet : 0,
      most = o.alone ? 0 : on,
      c = this.climb,
      rise = (a: number, b: number) => {
        const u = clamp((c - a) / (b - a), 0, 1)
        return u * u * (3 - 2 * u)
      },
      slow = o.playing ? 0.9 : 0.8
    this.set('music.under', o.playing ? (0.45 + 0.55 * s(0.05, 0.6)) * most : 0.4 * quiet, 420 + 900 * d, slow)
    this.set('music.near', s(0.3, 0.85) * most, 500 + 1500 * d, slow)
    this.set('music.tread', s(0.55, 0.95) * most, 900, slow)
    this.set('music.thin', most ? o.hurt * o.hurt : 0, 6000, 0.5)
    this.set('music.climb', rise(0.08, 0.45) * (1 - 0.75 * rise(0.55, 0.85)) * most, 260 + 900 * c, slow)
    this.set('music.quick', rise(0.5, 0.95) * most, 300 + 1100 * c, slow)
    this.set('music.strain', rise(0.6, 1) * on, 500 + 1600 * c, slow)
    if (held) return
    const due = (k: string, a: number, b: number) => {
      if (this.due[k] > 0) return false
      this.due[k] = lerp(a, b, this.rand())
      return true
    }
    for (let i = 0; i < own.length; i++)
      if (mine[i] <= 0 && !o.tide) {
        const [name, from, to, far, up] = own[i]
        mine[i] = lerp(from, to, this.rand())
        mix.play(
          name,
          this.near(far * 0.5, far * 1.5, up + this.rand() - 0.5),
          name === 'flap' || name === 'halyard' ? 6 * this.gust - 4 : 0,
        )
      }
    if (due('buoy', 17, 34))
      mix.play(
        'buoy',
        this.out(70),
        o.room === 'slip' ? 3 : -2,
        1,
        0,
        (o.room === 'slip' ? 4000 : 900) * (1 - 0.7 * this.fog),
      )
    if (due('groan', 13, 38) && o.room !== 'cold' && o.room !== 'slip')
      mix.play('groan', this.near(8, 18, 4), o.tide ? 2 : 0)
    if (!o.playing && due('thunder', 45, 110)) this.thunder(0.3, o.room)
    if (o.playing && due('swash', o.tide ? 5 : 16, o.tide ? 12 : 30))
      mix.play('swash', this.out(o.room === 'slip' ? 9 : 14), o.tide ? 3 : 0, 1, 0, o.room === 'slip' ? 9000 : 1100)
  }

  private thunder(by: number, room: Room) {
    this.due.thunder = lerp(CALM, 70, this.rand())
    this.mix.play(
      by > CLOSE ? 'clap' : 'thunder',
      this.out(lerp(130, 45, by)),
      lerp(-2, 2, by),
      1,
      0,
      (room === 'slip' ? 2200 : 500) * lerp(0.7, 1.8, by),
    )
  }

  tape(k: number, tau: number): void {
    for (const id of BEDS)
      this.lines
        .get(id)!
        .src?.playbackRate.setTargetAtTime(id === 'lamps' ? (0.72 + 0.28 * this.lamp) * k : k, this.mix.now, tau)
  }

  stop(): void {
    for (const l of this.lines.values()) {
      l.src?.stop()
      l.src = null
    }
  }
}
