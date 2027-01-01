// The drowned by ear. The eight that matter most have a body on the desk: a throat of their own that moves with them in
// HRTF, with breath going in and out, muffled by walls and planks, drier and louder close behind you. The rest are heard
// from where they stand, but only when they speak. One you cannot see comes before one you can.
import type * as THREE from 'three'
import type { Ctx, Gait, ZombieView } from '../contract.ts'
import type { Take } from './bank.ts'
import { CUES } from './cues.ts'
import { clamp, lerp, type Rand } from './dsp.ts'
import type { Cover } from './cover.ts'
import { KINDS } from './make/dead.ts'
import { db, put, type Mixer, type Place } from './mixer.ts'

export const BODIES = 8
const REACH = 24,
  OPEN = 21000
interface Body {
  gain: GainNode
  mouth: BiquadFilterNode
  back: BiquadFilterNode
  low: BiquadFilterNode
  pan: PannerNode
  send: GainNode
  air: GainNode
  id: number
  view: ZombieView | null
  free: number
  breath: AudioBufferSourceNode | null
  says: AudioBufferSourceNode | null
  says0: GainNode
  says1: GainNode
  flip: boolean
  until: number
  mood: number
  feet: GainNode[]
  foot: number
  puffs: GainNode[]
  ends: (AudioBufferSourceNode | null)[]
  tones: number[]
  beat: number
  ran: number
  last: number
  pitch: number
  cover: number
  next: number
  x: number
  y: number
  z: number
  set: Record<string, number>
}
/** What one may interrupt in another: a scream is not cut off by a mutter. */
const RANK: Record<string, number> = { idle: 0, chase: 1, hurt: 2, attack: 3, run: 4, scream: 5, die: 6 }
export type Says = 'idle' | 'chase' | 'attack' | 'hurt' | 'run' | 'scream' | 'die'
/** Walls take the top off a voice, and so does wet air over a distance. */
const dull = (cover: number, d: number) =>
  Math.min(OPEN / (1 + Math.pow(d / 13, 2)), cover > 0.02 ? lerp(5200, 620, Math.sqrt(cover)) : OPEN)
/** Metres that one pull of the arms brings a crawler forward. */
const PULL = 0.42,
  CRAWLERS = 24
/** One right behind you counts this many metres nearer than it is when the bodies are given out. */
const BEHIND = 4.5
/** Further off than this, metres, nobody is a secret. */
const HIDE = 8.5
const height = (g: Gait) => (g === 'crawl' ? 0.35 : 1.55)

export class Crowd {
  readonly bodies: Body[] = []
  private readonly near: { v: ZombieView; d: number }[] = Array.from({ length: BODIES }, () => ({
    v: null as unknown as ZombieView,
    d: Infinity,
  }))
  private wait = 0
  private turn = 0
  private readonly calls: { t: number; id: number }[] = []
  /** Where each crawler last pulled itself forward. seen is the turn it was last there: a slot not seen in the last one is free. */
  private readonly drags = Array.from({ length: CRAWLERS }, () => ({ id: -1, x: 0, z: 0, told: -9, seen: -9 }))
  /** 0..1 how many, how near and how fast. The music follows it. */
  danger = 0
  nearest = 99
  /** 0..1 how close one is that you cannot see: it is behind you or beside you, or there is a wall between. Planks hide nobody: you see it through them. */
  stalked = 0
  private readonly look: Place = { x: 0, y: 0, z: -1 }
  /** The same for those near without a body of their own, five times a second. */
  private others = 0
  private readonly spot: Place = { x: 0, y: 0, z: 0 }
  private readonly ctx: Ctx
  private readonly mix: Mixer
  private readonly cover: Cover
  private readonly rand: Rand
  constructor(ctx: Ctx, mix: Mixer, cover: Cover, rand: Rand) {
    this.ctx = ctx
    this.mix = mix
    this.cover = cover
    this.rand = rand
    for (let i = 0; i < BODIES; i++) this.bodies.push(this.body())
  }
  private body(): Body {
    const { ac } = this.mix,
      g = (v: number) => {
        const n = ac.createGain()
        n.gain.value = v
        return n
      },
      gain = g(0),
      mouth = ac.createBiquadFilter(),
      back = ac.createBiquadFilter(),
      low = ac.createBiquadFilter(),
      pan = ac.createPanner(),
      send = g(0.2),
      air = g(0),
      says0 = g(0),
      says1 = g(0),
      feet = [g(0), g(0)],
      puffs = [g(0), g(0)]
    mouth.type = 'peaking'
    mouth.Q.value = 1.4
    mouth.gain.value = 5
    back.type = 'peaking'
    back.frequency.value = 1050
    back.Q.value = 0.8
    back.gain.value = 0
    low.type = 'lowpass'
    low.Q.value = 0.4
    low.frequency.value = OPEN
    pan.panningModel = 'HRTF'
    pan.distanceModel = 'inverse'
    pan.refDistance = 1.5
    pan.rolloffFactor = 1.05
    pan.maxDistance = 200
    air.connect(mouth)
    says0.connect(mouth)
    says1.connect(mouth)
    for (const p of puffs) p.connect(mouth)
    mouth.connect(gain)
    for (const f of feet) f.connect(gain)
    gain.connect(back).connect(low).connect(pan).connect(this.mix.bus.dead)
    low.connect(send).connect(this.mix.room)
    return {
      gain,
      mouth,
      back,
      low,
      pan,
      send,
      air,
      id: -1,
      view: null,
      free: 0,
      breath: null,
      says: null,
      says0,
      says1,
      flip: false,
      until: 0,
      mood: -1,
      feet,
      foot: 0,
      puffs,
      ends: [null, null, null, null],
      tones: [1, 1, 1, 1, 1],
      beat: 0,
      ran: -9,
      last: 0,
      pitch: 1,
      cover: 0,
      next: 0,
      x: 0,
      y: 0,
      z: 0,
      set: {},
    }
  }
  /** Each one has its own throat for as long as it lives: k picks a side of it, 0..1 comes back. */
  static own(id: number, k: number) {
    let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35)
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
  }
  static pitch(id: number) {
    return 0.82 + 0.4 * Crowd.own(id, 0)
  }
  find(id: number): Body | null {
    for (const b of this.bodies) if (b.id === id) return b
    return null
  }
  view(id: number): ZombieView | null {
    for (const v of this.ctx.zombies.list) if (v.id === id) return v
    return null
  }

  /** Moves a dial only when it has really moved: a mixer with 8 throats has too many to turn all of them every frame. */
  private dial(b: Body, name: string, p: AudioParam, v: number, tau: number, by: number) {
    const was = b.set[name]
    if (was !== undefined && Math.abs(was - v) < by) return
    b.set[name] = v
    p.setTargetAtTime(v, this.mix.now, tau)
  }
  private take(b: Body, v: ZombieView) {
    const { ac } = this.mix,
      t = this.mix.now,
      own = Crowd.own(v.id, 2)
    b.id = v.id
    b.view = v
    b.pitch = Crowd.pitch(v.id)
    b.next = 0
    b.mood = -1
    b.until = 0
    b.beat = 0
    b.ran = -9
    b.last = 0
    b.set = {}
    b.mouth.frequency.setValueAtTime(480 * Math.pow(3.6, Crowd.own(v.id, 1)), t)
    this.place(b, v)
    b.cover = this.cover.of(b)
    b.gain.gain.cancelScheduledValues(t)
    b.gain.gain.setValueAtTime(0, t)
    b.gain.gain.setTargetAtTime(1, t, 0.05)
    const list = this.mix.bank.get('breath')
    if (list?.length) {
      const k = list[Math.floor(own * list.length)],
        s = ac.createBufferSource()
      s.buffer = k.buffer
      s.loop = true
      s.playbackRate.value = b.pitch * this.mix.slow
      s.connect(b.air)
      s.start(t, (own * 97) % k.buffer.duration)
      b.breath = s
      b.air.gain.setValueAtTime(0, t)
    }
  }
  /** Fades it out first; it can be lent again a moment later. */
  private drop(b: Body, over = 0.12) {
    const t = this.mix.now
    if (b.id < 0) return
    b.gain.gain.cancelScheduledValues(t)
    b.gain.gain.setTargetAtTime(0, t, over / 4)
    b.breath?.stop(t + over * 1.5)
    if (b.says && b.until > t) b.says.stop(t + over * 1.5)
    // Its last steps and breaths go with it, or they would end where the next one stands.
    for (let i = 0; i < b.ends.length; i++) {
      b.ends[i]?.stop(t + over * 1.5)
      b.ends[i] = null
    }
    b.breath = null
    b.says = null
    b.id = -1
    b.view = null
    b.free = t + over * 1.6
  }
  /** Slow motion, see Mixer.tape(): the throats and the feet go with it. */
  tape(k: number, was: number, tau: number) {
    const t = this.mix.now
    for (const b of this.bodies) {
      if (b.id < 0) continue
      b.breath?.playbackRate.setTargetAtTime(b.pitch * k, t, tau)
      for (let i = 0; i < b.ends.length; i++) b.ends[i]?.playbackRate.setTargetAtTime(b.tones[i] * k, t, tau)
      if (b.says && b.until > t) {
        b.says.playbackRate.setTargetAtTime(b.tones[4] * k, t, tau)
        b.until = this.mix.later(t, b.until, was, k, tau)
      }
    }
  }
  clear(over = 0.2) {
    for (const b of this.bodies) this.drop(b, over)
    this.calls.length = 0
    this.danger = this.stalked = this.others = 0
    this.nearest = 99
  }
  private place(b: Body, v: ZombieView) {
    b.x = v.position.x
    b.y = v.position.y + height(v.gait)
    b.z = v.position.z
    put(b.pan, b.x, b.y, b.z)
  }

  /** Once a frame. look is where the player faces. */
  frame(dt: number, look: Place) {
    const list = this.ctx.zombies.list,
      t = this.mix.now
    this.look.x = look.x
    this.look.y = look.y
    this.look.z = look.z
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.2
      this.choose(list)
    }
    let stalked = this.others
    const turn = this.turn++ % BODIES
    this.bodies.forEach((b, i) => {
      const v = b.view
      if (!v) return
      if (v.id !== b.id || v.state === 'gone') return this.drop(b, 0.5)
      this.place(b, v)
      const d = this.mix.distance(b)
      if (i === turn) b.cover = this.cover.of(b, v.state, b.cover)
      const dot =
        d > 0.01
          ? ((b.x - this.mix.at.x) * look.x + (b.y - this.mix.at.y) * look.y + (b.z - this.mix.at.z) * look.z) / d
          : 1
      // Behind you and close: that is the one you should fear, so it is louder, and nothing of the room is left in it.
      const close = clamp(1 - (d - 1) / 5, 0, 1),
        behind = clamp(-dot + 0.15, 0, 1),
        up = 1 + behind * close * 1.15,
        dying = v.state === 'dying'
      b.last = clamp(1 - (d - 1.2) / 2.8, 0, 1)
      if (!dying) stalked = Math.max(stalked, this.secret(d, dot, b.cover))
      this.dial(b, 'gain', b.gain.gain, up * db(-9 * b.cover), 0.08, 0.03)
      // An ear is open to the front: from behind the top is gone, and what is left sits around 1 kHz.
      this.dial(b, 'low', b.low.frequency, Math.min(dull(b.cover, d), lerp(OPEN, 5200, Math.sqrt(behind))), 0.09, 60)
      this.dial(b, 'back', b.back.gain, 5 * behind, 0.09, 0.3)
      this.dial(b, 'send', b.send.gain, 0.03 + 0.57 * clamp((d - 1.5) / 11, 0, 1), 0.1, 0.02)
      const talk = b.until > t
      this.dial(
        b,
        'air',
        b.air.gain,
        dying || !b.breath ? 0 : this.airOf(v) * (talk ? 0.15 : t - b.ran < 0.8 ? 0.4 : 1) * (1 + 1.1 * b.last),
        0.12,
        0.001,
      )
    })
    this.stalked = stalked
    for (const v of list) if (v.gait === 'crawl' && v.state !== 'dying' && v.state !== 'gone') this.pull(v, t)
    for (let i = this.calls.length - 1; i >= 0; i--)
      if (this.calls[i].t <= t) {
        const { id } = this.calls[i]
        this.calls.splice(i, 1)
        const v = this.view(id)
        if (v && v.state !== 'dying' && v.state !== 'gone') this.say(id, 'scream', v.position, -5)
      }
  }
  /** Nobody says when a crawler moves, so its pulls are heard from the way it has come, unless somebody has just told of this one. */
  private pull(v: ZombieView, t: number) {
    // Every crawler comes by here once a frame, so a slot in use was seen in the last frame (or, by now, in this one).
    const last = this.turn - 1,
      { x, z } = v.position
    let d = null
    for (const k of this.drags) {
      if (k.seen < last) {
        d ??= k
        continue
      }
      if (k.id === v.id) {
        d = k
        break
      }
    }
    if (!d) return
    const fresh = d.id !== v.id || d.seen < last,
      far = Math.hypot(x - d.x, z - d.z)
    d.seen = this.turn
    if (fresh) {
      d.id = v.id
      d.told = -9
    } else if (far <= PULL) return
    d.x = x
    d.z = z
    if (!fresh && far < PULL * 3 && t - d.told > 1.5) this.step(v.id, 'crawl', v.position, this.wet(v.position))
  }
  private secret(d: number, dot: number, cover: number) {
    return clamp((HIDE - d - 5 * cover) / 4, 0, 1) * Math.max(clamp((0.55 - dot) / 0.3, 0, 1), cover > 0.5 ? 1 : 0)
  }
  /** 0 before your eyes .. 1 right behind you, on the floor plan: how far down its feet are does not count. */
  private unseen(p: Place) {
    const x = p.x - this.mix.at.x,
      z = p.z - this.mix.at.z,
      l = Math.hypot(x, z) * Math.hypot(this.look.x, this.look.z)
    return l < 0.01 ? 0 : clamp(0.1 - (x * this.look.x + z * this.look.z) / l, 0, 1)
  }
  private airOf(v: ZombieView) {
    const g = this.mix.bank.get('breath')?.[0]?.gain ?? 0
    return (
      g *
      (v.gait === 'walk' ? 1 : v.gait === 'crawl' ? 1.25 : 1.5) *
      (v.state === 'attack' || v.state === 'window' ? 1.3 : 1)
    )
  }
  private choose(list: readonly ZombieView[]) {
    // Nearest first, in a fixed set of slots. One that has a body keeps it unless another is clearly nearer.
    const near = this.near
    for (const n of near) n.d = Infinity
    let weight = 0,
      min = 99,
      up = 0
    for (const v of list) {
      if (v.state === 'gone' || v.state === 'dying') continue
      const real = this.mix.distance(v.position)
      min = Math.min(min, real)
      up++
      weight +=
        ((v.gait === 'walk' || v.gait === 'crawl' ? 0.6 : 1) * (v.state === 'outside' ? 0.35 : 1)) /
        (1 + Math.pow(real / 5, 1.6))
      if (real > REACH) continue
      const d = real - (this.find(v.id) ? 1.5 : 0) - BEHIND * this.unseen(v.position)
      let at = near.length
      while (at > 0 && d < near[at - 1].d) at--
      if (at < near.length) {
        const spare = near[near.length - 1]
        for (let k = near.length - 1; k > at; k--) near[k] = near[k - 1]
        near[at] = spare
        spare.v = v
        spare.d = d
      }
    }
    this.nearest = min
    this.danger = clamp(1 - Math.exp(-weight * 0.55) + up / 90, 0, 1)
    // The dying keep theirs until they have said their last, whatever the list says by then.
    const t = this.mix.now
    for (const b of this.bodies)
      if (b.id >= 0 && b.until <= t && !near.some(n => n.d < Infinity && n.v.id === b.id)) this.drop(b)
    for (const n of near) {
      if (n.d === Infinity || this.find(n.v.id)) continue
      const b = this.bodies.find(x => x.id < 0 && x.free <= t)
      if (b) this.take(b, n.v)
    }
    this.others = this.hidden(list)
  }
  /** The worst secret among those without a body: nearest first, each with a ray of its own, until none further off could weigh more. */
  private hidden(list: readonly ZombieView[]) {
    const p = this.spot,
      { at } = this.mix
    let worst = 0,
      was = -1,
      had = -1
    for (let n = 0; n < list.length; n++) {
      let d = HIDE,
        k = -1
      for (let i = 0; i < list.length; i++) {
        const v = list[i]
        if (v.state === 'gone' || v.state === 'dying') continue
        p.x = v.position.x
        p.y = v.position.y + height(v.gait)
        p.z = v.position.z
        const l = this.mix.distance(p)
        if (l < d && l > 0.01 && (l > was || (l === was && i > had)) && !this.find(v.id)) {
          d = l
          k = i
        }
      }
      if (k < 0 || clamp((HIDE - d) / 4, 0, 1) <= worst) break
      const v = list[k]
      was = d
      had = k
      p.x = v.position.x
      p.y = v.position.y + height(v.gait)
      p.z = v.position.z
      worst = Math.max(
        worst,
        this.secret(
          d,
          ((p.x - at.x) * this.look.x + (p.y - at.y) * this.look.y + (p.z - at.z) * this.look.z) / d,
          this.cover.sure(p, v.state),
        ),
      )
    }
    return worst
  }

  /** Standing about, each keeps to its own kind of throat. In a hurry anything comes out. */
  private own(name: string, id: number): Take | null {
    const list = this.mix.bank.get(name),
      n = KINDS.length,
      i = Math.floor(Crowd.own(id, 3) * n)
    if (!list || i >= list.length) return this.mix.take(name)
    return list[i + n * Math.floor(this.rand() * Math.ceil((list.length - i) / n))]
  }
  /** It makes itself heard. */
  say(id: number, mood: Says, at: Place, more = 0) {
    const name = `voice.${mood}`,
      cue = CUES[name],
      b = this.find(id),
      t = this.mix.now,
      own = Crowd.pitch(id)
    if (!b) {
      const v = this.view(id),
        p = { x: at.x, y: at.y < 0.8 ? at.y + (v ? height(v.gait) : 1.4) : at.y, z: at.z },
        c = this.cover.of(p)
      this.mix.play(name, p, more - 9 * c, own, 0, dull(c, this.mix.distance(p)))
      return
    }
    if (b.until > t && RANK[mood] < b.mood) return
    if (mood === 'idle' && this.mix.soon('idle', 0.25)) return
    const take = mood === 'idle' ? this.own(name, id) : this.mix.take(name)
    if (!take) return
    // Two gains take turns, so that the old word fades while the new one starts.
    const old = b.flip ? b.says1 : b.says0,
      now = b.flip ? b.says0 : b.says1
    b.flip = !b.flip
    old.gain.cancelScheduledValues(t)
    old.gain.setTargetAtTime(0, t, 0.012)
    if (b.says && b.until > t) b.says.stop(t + 0.08)
    const s = this.mix.ac.createBufferSource(),
      pitch = own * this.mix.bend(cue)
    s.buffer = take.buffer
    s.playbackRate.value = pitch * this.mix.slow
    b.tones[4] = pitch
    now.gain.cancelScheduledValues(t)
    now.gain.setValueAtTime(take.gain * db(more + this.mix.vary(cue)), t)
    s.connect(now)
    s.start(t)
    b.says = s
    b.until = t + take.buffer.duration / (pitch * this.mix.slow)
    b.mood = RANK[mood]
    this.mix.played++
  }
  /** One cries out, and another further off takes it up. */
  answer(id: number, at: Place) {
    let first = 0
    for (const v of this.ctx.zombies.list) {
      if (v.id === id || v.state === 'dying' || v.state === 'gone' || first > 1) continue
      if (Math.hypot(v.position.x - at.x, v.position.z - at.z) < 5 || this.rand() < 0.6) continue
      this.calls.push({ t: this.mix.now + 0.7 + this.rand() * 1.1 + first * 0.6, id: v.id })
      first++
    }
  }
  /** Below the floor is the sea, and outside the walls everything is wet. */
  wet(at: THREE.Vector3) {
    return at.y < -0.2 || this.ctx.world.zoneAt(at) === null
  }
  /** The floor knocks the voice out of one that comes down on it, whatever it was still saying. */
  knocked(id: number) {
    const b = this.find(id),
      t = this.mix.now
    if (!b?.says || b.until <= t + 0.15) return
    const { gain } = b.flip ? b.says1 : b.says0
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(0, t, 0.03)
    b.says.stop(t + 0.15)
    b.until = t + 0.15
  }
  /** told: an event says so, and it is not worked out from the way it has come. */
  step(id: number, gait: Gait, at: Place, wet: boolean, told = false) {
    const name = `${wet ? 'wade' : 'step'}.${gait}`,
      cue = CUES[name],
      b = this.find(id),
      pitch = 0.9 + (Crowd.pitch(id) - 0.82) * 0.5
    if (told) for (const d of this.drags) if (d.id === id) d.told = this.mix.now
    if (told && (gait === 'run' || gait === 'sprint')) this.pant(b, id, gait, at)
    if (!b) {
      const p = { x: at.x, y: at.y + 0.1, z: at.z }
      if (this.mix.distance(p) < 16) this.mix.play(name, p, this.cover.of(p) * -9, pitch)
      return
    }
    const take = this.mix.take(name)
    if (!take) return
    const t = this.mix.now,
      g = b.feet[(b.foot ^= 1)],
      s = this.mix.ac.createBufferSource()
    g.gain.cancelScheduledValues(t)
    g.gain.setTargetAtTime(0, t, 0.003)
    g.gain.setValueAtTime(take.gain * db(this.mix.vary(cue) + 5 * b.last), t + 0.012)
    s.buffer = take.buffer
    s.playbackRate.value = (b.tones[b.foot] = pitch * this.mix.bend(cue)) * this.mix.slow
    s.connect(g)
    s.start(t + 0.012)
    b.ends[b.foot]?.stop(t + 0.012)
    b.ends[b.foot] = s
    this.mix.played++
  }
  /** It runs, or would if you let it. */
  runs(id: number) {
    const g = this.view(id)?.gait
    return g === 'run' || g === 'sprint'
  }
  /** Steps of those that run without a body of their own: they breathe in the same beat. More slots than there are ever drowned at once. */
  private readonly beats = Array.from({ length: 32 }, () => ({ id: -1, n: 0, t: -1 }))
  private beat(id: number) {
    let k = this.beats[0]
    for (const b of this.beats) {
      if (b.id === id) {
        k = b
        break
      }
      if (b.t < k.t) k = b
    }
    if (k.id !== id) {
      k.id = id
      k.n = 0
    }
    k.t = this.mix.now
    return k.n++
  }
  /** Breath in the beat of the feet. In a run: out, in, and one foot without. In a sprint with every foot. */
  private pant(b: Body | null, id: number, gait: 'run' | 'sprint', at: Place) {
    const name = `pant.${gait}`,
      cue = CUES[name],
      list = this.mix.bank.get(name),
      t = this.mix.now
    if (!list || list.length < 2) return
    if (!b) {
      if (!this.view(id)) return
      const n = this.beat(id)
      if (gait === 'sprint' || n % 3 < 2) {
        const p = { x: at.x, y: at.y + height(gait), z: at.z },
          d = this.mix.distance(p)
        if (d < 16) {
          const c = this.cover.of(p)
          this.mix.play(name, p, -9 * c, Crowd.pitch(id), 0, dull(c, d))
        }
      }
      return
    }
    const n = b.beat++ % (gait === 'run' ? 3 : 2)
    b.ran = t
    if (n > 1 || b.until > t) return
    // Its own lungs: two of the takes, now one and now the other.
    const pairs = list.length >> 1,
      take = list[((Math.floor(Crowd.own(id, 4) * pairs) + (this.rand() < 0.5 ? 1 : 0)) % pairs) * 2 + n],
      g = b.puffs[n],
      s = this.mix.ac.createBufferSource()
    g.gain.cancelScheduledValues(t)
    g.gain.setValueAtTime(take.gain * db(this.mix.vary(cue) - (n ? 4 : 0) + 3 * b.last), t)
    s.buffer = take.buffer
    s.playbackRate.value = (b.tones[2 + n] = Crowd.pitch(id) * this.mix.bend(cue)) * this.mix.slow
    s.connect(g)
    s.start(t)
    b.ends[2 + n]?.stop(t)
    b.ends[2 + n] = s
    this.mix.played++
  }
}
