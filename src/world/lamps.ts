// Lamps that flicker, and the few of them that are live. Everything on the wall is baked; see shade.ts for what a live lamp still does.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { LAMPS, MOON, MOON_COLOR, MOON_LIGHT, ZONES, type Lamp } from './layout.ts'
import type { Shared } from './shade.ts'

export interface Lamps {
  group: THREE.Group
  /** 0..1, lightning over the sea. */
  flash: number
  /** The same with the clouds, which close in the course of the night: under 0 the sky gives less than at the start. The light of the sky is 1 + 5 times this. */
  sky: number
  step(dt: number, tide: number): void
  /** `cut`: the eye has jumped to another place. Then nothing fades, and every shadow map is new. */
  frame(dt: number, zone: string, cut?: boolean): void
  /** Has every shadow map drawn anew with the next picture. */
  renew(): void
  reset(): void
}
/** A number that belongs to a moment, the same in every replay. */
const dice = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
const smoothstep = (v: number) => {
  const k = Math.min(1, Math.max(0, v))
  return k * k * (3 - 2 * k)
}
const smooth = (t: number, seed: number) => {
  const i = Math.floor(t),
    f = t - i,
    k = f * f * (3 - 2 * f)
  return dice(i + seed) * (1 - k) + dice(i + 1 + seed) * k
}

// Everything here that goes bright and dark fills the view. More than three times in one second is a danger to people with photosensitive
// epilepsy (WCAG 2.3.1), so each of these does it twice at most, and they keep out of each other's way: see step().
// Whoever changes them runs `node tools/flashes.ts`. With `calm`, for the setting fewerFlashes, they swell and fade instead.

/** Lightning, 0..1: a flash, and an echo that rolls away. */
export const lightning = (since: number, calm = false) =>
  since < 0 || since > 1.2 + +calm
    ? 0
    : calm
      ? 0.1 * Math.sin((Math.PI * since) / 2.2) ** 2
      : Math.max(Math.exp(-since * 16), 0.7 * Math.exp(-(since < 0.22 ? (0.22 - since) * 18 : (since - 0.22) * 5.5)))
/** The current when a tide comes in, 0..1: it fails, catches once, fails again and comes back. */
export const current = (since: number, calm = false) =>
  since < 0 || since > 3.2
    ? 1
    : calm
      ? 1 - 0.6 * smoothstep(since / 0.9) * (1 - smoothstep((since - 1.3) / 1.9))
      : since < 0.12
        ? 0.4
        : since < 1.1
          ? 0.06
          : since < 1.28
            ? 0.8
            : since < 1.65
              ? 0.12
              : 0.55 + 0.45 * ((since - 1.65) / 1.55)
/** A lamp with a loose wire, for one slot of 1.3 s: it drops out twice. `seed` says when. */
export const STUTTER = 1.3
export function stutter(t: number, seed: number) {
  const slot = Math.floor(t / STUTTER),
    u = t - slot * STUTTER,
    n = slot * 3.1 + seed,
    a = 0.1 + 0.25 * dice(n + 1),
    b = 0.6 + 0.25 * dice(n + 2)
  return (u > a && u < a + 0.05 + 0.09 * dice(n + 3)) || (u > b && u < b + 0.05 + 0.09 * dice(n + 4)) ? 0.35 : 0.95
}

/** Before a run, while the opening shot plays and ctx.now is still under 0, nobody takes a step. One stroke of lightning then shows the cannery over the water,
 *  this many seconds before the run: in the first way of the camera, and over before it is at the windows. `node tools/flashes.ts --only opening` measures it. */
export const FIRST_STROKE = -4.4
const STROKE: Record<string, never> = {}

/** What an old night leaves of the light of a lamp, by red, green and blue: a filament that gets too little current is weak and red. */
const TIRED = [0.15, 0.45, 0.72] as const

/** What the clouds take from the light of the sky by then, a good quarter of it. Without them the eye, which opens in the dark, makes the slip brighter with every
 *  tide, and with the kick of an aimed gun its dark skids then flash more than three times a second. */
const CLOUDS = 0.055

/** power: the light of each zone by red, green and blue, 1 as it was baked. age: how long the night has been, see age.ts. */
export function createLamps(
  ctx: Ctx,
  power: THREE.Vector3[],
  _shared: Shared,
  age: { readonly now: number } = { now: 0 },
): Lamps {
  const group = new THREE.Group()
  group.name = 'lamps'
  const high = () => ctx.quality === 'high'
  const good = LAMPS.filter(l => l.kind !== 'wall' && l.kind !== 'red')
  interface Live {
    light: THREE.SpotLight
    lamp: Lamp | null
    next: Lamp | null
    fade: number
  }
  const live: Live[] = Array.from({ length: 2 }, () => {
    const light = new THREE.SpotLight(0xffffff, 0, 0, 1, 0.6, 2)
    light.castShadow = true
    light.shadow.autoUpdate = false
    light.shadow.mapSize.setScalar(1024)
    light.shadow.bias = -0.0006
    light.shadow.normalBias = 0.03
    light.shadow.radius = 3
    light.shadow.camera.near = 0.25
    light.shadow.camera.far = 18
    group.add(light, light.target)
    return { light, lamp: null, next: null, fade: 0 }
  })
  const way = new THREE.Vector3(...MOON).normalize()
  const moon = new THREE.DirectionalLight(new THREE.Color(...MOON_COLOR), MOON_LIGHT)
  moon.castShadow = true
  moon.shadow.autoUpdate = false
  moon.shadow.mapSize.setScalar(1024)
  moon.shadow.bias = -0.0008
  moon.shadow.normalBias = 0.03
  moon.shadow.radius = 2
  const c = moon.shadow.camera
  c.left = c.bottom = -11
  c.right = c.top = 11
  c.near = 1
  c.far = 60
  group.add(moon, moon.target)
  // Low quality has one live lamp and no live moon. What they would add there comes from the probes.
  const grade = () => {
    live[1]!.light.visible = moon.visible = high()
  }
  grade()
  ctx.bus?.on('quality', grade)
  const maps = () => (high() ? [live[0]!.light, live[1]!.light, moon] : [live[0]!.light])
  let dip = -1
  ctx.bus?.on('tide:start', () => {
    dip = ctx.now
  })
  let turn = 0
  const flick = new Float32Array(ZONES.length),
    fire = ZONES.findIndex(z => z.id === 'boiler')

  /** Tells of a stroke as soon as it is drawn, once for each stretch of nine seconds, which has one at most. The opening shot is the stretch before 0. */
  let told = -2
  const tell = (slot: number) => {
    if (self.flash > 0 && slot !== told) {
      told = slot
      ctx.bus?.emit('lightning', STROKE)
    }
  }

  const self: Lamps = {
    group,
    flash: 0,
    sky: 0,
    step(_dt, tide) {
      const t = ctx.now,
        calm = !!ctx.settings?.fewerFlashes,
        since = dip < 0 ? 1e9 : t - dip
      // Lightning: twice a minute at slack water, oftener at high tide and late in the night. Not while the current fails.
      const sky = Math.floor(t / 9),
        strike = t - sky * 9 - 2 - dice(sky + 0.5) * 5,
        storm = dice(sky * 3.7 + 11) < 0.22 + tide * 0.3 + age.now * 0.18 && since - strike > 4.2
      self.flash = storm ? lightning(strike, calm) : 0
      self.sky = self.flash - CLOUDS * age.now
      tell(sky)
      // No lamp stutters around a flash of lightning or while the current fails.
      const steady = calm || since < 4.2 || (storm && strike > -1.2 && strike < 1.8)
      ZONES.forEach((z, i) => {
        // Now and then a lamp stutters, oftener when the tide is in.
        const slot = Math.floor(t / STUTTER),
          bad = !steady && dice(slot * 7.3 + i * 31) < 0.05 + tide * 0.16 + age.now * 0.1
        let p = 1 - 0.05 * smooth(t * 3, i * 50)
        if (bad) p *= stutter(t, i * 13)
        p *= (1 - 0.28 * tide) * current(since, calm)
        // Fire does not need current.
        if (z.id === 'boiler')
          p =
            0.82 +
            0.3 * smooth(t * 5.5, 900) * smooth(t * 2.1, 300) +
            0.08 * smooth(t * 13, 77) -
            0.12 * (1 - Math.min(1, p))
        flick[i] = p
      })
    },
    frame(dt, zone, cut = false) {
      if (ctx.now < 0) {
        const calm = !!ctx.settings?.fewerFlashes
        self.flash = lightning((ctx.now - FIRST_STROKE) * (calm ? 2.2 / 1.2 : 1), calm)
        self.sky = self.flash - CLOUDS * age.now
        tell(-1)
      } // the calm one is as short as the other here
      // One shadow map a frame, in turns. Nobody sees a shadow that is a sixtieth of a second late.
      const list = maps()
      list[turn++ % list.length]!.shadow.needsUpdate = true
      if (cut) self.renew()
      for (let i = 0; i < power.length; i++) {
        const k = i === fire ? 0 : age.now,
          p = flick[i] || 1
        power[i]!.set(p * (1 - TIRED[0] * k), p * (1 - TIRED[1] * k), p * (1 - TIRED[2] * k))
      }
      // The lamps nearest to the eye are the live ones.
      const e = ctx.camera.matrixWorld.elements,
        x = e[12]!,
        y = e[13]!,
        z = e[14]!
      let best: Lamp | null = null,
        second: Lamp | null = null,
        s1 = -1,
        s2 = -1
      for (const l of good) {
        const d = (l.at[0] - x) ** 2 + (l.at[1] - y) ** 2 + (l.at[2] - z) ** 2
        const held = !cut && live.some(v => v.lamp === l) ? 1.35 : 1,
          s = (held * l.power * (l.zone === zone ? 1 : 0.15)) / (d + 9)
        if (s > s1) {
          second = best
          s2 = s1
          best = l
          s1 = s
        } else if (s > s2) {
          second = l
          s2 = s
        }
      }
      const want = high() ? [best, second] : [best, null]
      for (const v of live) {
        if (v.lamp && want.includes(v.lamp)) {
          v.next = v.lamp
          want[want.indexOf(v.lamp)] = null
        } else v.next = null
      }
      for (const v of live)
        if (!v.next) {
          const i = want.findIndex(Boolean)
          if (i >= 0) {
            v.next = want[i]!
            want[i] = null
          }
        }
      for (const v of live) {
        if (v.lamp !== v.next) {
          v.fade = cut ? 0 : Math.max(0, v.fade - dt * 4)
          if (v.fade === 0 && v.next) {
            const l = (v.lamp = v.next)
            v.light.position.set(...l.at)
            v.light.target.position.set(l.at[0] + l.dir[0], l.at[1] + l.dir[1], l.at[2] + l.dir[2])
            v.light.angle = Math.min(l.cone / 2, 1.12)
            if (cut) v.fade = 1
          }
        } else v.fade = cut ? 1 : Math.min(1, v.fade + dt * 4)
        const i = v.lamp ? ZONES.findIndex(q => q.id === v.lamp!.zone) : 0
        const p = power[i]!
        v.light.intensity = v.lamp ? (v.lamp.power / (4 * Math.PI)) * v.fade * p.x : 0
        if (v.lamp) {
          const c = v.lamp.color
          v.light.color.setRGB(c[0], (c[1] * p.y) / p.x, (c[2] * p.z) / p.x)
        } // how strong is in the intensity, how red in the colour
      }
      if (moon.visible) {
        // The shadow map walks with the player, in whole texels, so that edges stand still.
        moon.intensity = MOON_LIGHT * (1 + self.sky * 5)
        const k = 22 / 1024,
          gx = Math.round(x / k) * k,
          gz = Math.round(z / k) * k
        moon.target.position.set(gx, 0, gz)
        moon.position.copy(moon.target.position).addScaledVector(way, -30)
      }
      if (cut) group.updateMatrixWorld(true) // the picture is being drawn already
    },
    renew() {
      for (const l of maps()) l.shadow.needsUpdate = true
    },
    reset() {
      dip = -1
      told = -2
      self.flash = self.sky = 0
      flick.fill(1)
    },
  }
  flick.fill(1)
  return self
}
