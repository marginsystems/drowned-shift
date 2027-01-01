// The machete and the saw, for the ear. A swing and a cut are moments and come over the bus. An engine is not: it runs from weapons.motor, frame by frame.
// Slow motion bends it because every strip of the desk is bent, and the pause shuts the gate over it as over everything else.
import type { Ctx, Events, Surface, WeaponId } from '../contract.ts'
import { clamp, lerp } from './dsp.ts'
import type { Mixer, Place, Strip } from './mixer.ts'

type There = (name: string, at: Place, more?: number, rate?: number, delay?: number) => Strip | null
/** What rings when an edge meets it. */
const HARD: readonly Surface[] = ['metal', 'concrete', 'brick', 'glass', 'ice']
/** Seconds between two marks of the teeth in somebody: ten bites a second are a hum, and the hum is there already. */
const GNAWS = 0.16
const LAYERS = ['saw.idle', 'saw.run', 'saw.chew', 'saw.screech'] as const
type Layer = { name: string; strip: Strip | null; level: number; rate: number; cut: number }
const soft = (x: number) => {
  const u = clamp(x, 0, 1)
  return u * u * (3 - 2 * u)
}

export class Blades {
  private readonly layers: Layer[] = LAYERS.map(name => ({ name, strip: null, level: 0, rate: 0, cut: 0 }))
  private starts = 0
  private on = false
  private warm = 0
  private blip: Strip | null = null
  private high = false
  private since = 0
  private gnawed = -9
  private walled = -9
  private room = -9
  private readonly ctx: Ctx
  private readonly there: There
  constructor(ctx: Ctx, there: There) {
    this.ctx = ctx
    this.there = there
  }
  has(id: WeaponId) {
    return this.ctx.weapons.stats?.[id]?.kind === 'melee'
  }

  swing(m: Mixer, e: Events['weapon:swing']) {
    if (e.weapon === 'saw') return
    m.play(
      e.heavy ? 'blade.hard' : 'blade.swing',
      null,
      0,
      (e.side > 0 ? 1 : 1.07) * (e.weapon === 'cleaver' ? 0.9 : 1),
    )
  }
  /** True when it was one of these, and nobody else has to say anything about it. */
  hit(m: Mixer, e: Events['zombie:hit']): boolean {
    if (!this.has(e.weapon)) return false
    if (e.weapon === 'saw') {
      if (m.now - this.gnawed > GNAWS / m.slow) {
        this.gnawed = m.now
        m.play(e.part === 'head' ? 'head' : 'flesh', e.point, e.part === 'head' ? -7 : -5)
      }
      return true
    }
    const deep = e.part === 'head' || e.lethal
    m.play(deep ? 'blade.deep' : 'blade.cut', e.point, 0, e.weapon === 'cleaver' ? 0.85 : 1)
    if (e.weapon === 'cleaver') m.play('flesh', e.point, -6, 0.82, 0.018)
    if (e.part === 'head') m.play('head', e.point, -3, 1, 0.01)
    return true
  }
  impact(m: Mixer, e: Events['weapon:impact']): boolean {
    if (!this.has(e.weapon)) return false
    const hard = HARD.includes(e.surface)
    if (e.weapon === 'saw') {
      if (hard) this.walled = m.now
      this.there(`impact.${e.surface}`, e.point, -9)
      return true
    }
    this.there(`impact.${e.surface}`, e.point, -3)
    if (hard) m.play('blade.clang', e.point)
    return true
  }
  /** Nothing comes out of an empty tank but the cord. A blade has nothing that could be empty. */
  dry(m: Mixer, e: Events['weapon:dry']): boolean {
    if (!this.has(e.weapon)) return false
    if (!this.on) m.play('dry.lmg', null, -2, 0.8)
    return true
  }
  swap(m: Mixer, to: WeaponId | null | undefined) {
    if (to === 'machete' || to === 'cleaver') m.play('blade.draw', null, 0, to === 'cleaver' ? 0.86 : 1, 0.06)
  }

  frame(m: Mixer, dt: number, playing: boolean) {
    const g = this.ctx.weapons.motor,
      alive = playing && this.ctx.player.alive !== false,
      on = !!g?.on && alive,
      rev = on ? g!.rev : 0,
      load = on ? g!.load : 0
    if (!on && !this.on && !this.layers.some(l => l.strip)) {
      this.starts = g?.starts ?? 0
      return
    }
    if (on && !this.on) {
      this.warm = 0
      if (g!.starts !== this.starts) m.play('saw.start')
    }
    if (!on && this.on) {
      this.drop(m, 0.1)
      m.stop(this.blip, 0.1)
      this.blip = null
      if (playing) m.play('saw.stop')
    }
    this.on = on
    this.starts = g?.starts ?? 0
    if (!on) return
    // The first strokes are in the start itself. What idles comes up under it.
    this.warm = Math.min(1, this.warm + dt / 0.9)
    this.since += dt
    const high = rev > 0.25
    if (high !== this.high) {
      this.high = high
      if (high && this.since > 0.35) this.blip = m.play('saw.blip')
      this.since = 0
    }
    if (this.blip && high && this.since > 0.22) {
      m.stop(this.blip, 0.3)
      this.blip = null
    }
    const runs = soft((rev - 0.12) / 0.5),
      wall = m.now - this.walled < 0.2,
      [idle, run, chew, screech] = this.layers
    this.set(m, idle, (1 - runs) * soft(this.warm) + 0.0001, 1 + 0.7 * rev, 21000)
    // Free, it screams. With somebody on the bar it goes down and gets rough, and the hands have to push.
    this.set(
      m,
      run,
      runs * (0.82 + 0.3 * load),
      lerp(0.66, 1.13 - 0.2 * load, soft(rev)),
      lerp(3200, 13500, rev) - 5000 * load,
    )
    this.set(m, chew, wall ? 0 : soft((load - 0.3) / 0.5), 0.9 + 0.15 * rev, 21000)
    this.set(m, screech, wall ? soft(load / 0.4) : 0, 1, 21000)
    // It is as loud as a gun and does not stop, so the place and the music stand back for as long as it runs.
    if (runs > 0.5 && m.now - this.room > 0.25) {
      this.room = m.now
      m.duck('place', 6, 0.4, 0.3)
      m.duck('music', 4, 0.4, 0.3)
    }
  }
  reset() {
    for (const l of this.layers) {
      l.strip = null
      l.level = l.rate = l.cut = 0
    }
    this.on = this.high = false
    this.warm = this.since = 0
    this.blip = null
    this.gnawed = this.walled = this.room = -9
    this.starts = this.ctx.weapons.motor?.starts ?? 0
  }

  private drop(m: Mixer, over: number) {
    for (const l of this.layers) {
      if (l.strip?.name === l.name) m.stop(l.strip, over)
      l.strip = null
      l.level = 0
    }
  }
  /** One loop of the engine at this level (1 is what the table says), this pitch and this brightness. It is there only while it is heard. */
  private set(m: Mixer, l: Layer, level: number, rate: number, cut: number) {
    if (l.strip && (l.strip.name !== l.name || l.strip.until !== Infinity)) l.strip = null
    if (!l.strip) {
      if (level < 0.02) return
      const fresh = m.play(l.name, null, 0, rate, 0, cut)
      if (!fresh) return
      l.strip = fresh
      fresh.gain.gain.cancelScheduledValues(m.now)
      fresh.gain.gain.setValueAtTime(0, m.now)
      l.level = 0
      l.rate = rate
      l.cut = cut
    }
    const s = l.strip,
      t = m.now
    if (Math.abs(level - l.level) > 0.012 || (level === 0 && l.level)) {
      l.level = level
      s.gain.gain.setTargetAtTime(level * m.bank.get(l.name)![0].gain, t, 0.035)
    }
    if (Math.abs(rate - l.rate) > 0.004) {
      l.rate = s.pitch = rate
      s.src?.playbackRate.setTargetAtTime(rate * m.slow, t, 0.03)
    }
    if (Math.abs(cut - l.cut) > l.cut * 0.03) {
      l.cut = cut
      s.low.frequency.setTargetAtTime(cut, t, 0.04)
    }
  }
}
