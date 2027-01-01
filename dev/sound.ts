// A stage without a game: a camera, a crowd that walks in circles, and the real sound part. Buttons play it live; the
// test and tools/sound/render.ts play the same scenes through an OfflineAudioContext and measure what comes out.
import * as THREE from 'three'
import type { Ctx, Events, Gait, WeaponId, ZombieView } from '../src/contract.ts'
import { createBus } from '../src/core/bus.ts'
import { bake } from '../src/sound/bake.ts'
import { Bank } from '../src/sound/bank.ts'
import { CUES } from '../src/sound/cues.ts'
import { seeded } from '../src/sound/dsp.ts'
import { createSound, type Desk } from '../src/sound/index.ts'
import { average, loudest, truePeak } from '../src/sound/measure.ts'
import { insert } from '../src/sound/tape.ts'

const RPM: Record<string, number> = {
  sidearm: 320,
  pump: 70,
  carbine: 420,
  smg: 850,
  lever: 90,
  lmg: 640,
  harpoon: 45,
  flare: 50,
}
export const WEAPONS = Object.keys(RPM) as WeaponId[]
export type Zone = 'packing' | 'cold' | 'boiler' | 'slipway' | null
interface Stage {
  ctx: Ctx
  r: () => number
  zombies: ZombieView[]
  zone: Zone
  health: number
  now: number
  look: number
}

function stage(seed = 1): Stage {
  const r = seeded(seed),
    camera = new THREE.PerspectiveCamera(75, 1.6, 0.03, 200),
    zombies: ZombieView[] = []
  camera.position.set(0, 1.65, 0)
  camera.updateMatrixWorld()
  const s = { r, zombies, zone: 'packing' as Zone, health: 100, now: 0, look: 0 } as Stage,
    v = () => new THREE.Vector3(),
    windows = [-6, 0, 6].map((x, i) => ({
      id: `w${i}`,
      zone: 'packing',
      position: new THREE.Vector3(x, 0, -9),
      yaw: 0,
      outside: new THREE.Vector3(x, 0, -11),
      inside: new THREE.Vector3(x, 0, -8),
      width: 1.6,
      sill: 1,
    }))
  s.ctx = {
    camera,
    bus: createBus(),
    settings: { volume: 1, music: 0.6, muted: false },
    random: () => {
      throw new Error('sound must not draw from the simulation')
    },
    get now() {
      return s.now
    },
    world: {
      start: { id: 's', zone: 'packing', position: v(), yaw: 0 },
      windows,
      zones: [],
      zoneAt: (p: THREE.Vector3) => (p.z < -10 ? null : s.zone),
      ray: (o: THREE.Vector3, d: THREE.Vector3, max: number) => {
        const k = (-9.5 - o.z) / d.z
        return k > 0 && k < max && Math.abs((o.x + d.x * k) % 6) > 0.9
          ? { point: v(), normal: v(), distance: k, surface: 'brick' }
          : null
      },
    },
    player: {
      position: v(),
      maxHealth: 100,
      alive: true,
      get health() {
        return s.health
      },
    },
    weapons: { stats: Object.fromEntries(Object.entries(RPM).map(([id, rpm]) => [id, { id, rpm }])) },
    zombies: { list: zombies },
    rules: {
      left: 20,
      boards: new Map([
        ['w0', 6],
        ['w1', 3],
        ['w2', 0],
      ]),
    },
    fx: { timeScale: 1 },
  } as unknown as Ctx
  return s
}
function drowned(s: Stage, id: number, gait: Gait, x: number, z: number): ZombieView {
  const z0: ZombieView = {
    id,
    position: new THREE.Vector3(x, 0, z),
    yaw: 0,
    gait,
    state: z < -9 ? 'outside' : 'chase',
    health: 100,
  }
  s.zombies.push(z0)
  return z0
}
type Emit = <K extends keyof Events>(name: K, e: Events[K]) => void
interface Scene {
  seconds: number
  /** Called 60 times a second. */ step(s: Stage, t: number, emit: Emit, tick: number): void
  start?(s: Stage, emit: Emit): void
}
const every = (tick: number, sec: number, at = 0) => tick % Math.max(1, Math.round(sec * 60)) === Math.round(at * 60)
/** Is there a shot in this frame, at so many a minute? In whole frames 850 would be 900. */
const shot = (tick: number, rpm: number) => Math.floor((tick * rpm) / 3600) > Math.floor(((tick - 1) * rpm) / 3600)
const MUZZLE = new THREE.Vector3(0.1, 1.5, -0.6),
  AHEAD = new THREE.Vector3(0, 0, -1)
const shoot = (emit: Emit, weapon: WeaponId) =>
  emit('weapon:fire', { weapon, origin: MUZZLE, dir: AHEAD, muzzle: MUZZLE })
/** Pump and lever are worked by hand, a moment after the shot. */
const work = (emit: Emit, weapon: WeaponId, tick: number) => {
  if ((weapon === 'pump' || weapon === 'lever') && tick > 14 && shot(tick - 14, RPM[weapon]))
    emit('weapon:cycle', { weapon, eject: MUZZLE })
}
/** A crowd that circles in on you, mutters, steps and swings. */
function crowd(s: Stage, n: number) {
  for (let i = 0; i < n; i++)
    drowned(
      s,
      i + 1,
      (['walk', 'run', 'sprint', 'crawl', 'run'] as Gait[])[i % 5],
      Math.cos(i * 2.4) * (2 + i * 0.6),
      Math.sin(i * 2.4) * (2 + i * 0.6),
    )
}
function mill(s: Stage, emit: Emit, tick: number) {
  for (const v of s.zombies) {
    const a = (v.id % 2 ? 1 : -1) * 0.006,
      { x, z } = v.position
    v.position.set(x * Math.cos(a) - z * Math.sin(a), 0, x * Math.sin(a) + z * Math.cos(a))
    if ((tick + v.id * 7) % (v.gait === 'walk' ? 44 : v.gait === 'crawl' ? 50 : 22) === 0)
      emit('zombie:step', { id: v.id, at: v.position, gait: v.gait })
    if ((tick + v.id * 31) % 130 === 0)
      emit('zombie:growl', {
        id: v.id,
        at: v.position,
        mood: s.r() < 0.1 ? 'scream' : s.r() < 0.4 ? 'attack' : 'chase',
      })
    if ((tick + v.id * 13) % 170 === 0) emit('zombie:swing', { id: v.id, at: v.position, hit: s.r() < 0.3 })
  }
}
const at = (s: Stage, r = 5) => new THREE.Vector3((s.r() - 0.5) * 2 * r, 1.1, -2 - s.r() * r)
function fight(s: Stage, emit: Emit, weapon: WeaponId, tick: number) {
  work(emit, weapon, tick)
  if (!shot(tick, RPM[weapon])) return
  shoot(emit, weapon)
  const point = at(s),
    v = s.zombies[Math.floor(s.r() * s.zombies.length)],
    part = s.r() < 0.25 ? 'head' : 'torso',
    lethal = s.r() < 0.3
  if (!v || s.r() < 0.3) {
    for (let i = 0; i < (weapon === 'pump' ? 8 : 1); i++)
      emit('weapon:impact', {
        point: at(s),
        normal: AHEAD,
        surface: (['concrete', 'metal', 'wood', 'glass'] as const)[Math.floor(s.r() * 4)],
        weapon,
      })
    return
  }
  emit('zombie:hit', { id: v.id, part, damage: 40, point, dir: AHEAD, weapon, lethal })
  emit('scrip', { amount: 10, total: 0, reason: 'hit' })
  if (lethal) {
    emit('zombie:die', { id: v.id, part, point, dir: AHEAD, weapon, by: 'gun', gibbed: s.r() < 0.2 })
    emit('scrip', { amount: 50, total: 0, reason: 'kill' })
  }
}
export const SCENES: Record<string, Scene> = {
  /** Nobody there: what the building does by itself. */
  quiet: {
    seconds: 30,
    step(s, _t, _e, tick) {
      if (every(tick, 7.5)) s.zone = (['packing', 'cold', 'boiler', 'slipway'] as Zone[])[Math.floor(tick / 450) % 4]
    },
  },
  /** The worst there is: 24 of them, the heavy gun held down, blows, planks and a blast. */
  worst: {
    seconds: 20,
    start(s) {
      crowd(s, 24)
    },
    step(s, t, emit, tick) {
      mill(s, emit, tick)
      fight(s, emit, t < 7 ? 'lmg' : t < 13 ? 'smg' : 'carbine', tick)
      if (t > 6) fight(s, emit, 'pump', tick)
      if (every(tick, 2.5, 1))
        emit('board:break', { window: 'w1', left: 2, at: new THREE.Vector3(0, 1.4, -9), dir: AHEAD })
      if (every(tick, 4, 3)) emit('player:hurt', { damage: 34, health: 60, from: at(s) })
      if (every(tick, 20, 10)) {
        const up = new THREE.Vector3(2, 1, -3)
        emit('zombie:die', { id: 3, part: 'torso', point: up, dir: AHEAD, weapon: 'flare', by: 'blast', gibbed: true })
        emit('blast', { at: up, radius: 3, weapon: 'flare' })
      }
      if (every(tick, 20, 5)) {
        emit('tide:start', { tide: 9, total: 60 })
      }
      s.health = t > 14 ? 25 : 100
    },
  },
  /** One comes from far in front, passes and stops close behind you. */
  behind: {
    seconds: 16,
    start(s) {
      drowned(s, 7, 'walk', 0, -8.5)
    },
    step(s, t, emit, tick) {
      const v = s.zombies[0],
        k = Math.min(1, t / 11)
      v.position.set(Math.sin(k * Math.PI) * 1.6, 0, -8.5 + k * 10)
      if (t < 11 && every(tick, 0.75)) emit('zombie:step', { id: 7, at: v.position, gait: 'walk' })
      if (every(tick, 3.2, 0.6)) emit('zombie:growl', { id: 7, at: v.position, mood: t > 13 ? 'attack' : 'idle' })
    },
  },
  /** Slack water ends: the hush, the horn, the first of them at the windows. */
  tide: {
    seconds: 24,
    start(_s, emit) {
      emit('tide:clear', { tide: 1, slack: 9 })
    },
    step(s, t, emit, tick) {
      if (every(tick, 24, 9)) emit('tide:start', { tide: 2, total: 14 })
      if (t > 13 && s.zombies.length < 4 && every(tick, 1.5)) {
        const v = drowned(s, s.zombies.length + 1, 'walk', (s.zombies.length - 1) * 6, -10.5)
        emit('zombie:spawn', { id: v.id, gait: v.gait, at: v.position })
      }
      if (t > 13)
        for (const v of s.zombies)
          if ((tick + v.id * 40) % 160 === 0) emit('zombie:growl', { id: v.id, at: v.position, mood: 'idle' })
    },
  },
  /** The Gullscare on its own, a shot every 1.5 s: into the open, into concrete, into brick, and into a body that dies of it. */
  gullscare: {
    seconds: 6.2,
    step(s, _t, emit, tick) {
      if (tick % 90 === 26 && tick > 90) emit('weapon:cycle', { weapon: 'pump', eject: MUZZLE })
      if (tick % 90 !== 10) return
      const n = Math.floor(tick / 90)
      if (n > 3) return
      shoot(emit, 'pump')
      const point = new THREE.Vector3(0.2, 1.3, -5)
      if (n === 1 || n === 2)
        for (let i = 0; i < 8; i++)
          emit('weapon:impact', {
            point: point.clone().add(new THREE.Vector3((s.r() - 0.5) * 0.8, (s.r() - 0.5) * 0.8, 0)),
            normal: AHEAD,
            surface: n === 1 ? 'concrete' : 'brick',
            weapon: 'pump',
          })
      if (n === 3) {
        emit('zombie:hit', { id: 1, part: 'torso', damage: 200, point, dir: AHEAD, weapon: 'pump', lethal: true })
        emit('zombie:die', { id: 1, part: 'torso', point, dir: AHEAD, weapon: 'pump', by: 'gun', gibbed: false })
      }
    },
  },
  /** Each gun by itself: 1.5 s (90 frames) in every room, with a burst of .7 s that starts anew in each. */
  ...Object.fromEntries(
    WEAPONS.map(w => [
      `gun.${w}`,
      {
        seconds: 6,
        step(s, t, emit, tick) {
          s.zone = t < 1.5 ? 'packing' : t < 3 ? 'cold' : t < 4.5 ? 'boiler' : 'slipway'
          if (t % 1.5 < 0.7 && shot(tick % 90, RPM[w])) shoot(emit, w)
          if (t % 1.5 < 1) work(emit, w, tick % 90)
        },
      } satisfies Scene,
    ]),
  ),
}

// ---------------------------------------------------------------- through an offline card
insert(await fetch('../sound/guns.bin').then(r => r.arrayBuffer()))
const bank = new Bank()
export interface Measured {
  peak: number
  loudest: number
  average: number
  bad: number
  click: number
  voices: number
  played: number
  dropped: number
  perFrame: number
  worst: number
  left: Float32Array
  right: Float32Array
}
export async function render(
  name: string,
  o: {
    seconds?: number
    only?: (s: Stage, emit: Emit, desk: Desk) => void
    volume?: number
    muted?: boolean
    /** Called after every frame. May take its time: the card waits. */ look?: (
      desk: Desk,
      t: number,
    ) => void | Promise<void>
    rate?: number
  } = {},
): Promise<Measured> {
  bank.fill()
  const scene = SCENES[name],
    sec = o.seconds ?? scene.seconds,
    rate = o.rate ?? 48000,
    card = new OfflineAudioContext(2, Math.round(sec * rate), rate),
    s = stage(7),
    desk = createSound(s.ctx, { card, bank }),
    emit: Emit = (n, e) => s.ctx.bus.emit(n, e)
  desk.setVolume(o.volume ?? 1, 0.6, o.muted ?? false)
  await desk.init()
  desk.wake()
  emit('screen', { screen: 'play', from: 'menu' })
  scene.start?.(s, emit)
  o.only?.(s, emit, desk)
  let tick = 0,
    voices = 0,
    spent = 0,
    worst = 0,
    out!: AudioBuffer
  await new Promise<void>((done, fail) => {
    const stop = (e: unknown) => {
        fail(e instanceof Error ? e : new Error(String(e)))
      },
      next = async () => {
        const t = tick / 60
        s.now = t
        let wait: void | Promise<void>
        try {
          scene.step(s, t, emit, tick)
          const a = performance.now()
          desk.step(1 / 60)
          desk.frame(1 / 60, 0)
          const b = performance.now() - a
          spent += b
          if (tick > 30) worst = Math.max(worst, b)
          voices = Math.max(voices, desk.mixer!.voices)
          wait = o.look?.(desk, t)
        } catch (e) {
          stop(e)
          return
        }
        tick++
        if (tick / 60 < sec - 0.01) void card.suspend(tick / 60).then(next)
        if (wait)
          try {
            await wait
          } catch (e) {
            stop(e)
            return
          }
        if (t > 0) void card.resume()
      }
    void next()
    void card.startRendering().then(b => {
      out = b
      done()
    }, fail)
  })
  const left = out.getChannelData(0),
    right = out.getChannelData(1)
  let bad = 0,
    click = 0
  for (const c of [left, right])
    for (let i = 2; i < c.length; i++) {
      if (!Number.isFinite(c[i])) bad++
      click = Math.max(click, Math.abs(c[i] - 2 * c[i - 1] + c[i - 2]))
    }
  return {
    peak: Math.max(truePeak(left), truePeak(right)),
    loudest: loudest([left, right], rate, 0.4),
    average: average([left, right], rate),
    bad,
    click,
    voices,
    played: desk.mixer!.played,
    dropped: desk.mixer!.dropped,
    perFrame: spent / tick,
    worst,
    left,
    right,
  }
}
/** One take of a cue as the desk would play it, for the tools. */
export function take(name: string, i = 0) {
  const b = bake(name, i)
  return { rate: b.rate, gain: b.gain, channels: b.channels }
}
/** Waveform over spectrogram, one row for each sound: 60 dB from black to white, 40 Hz to 16 kHz. */
export function sheet(
  rows: { name: string; x: Float32Array; rate: number }[],
  seconds: number,
  w = 1300,
  h = 118,
): string {
  const c = document.createElement('canvas'),
    H = h + 8
  c.width = w + 150
  c.height = rows.length * H
  const g = c.getContext('2d')!
  g.fillStyle = '#101416'
  g.fillRect(0, 0, c.width, c.height)
  g.font = '12px monospace'
  rows.forEach(({ name, x, rate }, r) => {
    const y = r * H,
      wave = 34,
      spec = h - wave,
      N = 1024,
      img = g.createImageData(w, spec),
      win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
    let peak = 0
    for (const v of x) peak = Math.max(peak, Math.abs(v))
    g.fillStyle = '#dfe8e4'
    g.fillText(name, w + 8, y + 16)
    g.fillText(`${(20 * Math.log10(peak || 1e-9)).toFixed(1)} dBFS`, w + 8, y + 32)
    g.fillText(`${loudest([x], rate).toFixed(1)} LUFS`, w + 8, y + 48)
    g.fillText(`${(x.length / rate).toFixed(2)} s`, w + 8, y + 64)
    g.fillStyle = '#7fc4b0'
    const re = new Float64Array(N),
      im = new Float64Array(N)
    for (let px = 0; px < w; px++) {
      const from = Math.floor((px / w) * seconds * rate),
        to = Math.floor(((px + 1) / w) * seconds * rate)
      let a = 0,
        b = 0
      for (let i = from; i <= to && i < x.length; i++) {
        a = Math.min(a, x[i])
        b = Math.max(b, x[i])
      }
      g.fillRect(
        px,
        y + wave / 2 - ((b / (peak || 1)) * wave) / 2,
        1,
        Math.max(0.6, (((b - a) / (peak || 1)) * wave) / 2),
      )
      if (from < x.length) {
        for (let i = 0; i < N; i++) {
          re[i] = (x[from + i - N / 2] ?? 0) * win[i]
          im[i] = 0
        }
        fft(re, im)
      } else {
        re.fill(0)
        im.fill(0)
      }
      for (let py = 0; py < spec; py++) {
        const hz = 40 * Math.pow(400, 1 - py / spec),
          k = Math.min(N / 2 - 1, Math.max(1, Math.round((hz / rate) * N))),
          m = 10 * Math.log10(((re[k] ** 2 + im[k] ** 2) / N / N) * 16 + 1e-12) - 20 * Math.log10(peak || 1),
          v = Math.max(0, Math.min(1, (m + 72) / 60)),
          o = (py * w + px) * 4
        img.data[o] = 255 * Math.min(1, v * 1.6)
        img.data[o + 1] = 255 * v ** 1.5
        img.data[o + 2] = 90 * Math.sin(v * 3.14) + 160 * v ** 4
        img.data[o + 3] = 255
      }
    }
    g.putImageData(img, 0, y + wave)
    g.fillStyle = '#ffffff55'
    for (const hz of [100, 1000, 10000]) {
      const py = y + wave + spec * (1 - Math.log(hz / 40) / Math.log(400))
      g.fillRect(w - 10, py, 10, 1)
    }
  })
  return c.toDataURL('image/png')
}
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1
    for (; j & b; b >>= 1) j ^= b
    j ^= b
    if (i < j) {
      const a = re[i]
      re[i] = re[j]
      re[j] = a
      const c = im[i]
      im[i] = im[j]
      im[j] = c
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const w = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(w * k),
          s = Math.sin(w * k),
          a = i + k,
          b = a + len / 2,
          x = re[b] * c - im[b] * s,
          y = re[b] * s + im[b] * c
        re[b] = re[a] - x
        im[b] = im[a] - y
        re[a] += x
        im[a] += y
      }
  }
}
export const lab = {
  take,
  sheet,
  SCENES,
  WEAPONS,
  RPM,
  CUES,
  render,
  stage,
  createSound,
  Bank,
  bank,
  loudest,
  truePeak,
  average,
}
declare global {
  interface Window {
    lab: typeof lab
  }
}
window.lab = lab

// ---------------------------------------------------------------- and live, for a person with ears
let desk: Desk | null = null,
  live: Stage | null = null,
  running = 0
function on(): { desk: Desk; s: Stage } {
  if (!desk || !live) {
    live = stage(3)
    desk = createSound(live.ctx)
    void desk.init()
    desk.wake()
    live.ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
    dial()
    let last = performance.now()
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      desk!.step(dt)
      desk!.frame(dt, 0)
      seen.textContent = `voices ${desk!.mixer?.voices}  played ${desk!.mixer?.played}  dropped ${desk!.mixer?.dropped}`
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  }
  return { desk, s: live }
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T,
  seen = $('seen'),
  button = (to: HTMLElement, text: string, f: () => void) => {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = f
    to.append(b)
  }
const dial = () =>
  desk?.setVolume(
    +$<HTMLInputElement>('volume').value,
    +$<HTMLInputElement>('music').value,
    $<HTMLInputElement>('muted').checked,
  )
for (const id of ['volume', 'music', 'muted']) $(id).oninput = dial
for (const [name, scene] of Object.entries(SCENES))
  button($('scenes'), name, () => {
    const { s } = on(),
      emit: Emit = (n, e) => s.ctx.bus.emit(n, e),
      me = ++running
    s.zombies.length = 0
    s.zone = 'packing'
    s.health = 100
    emit('run:start', { seed: 1 })
    scene.start?.(s, emit)
    let tick = 0
    const from = performance.now(),
      go = () => {
        while (me === running && tick / 60 < Math.min(scene.seconds, (performance.now() - from) / 1000)) {
          scene.step(s, tick / 60, emit, tick)
          tick++
        }
        if (me === running && tick / 60 < scene.seconds) requestAnimationFrame(go)
        else if (me === running) s.zombies.length = 0
      }
    go()
  })
const groups = new Map<string, string[]>()
for (const n of Object.keys(CUES)) {
  if (n.startsWith('room.')) continue
  const g = n.split('.')[0]
  groups.set(g, [...(groups.get(g) ?? []), n])
}
for (const [g, names] of groups) {
  const h = document.createElement('h2')
  h.textContent = g
  $('cues').append(h)
  const d = document.createElement('div')
  $('cues').append(d)
  for (const n of names)
    button(d, n, () => {
      const m = on().desk.mixer!,
        s = m.play(n, null)
      if (CUES[n].loop) setTimeout(() => m.stop(s, 0.3), 6000)
    })
}
