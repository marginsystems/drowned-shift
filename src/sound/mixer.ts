import type { Bank, Take } from './bank.ts'
import { CUES, type BusId, type Cue } from './cues.ts'
import { clamp, type Rand } from './dsp.ts'
import type { Room } from './make/rooms.ts'
import { ROOM_IDS } from './make/rooms.ts'

const BUSES: readonly BusId[] = ['gun', 'mark', 'dead', 'world', 'place', 'music', 'self']

export interface Place {
  x: number
  y: number
  z: number
}

export const db = (v: number): number => Math.pow(10, v / 20)

const fade = (cue: Cue, d: number): number => -20 * Math.log10(1 + (cue.fall * Math.max(0, d - cue.near)) / cue.near)

const OPEN = 21000,
  SPOTS = 26,
  FLATS = 18,
  SPARE = 8,
  QUIET = -64

export interface Strip {
  readonly gain: GainNode
  readonly low: BiquadFilterNode
  readonly pan: PannerNode | null
  readonly send: GainNode
  bus: BusId | null
  src: AudioBufferSourceNode | null
  name: string
  kin: string
  loud: number
  from: number
  until: number
  starts: number
  pitch: number
}

export type PlayAt = (name: string, at: Place, more?: number, rate?: number, delay?: number) => Strip | null

const mine = (id: BusId | null) => id === 'self' || id === 'music'

export function put(p: PannerNode, x: number, y: number, z: number): void {
  p.positionX.value = x
  p.positionY.value = y
  p.positionZ.value = z
}

function ceiling(top: number, knee = 0.5, n = 4097): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n),
    room = top - knee
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1,
      a = Math.abs(x)
    c[i] = Math.sign(x) * (a <= knee ? a : knee + room * Math.tanh((a - knee) / room))
  }
  return c
}

interface Hall {
  gain: GainNode
  conv: ConvolverNode
  on: boolean
  off: number
}

export class Mixer {
  readonly bus = {} as Record<BusId, GainNode>
  private readonly dip = {} as Record<BusId, GainNode>
  readonly hole: GainNode
  readonly outer: GainNode
  readonly ear: BiquadFilterNode
  readonly gate: GainNode
  readonly out: GainNode
  readonly room: GainNode
  private readonly halls = new Map<Room, Hall>()
  private hall: Room | null = null
  private readonly spots: Strip[] = []
  private readonly flats: Strip[] = []
  private readonly last = new Map<string, { t: number; i: number }>()
  readonly at: Place = { x: 0, y: 0, z: 0 }
  slow = 1
  played = 0
  dropped = 0
  readonly ac: BaseAudioContext
  readonly bank: Bank
  private readonly rand: Rand

  constructor(ac: BaseAudioContext, bank: Bank, rand: Rand) {
    this.ac = ac
    this.bank = bank
    this.rand = rand
    const g = (v = 1) => {
      const n = ac.createGain()
      n.gain.value = v
      return n
    }
    this.outer = g()
    this.gate = g(0)
    this.hole = g()
    this.out = g(0)
    this.room = g()
    this.ear = ac.createBiquadFilter()
    this.ear.type = 'lowpass'
    this.ear.frequency.value = OPEN
    this.ear.Q.value = 0.5
    for (const id of BUSES) {
      this.bus[id] = g()
      this.dip[id] = g()
      this.bus[id].connect(this.dip[id]).connect(id === 'self' || id === 'music' ? this.gate : this.outer)
    }
    this.outer.connect(this.ear).connect(this.gate)

    const lim = ac.createDynamicsCompressor()
    lim.threshold.value = -11
    lim.knee.value = 8
    lim.ratio.value = 20
    lim.attack.value = 0.001
    lim.release.value = 0.14

    const pre = g(PRE),
      top = ac.createWaveShaper()
    top.curve = ceiling(0.7, 0.44)
    top.oversample = '4x'
    this.gate.connect(this.hole).connect(pre).connect(lim).connect(top).connect(this.out).connect(ac.destination)
    for (let i = 0; i < SPOTS + SPARE; i++) this.spots.push(this.strip(true))
    for (let i = 0; i < FLATS + SPARE; i++) this.flats.push(this.strip(false))
  }

  private strip(placed: boolean): Strip {
    const { ac } = this,
      gain = ac.createGain(),
      low = ac.createBiquadFilter(),
      send = ac.createGain()
    gain.gain.value = 0
    low.type = 'lowpass'
    low.frequency.value = OPEN
    low.Q.value = 0.4
    send.gain.value = 0
    let pan: PannerNode | null = null
    if (placed) {
      pan = ac.createPanner()
      pan.panningModel = 'equalpower'
      pan.distanceModel = 'inverse'
      pan.maxDistance = 400
    }
    gain.connect(low).connect(send).connect(this.room)
    if (pan) low.connect(pan)
    return {
      gain,
      low,
      pan,
      send,
      bus: null,
      src: null,
      name: '',
      kin: '',
      loud: -999,
      from: 0,
      until: 0,
      starts: 0,
      pitch: 0,
    }
  }

  get now(): number {
    return this.ac.currentTime
  }

  setRoom(id: Room): void {
    if (id === this.hall || !this.build(id)) return
    const t = this.now,
      h = this.halls.get(id)!
    if (!h.on) {
      this.room.connect(h.gain)
      h.conv.connect(this.outer)
      h.on = true
    }
    h.gain.gain.cancelScheduledValues(t)
    h.gain.gain.setTargetAtTime(1, t, this.hall ? 0.12 : 0.005)
    h.off = 0
    const old = this.hall && this.halls.get(this.hall)
    if (old) {
      old.gain.gain.cancelScheduledValues(t)
      old.gain.gain.setTargetAtTime(0, t, 0.12)
      old.off = t + 3
    }
    this.hall = id
  }

  private build(id: Room): boolean {
    if (this.halls.has(id)) return true
    const take = this.bank.get(`room.${id}`)?.[0]
    if (!take) return false
    const conv = this.ac.createConvolver(),
      gain = this.ac.createGain()
    gain.gain.value = 0
    conv.normalize = false
    conv.buffer = this.atCardRate(take.buffer)
    gain.connect(conv)
    this.halls.set(id, { gain, conv, on: false, off: 0 })
    return true
  }

  private atCardRate(b: AudioBuffer): AudioBuffer {
    const to = this.ac.sampleRate,
      k = b.sampleRate / to
    if (k === 1) return b
    const out = this.ac.createBuffer(b.numberOfChannels, Math.ceil(b.length / k), to),
      level = Math.sqrt(k)
    for (let c = 0; c < b.numberOfChannels; c++) {
      const x = b.getChannelData(c),
        y = out.getChannelData(c)
      for (let i = 0; i < y.length; i++) {
        const at = i * k,
          j = Math.floor(at),
          u = at - j
        y[i] = ((x[j] ?? 0) * (1 - u) + (x[j + 1] ?? 0) * u) * level
      }
    }
    return out
  }

  tidy(): void {
    if (this.halls.size < ROOM_IDS.length) for (const id of ROOM_IDS) if (!this.halls.has(id) && this.build(id)) break
    for (const id of ROOM_IDS) {
      const h = this.halls.get(id)
      if (h && h.on && h.off && this.now > h.off) {
        this.room.disconnect(h.gain)
        h.conv.disconnect()
        h.on = false
        h.off = 0
      }
    }
  }

  distance(p: Place): number {
    return Math.hypot(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z)
  }

  take(name: string): Take | null {
    const list = this.bank.get(name)
    if (!list?.length) return null
    let l = this.last.get(name)
    if (!l) this.last.set(name, (l = { t: -99, i: -1 }))
    l.i =
      list.length < 2
        ? 0
        : l.i < 0
          ? Math.floor(this.rand() * list.length)
          : (l.i + 1 + Math.floor(this.rand() * (list.length - 1))) % list.length
    return list[l.i]
  }

  soon(name: string, gap: number): boolean {
    const l = this.last.get(name),
      t = this.now
    if (!l) {
      this.last.set(name, { t, i: -1 })
      return false
    }
    if (t - l.t < gap) return true
    l.t = t
    return false
  }

  vary(cue: Cue): number {
    return (this.rand() * 2 - 1) * cue.vary
  }

  bend(cue: Cue): number {
    return 1 + (this.rand() * 2 - 1) * cue.bend
  }

  tape(k: number, tau: number): void {
    const was = this.slow
    if (k === was) return
    this.slow = k
    for (const s of this.spots) this.turn(s, was, k, tau)
    for (const s of this.flats) this.turn(s, was, k, tau)
  }

  private turn(s: Strip, was: number, k: number, tau: number) {
    const t = this.now
    if (!s.src || !s.pitch || !s.name || s.until <= t || mine(s.bus)) return
    s.src.playbackRate.setTargetAtTime(s.pitch * k, t, tau)
    if (s.until < Infinity) s.until = this.later(Math.max(t, s.starts), s.until, was, k, tau)
  }

  later(t: number, until: number, was: number, k: number, tau: number): number {
    return t + ((until - t) * was) / k + tau * Math.max(0, 1 - was / k)
  }

  play(name: string, at: Place | null = null, more = 0, rate = 1, delay = 0, cut = OPEN): Strip | null {
    const cue = CUES[name]
    if (!cue || !this.bank.get(name)) return null
    const t = this.now,
      loud = cue.level + more + (at ? fade(cue, this.distance(at)) : 0)
    if (loud < QUIET || t - (this.last.get(name)?.t ?? -99) < cue.gap) {
      this.dropped++
      return null
    }
    const s = this.lend(at ? this.spots : this.flats, at ? SPOTS : FLATS, cue, loud, t)
    if (!s) {
      this.dropped++
      return null
    }
    const take = this.take(name)!
    this.last.get(name)!.t = t
    const k = mine(cue.bus) ? 1 : this.slow,
      when = t + delay / k,
      src = this.ac.createBufferSource(),
      pitch = this.bend(cue) * rate
    if (s.bus !== cue.bus) {
      const tail = s.pan ?? s.low
      if (s.pan) s.pan.disconnect()
      else {
        s.low.disconnect()
        s.low.connect(s.send)
      }
      tail.connect(this.bus[cue.bus])
      s.bus = cue.bus
    }
    s.gain.gain.cancelScheduledValues(t)
    s.gain.gain.setValueAtTime(take.gain * db(more + this.vary(cue)), when)
    s.low.frequency.cancelScheduledValues(t)
    s.low.frequency.setValueAtTime(clamp(cut, 60, OPEN), when)
    s.send.gain.cancelScheduledValues(t)
    s.send.gain.setValueAtTime(cue.room, when)
    if (s.pan && at) {
      s.pan.refDistance = cue.near
      s.pan.rolloffFactor = cue.fall
      put(s.pan, at.x, at.y, at.z)
    }
    src.buffer = take.buffer
    src.loop = cue.loop
    src.playbackRate.value = pitch * k
    src.connect(s.gain)
    src.start(when)
    s.src = src
    s.name = name
    s.kin = cue.kin
    s.loud = loud
    s.from = t
    s.starts = when
    s.pitch = pitch
    s.until = cue.loop ? Infinity : when + take.buffer.duration / (pitch * k) + 0.01
    this.played++
    return s
  }

  private lend(pool: Strip[], most: number, cue: Cue, loud: number, t: number): Strip | null {
    let same = 0,
      busy = 0,
      free: Strip | null = null,
      least: Strip | null = null,
      low = Infinity,
      mine: Strip | null = null,
      mineLow = Infinity
    for (const s of pool) {
      if (s.until <= t) {
        free ??= s
        continue
      }
      if (!s.name) continue
      busy++

      const worth = s.until === Infinity ? Infinity : s.loud - 24 * clamp((t - s.from) / (s.until - s.from), 0, 1)
      if (s.kin === cue.kin) {
        same++
        if (worth < mineLow) {
          mineLow = worth
          mine = s
        }
      }
      if (worth < low) {
        low = worth
        least = s
      }
    }
    if (!free) return null
    const full = same >= cue.max
    if (!full && busy < most) return free
    const gone = full ? mine : least
    if (!gone || (full ? mineLow : low) > loud) return null
    gone.gain.gain.cancelScheduledValues(t)
    gone.gain.gain.setTargetAtTime(0, t, 0.0015)
    gone.src?.stop(t + 0.01)
    gone.until = t + 0.01
    gone.name = ''
    return free
  }

  stop(s: Strip | null, over = 0.1): void {
    if (!s?.src) return
    const t = this.now
    if (s.until <= t) return
    s.gain.gain.cancelScheduledValues(t)
    s.gain.gain.setTargetAtTime(0, t, over / 4)
    s.src.stop(t + over * 1.6)
    s.until = t + over * 1.6
    s.pitch = 0
  }

  stopAll(over = 0.1): void {
    for (const s of this.spots) this.stop(s, over)
    for (const s of this.flats) this.stop(s, over)
  }

  private readonly held = Object.fromEntries(
    BUSES.map(id => [id, [0, 1, 2].map(() => ({ by: 0, until: 0, back: 0 }))]),
  ) as Record<BusId, { by: number; until: number; back: number }[]>

  duck(id: BusId, by: number, hold: number, back: number): void {
    const p = this.dip[id].gain,
      t = this.now,
      end = t + hold,
      held = this.held[id]
    let own = held[0]
    for (const h of held) if (h.by >= by && h.until >= end) return
    for (const h of held) {
      if (h.until <= t || (h.by <= by && h.until <= end)) {
        own = h
        break
      }
      if (h.until < own.until) own = h
    }
    own.by = by
    own.until = end
    own.back = back
    p.cancelScheduledValues(t)
    for (let from = t, over = 0.006; ;) {
      let deep = null
      for (const h of held) if (h.until > from && (!deep || h.by > deep.by)) deep = h
      p.setTargetAtTime(deep ? db(-deep.by) : 1, from, over)
      if (!deep) return
      from = deep.until
      over = deep.back
    }
  }

  unduck(): void {
    const t = this.now
    for (const id of BUSES) {
      for (const h of this.held[id]) h.by = h.until = 0
      const p = this.dip[id].gain
      p.cancelScheduledValues(t)
      p.setTargetAtTime(1, t, 0.02)
    }
  }

  get voices(): number {
    const t = this.now
    let n = 0
    for (const s of this.spots) if (s.until > t && s.name) n++
    for (const s of this.flats) if (s.until > t && s.name) n++
    return n
  }
}

const PRE = 0.368
