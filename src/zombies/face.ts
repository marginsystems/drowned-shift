import { luck } from './scare.ts'
import { FEEL } from './tuning.ts'

export const SHAPES = ['lidL', 'lidR', 'wide', 'rage', 'scream', 'pain', 'breath', 'crooked'] as const
const [LIDL, LIDR, WIDE, RAGE, SCREAM, PAIN, BREATH, CROOKED] = SHAPES.map((_, i) => i)
export type Mood = keyof typeof FEEL.voice

export interface Feeler {
  seed: number
  gaze: Float32Array
}

export interface Doing {
  alive: boolean
  attack: boolean
  stare: boolean
  hurt: boolean
  feign: boolean
  pace: number
}

export class Face {
  now = new Float32Array(SHAPES.length)
  was = new Float32Array(SHAPES.length)
  jaw = 0
  private to = new Float32Array(SHAPES.length)
  private air = 0
  private mood: Mood | null = null
  private since = 0
  private bitten = 9
  private struck = 9
  private dead = 0

  reset(seed: number): void {
    this.now.fill(0)
    this.was.fill(0)
    this.jaw = FEEL.hang[0]
    this.air = (seed * 7) % 1
    this.mood = null
    this.since = 0
    this.bitten = this.struck = 9
    this.dead = 0
  }

  say(mood: Mood): void {
    if (this.mood === 'scream' && mood !== 'hurt' && this.since < FEEL.voice.scream[0] * 0.7) return
    this.mood = mood
    this.since = 0
  }

  bite(): void {
    this.bitten = 0
  }

  wince(): void {
    this.struck = 0
  }

  step(z: Feeler, d: Doing, time: number, dt: number): void {
    const w = this.now,
      t = this.to,
      own = (k: number) => luck(z, k),
      F = FEEL
    this.was.set(w)
    t.fill(0)
    this.since += dt
    this.bitten += dt
    this.struck += dt
    const ache = 1 - smooth(this.struck / F.wince)
    let jaw: number,
      quick = F.quick,
      open: number = F.open
    if (!d.alive) {
      this.dead += dt
      const last = 1 - smooth(this.dead / F.last)
      t[PAIN] = last
      t[BREATH] = 0.4 * last
      t[LIDL] = lerp(F.slack, own(4177)) * (1 - last)
      t[LIDR] = lerp(F.slack, own(9311)) * (1 - last)
      jaw = lerp(F.drop, own(6143)) + 0.12 * last
      quick = F.slow
      open = F.fall
    } else {
      this.dead = 0
      this.air = (this.air + dt * (F.breath[0] + (F.breath[1] - F.breath[0]) * d.pace)) % 1
      const out = 0.5 - 0.5 * Math.cos(this.air * 2 * Math.PI),
        hard = 0.35 + 0.65 * d.pace
      jaw = lerp(F.hang, own(5519)) + out * F.pant * hard
      t[BREATH] = 0.55 * out * hard

      const a = time + z.seed * 300,
        pull = Math.sin(a * 0.83) * Math.sin(a * 2.17 + 1) * Math.sin(a * 0.31 + z.seed * 9)
      t[CROOKED] = 0.1 + 0.3 * own(7793) + Math.max(0, pull - 0.35) * 1.2
      if (d.stare) {
        t[WIDE] = 0.85
        jaw += 0.07
      } else if (d.feign) {
        t[WIDE] = 0.5
        t[BREATH] = 0
      } else t[RAGE] = 0.12 + 0.25 * own(3019) + 0.15 * d.pace
      if (d.attack) {
        t[RAGE] = 0.75
        t[CROOKED] *= 0.5
      }
      if (d.hurt || ache > 0) {
        t[PAIN] = Math.max(d.hurt ? 0.7 : 0, ache)
        t[RAGE] *= 0.4
        t[WIDE] = 0
        jaw += 0.12 * ache
      }
      if (this.mood) {
        const [sec, wide, rage, scream, pain, eyes, late] = F.voice[this.mood],
          u = this.since - late,
          v = u < 0 ? 0.25 * smooth(this.since / late) : smooth(u / 0.07) * (1 - smooth((u - sec * 0.6) / (sec * 0.4)))
        if (this.since > sec + late) this.mood = null
        else {
          jaw += wide * v
          t[RAGE] = Math.max(t[RAGE], rage * v)
          t[SCREAM] = Math.max(t[SCREAM], scream * v)
          t[PAIN] = Math.max(t[PAIN], pain * v)
          t[WIDE] = Math.max(t[WIDE], eyes * v)
          t[BREATH] *= 1 - v
        }
      }
      if (this.bitten < F.bite) {
        jaw = F.shut
        t[RAGE] = 1
        t[SCREAM] = 0.55
        t[BREATH] = 0
        open = F.snap
      }

      const down = Math.max(0, -z.gaze[1]) * F.follow,
        busy = d.attack || d.stare || d.hurt || t[SCREAM] > 0.2,
        every = lerp(F.blink, own(2741)),
        at = (time + z.seed * 500) % every,
        lag = 0.03 + 0.1 * own(8219),
        awake = 1 - Math.max(t[WIDE], 0.8 * t[RAGE])
      t[LIDL] = Math.max(lerp(F.heavy, own(1237)) * awake + down, busy ? 0 : lid(at), 0.75 * ache)
      t[LIDR] = Math.max(lerp(F.heavy, own(6871)) * awake + down, busy ? 0 : lid(at - lag), 0.5 * ache)
      t[WIDE] = Math.max(t[WIDE], z.gaze[1] * 0.8)
    }
    for (let k = 0; k < w.length; k++) {
      const r = (k <= LIDR && d.alive ? F.lids : quick) * dt
      w[k] = Math.min(1, Math.max(0, w[k] + Math.max(-r, Math.min(r, t[k] - w[k]))))
    }

    const lips = w[RAGE] + w[SCREAM] + w[PAIN]
    if (lips > F.lips) {
      const k = F.lips / lips
      w[RAGE] *= k
      w[SCREAM] *= k
      w[PAIN] *= k
    }
    this.jaw += Math.max(-open * dt, Math.min(open * dt, Math.min(F.most, jaw) - this.jaw))
  }
}

const lerp = (r: readonly [number, number], k: number) => r[0] + (r[1] - r[0]) * k

const smooth = (u: number) => {
  u = u < 0 ? 0 : u > 1 ? 1 : u
  return u * u * (3 - 2 * u)
}

const lid = (t: number) => (t < 0 || t > 0.5 ? 0 : smooth(t / 0.1) * (1 - smooth((t - 0.16) / 0.32)))
