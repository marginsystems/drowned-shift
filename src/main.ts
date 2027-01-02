import * as THREE from 'three'
import { STEP, type Ctx, type Part, type Screen } from './contract.ts'
import { createAssets } from './core/assets.ts'
import { createBus } from './core/bus.ts'
import { createClock } from './core/clock.ts'
import { createDrift } from './core/drift.ts'
import { everything } from './core/everything.ts'
import { createRenderer } from './core/graphics.ts'
import { createInput } from './core/input.ts'
import { isPhone } from './core/phone.ts'
import { createDice } from './core/random.ts'
import { createSettings } from './core/settings.ts'
import { quickShadows } from './core/shadows.ts'
import { disposeGraphics, installPageHide } from './core/teardown.ts'
import { createFx, type CoreFx } from './fx/index.ts'
import { manages, weak } from './fx/pace.ts'
import { createPlayer } from './player/index.ts'
import { createRules } from './rules/index.ts'
import { createSound } from './sound/index.ts'
import { createStations } from './stations/index.ts'
import { createUi } from './ui/index.ts'
import { createWeapons } from './weapons/index.ts'
import { createWorld } from './world/index.ts'
import { createZombies } from './zombies/index.ts'

const AFTERMATH = 2.6

const query = new URLSearchParams(location.search)
const blind = query.get('check') === 'blind'
const canvas = document.querySelector<HTMLCanvasElement>('#world')!
const renderer = createRenderer(canvas)
renderer.shadowMap.enabled = true
quickShadows()
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.info.autoReset = false

const bus = createBus(),
  dice = createDice(),
  clock = createClock()
const settings = createSettings(() => window.localStorage, takeSettings)
let chosen = settings.quality
const input = createInput(canvas, settings, onPauseKey, () => {
  if (screen === 'play' && input.device === 'mouse' && !input.bot) show('pause')
})

const LABELS: Record<string, string> = {
  world: 'Lighting the cannery',
  zombies: 'Listening to the water',
  weapons: 'Signing out the tools',
  player: 'Signing out the tools',
  stations: 'Oiling the crane',
  sound: 'Tuning the horn',
  local: 'Listening to the water',
}
let started = 0
const assets = createAssets(renderer, path => tell(LABELS[path.split('/')[0] ?? '']))

const ctx = {
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(settings.fov, 1, 0.03, 200),
  renderer,
  bus,
  input,
  settings,
  assets,
  quality: firstQuality(),
  now: 0,
  random: dice.random,
} as unknown as Ctx
ctx.scene.background = new THREE.Color(0x0a1216)
ctx.scene.add(ctx.camera)

const named: [string, Part][] = [
  ['world', (ctx.world = createWorld(ctx))],
  ['player', (ctx.player = createPlayer(ctx))],
  ['weapons', (ctx.weapons = createWeapons(ctx))],
  ['zombies', (ctx.zombies = createZombies(ctx))],
  ['rules', (ctx.rules = createRules(ctx))],
  ['stations', (ctx.stations = createStations(ctx))],
  ['fx', (ctx.fx = createFx(ctx, manages(renderer.getContext())))],
  ['sound', (ctx.sound = createSound(ctx))],
  ['ui', (ctx.ui = createUi(ctx))],
]
const parts = named.map(([, p]) => p),
  drift = createDrift(ctx)
Object.assign(ctx.ui.on, {
  play: (mode?: 'practice') => start(undefined, undefined, mode === 'practice'),
  resume,
  restart: () => start(undefined, false, ctx.practice),
  quit,
})

const AGAIN = 60_000
let early = false,
  begun = -Infinity
const seed = Number(query.get('seed')) || 0
let screen: Screen = 'loading',
  ending = 0,
  lostContext = false,
  losses = 0
function show(next: Screen) {
  const from = screen
  if (from === next) return
  screen = next
  document.body.dataset.screen = next
  input.clear()
  input.active = next === 'play'
  if (next !== 'play') input.unlock()
  ctx.ui.show(next)
  bus.emit('screen', { screen: next, from })
}
function reset(practice = false) {
  ctx.practice = practice
  ctx.now = 0
  ending = 0
  early = false
  clock.reset()
  ctx.fx.takeStop()
  for (const p of parts) p.reset()
}
function start(
  n = seed || (Math.random() * 2 ** 32) >>> 0,
  open = screen === 'menu' && performance.now() - begun > AGAIN,
  practice = false,
) {
  if (screen === 'loading' || lostContext || changing) return
  ctx.sound.wake()
  dice.seed(n)
  reset(practice)
  bus.emit('run:start', { seed: n })
  if (screen === 'play') input.clear()
  show('play')
  input.lock()
  begun = performance.now()
  if (open && !practice) {
    const lead = (ctx.fx as CoreFx).open()
    if (lead) {
      early = true
      ctx.now = -lead
      last = performance.now()
    }
  }
  wakeLoop()
}
function resume() {
  if (screen !== 'pause' || lostContext || changing) return
  ctx.sound.wake()
  show('play')
  input.lock()
  wakeLoop()
}
function quit() {
  if (screen === 'loading' || changing) return
  reset()
  show('menu')
  wakeLoop()
}
function onPauseKey() {
  if (screen === 'play') show('pause')
  else if (screen === 'pause') resume()
}
bus.on('run:over', () => {
  if (!ending) ending = ctx.now + AFTERMATH
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopLoop()
    if (screen === 'play') show('pause')
  } else wakeLoop()
})
window.addEventListener('pageshow', () => {
  wakeLoop()
})

function takeSettings() {
  ctx.sound.setVolume(settings.volume, settings.music, settings.muted)
  if (settings.quality !== chosen) want = firstQuality()
  chosen = settings.quality
  if (!running || blind) take()
  stale = true
}
function firstQuality(): 'high' | 'low' {
  return settings.quality === 'auto' ? (isPhone() || weak(renderer.getContext()) ? 'low' : 'high') : settings.quality
}
let want = ctx.quality,
  changing = false
const curtain = document.querySelector<HTMLElement>('#moment')!
function take() {
  if (want === ctx.quality) return
  ctx.quality = want
  bus.emit('quality', { quality: want })
}
bus.on('quality', () => {
  stale = unsent = unprepared = true
  warmAt = warmBackoff = 0
})
async function change() {
  changing = true
  curtain.hidden = false
  try {
    await new Promise(done => {
      setTimeout(done, 80)
    })
    take()
    resize()
    if (ctx.quality === 'high') await assets.ready()
    await warm()
  } catch (e) {
    trouble('quality', e)
  } finally {
    changing = false
    curtain.hidden = true
    last = performance.now()
    wakeLoop()
  }
}

let stale = true,
  unsent = false,
  unprepared = false,
  warmAt = 0,
  warmBackoff = 0
const sharpness = () =>
  (ctx.fx as CoreFx).ratio(Math.max(innerWidth, 2), Math.max(innerHeight, 2), devicePixelRatio || 1)
function resize() {
  stale = false
  const w = Math.max(innerWidth, 2),
    h = Math.max(innerHeight, 2)
  renderer.setPixelRatio(sharpness())
  renderer.setSize(w, h, false)
  ctx.camera.aspect = w / h
  ctx.camera.updateProjectionMatrix()
  ctx.fx.resize()
}
addEventListener('resize', () => {
  stale = true
})

let disposing = false,
  rafId = 0,
  ready = false
function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}
function wakeLoop() {
  if (disposing || !ready || rafId || document.hidden) return
  rafId = requestAnimationFrame(t => {
    rafId = 0
    last = t
    loop(t)
  })
}
canvas.addEventListener('webglcontextlost', e => {
  if (disposing) return
  e.preventDefault()
  lostContext = true
  losses++
  if (screen === 'play') show('pause')
})
canvas.addEventListener('webglcontextrestored', () => {
  if (disposing) return
  const now = losses,
    jobs: Promise<unknown>[] = [assets.again()]
  bus.emit('graphics:restored', {
    wait: p => {
      jobs.push(p)
    },
  })
  void Promise.all(jobs).then(
    () => {
      if (now === losses) {
        lostContext = false
        stale = unsent = unprepared = true
        warmAt = warmBackoff = 0
      }
    },
    e => {
      if (now === losses) giveUp(e, 'The picture did not come back. Reload the page.')
    },
  )
})
installPageHide(window, () => {
  disposing = true
  running = false
  stopLoop()
  input.dispose()
  assets.dispose()
  disposeGraphics(ctx.scene, renderer, () => {
    for (const p of parts) p.dispose?.()
  })
})

function giveUp(e: unknown, label: string) {
  console.error(e, (e as Error).cause ?? '')
  document.body.dataset.failed = ''
  show('loading')
  ctx.ui.setProgress(assets.progress, label)
}

async function warm() {
  frame(0, false)
  const back = everything(ctx.scene)
  try {
    renderer.setRenderTarget((ctx.fx as CoreFx).target)
    const built = renderer.compileAsync(ctx.scene, ctx.camera)
    renderer.setRenderTarget(null)
    await built
  } finally {
    back()
  }
  unsent = unprepared = true
  warmAt = warmBackoff = 0
  sendAll()
}
function sendAll() {
  const wantRender = unsent,
    wantPrepare = unprepared
  if (wantRender) {
    const back = everything(ctx.scene)
    try {
      ctx.fx.render(0)
      unsent = false
    } catch (e) {
      trouble('fx.render', e)
    } finally {
      back()
    }
  }
  if (wantPrepare) {
    try {
      ;(ctx.fx as CoreFx).prepare()
      unprepared = false
    } catch (e) {
      trouble('fx.prepare', e)
    }
  }
  if (!unsent && !unprepared) warmAt = warmBackoff = 0
  else {
    warmBackoff = Math.min(warmBackoff ? warmBackoff * 2 : 1000, 10_000)
    warmAt = performance.now() + warmBackoff
  }
}

const failed = new Map<string, number>()
function trouble(name: string, e: unknown) {
  const now = performance.now()
  if (now - (failed.get(name) ?? -1e9) < 1000) return
  failed.set(name, now)
  console.error(`${name}:`, e)
}
function step() {
  input.begin()
  ctx.now += STEP
  for (const [name, p] of named)
    try {
      p.step(STEP)
    } catch (e) {
      trouble(name + '.step', e)
    }
  input.end()
  if (ending && ctx.now >= ending) {
    ending = 0
    show('over')
  }
}
let cleaverHit = false
bus.on('zombie:hit', e => {
  if (e.weapon === 'cleaver') cleaverHit = true
})
function playStep() {
  cleaverHit = false
  if (screen === 'play') step()
  return !cleaverHit
}
const OUTSIDE = new Set(['world', 'zombies', 'rules', 'stations', 'fx'])
function lead() {
  const { shot } = ctx.fx
  if (shot?.kind === 'opening') {
    ctx.now = (shot.k - 1) * shot.seconds
    return
  }
  early = false
  ctx.now = 0
  clock.reset()
  input.end()
  input.takeLook()
  if (screen === 'play') step()
}
function frame(dt: number, draw = true, real = dt) {
  const fx = ctx.fx as CoreFx,
    pressed = input.waiting
  if (screen === 'play' && !early) clock.run(dt, ctx.fx.takeStop(), ctx.fx.timeScale, pressed, playStep)
  try {
    fx.film(early ? real : dt, input.takeAny() > (early ? 0 : 1))
  } catch (e) {
    trouble('fx.film', e)
  }
  if (early) lead()
  for (const [name, p] of named)
    try {
      fx.away(OUTSIDE.has(name))
      p.frame(dt, clock.alpha)
    } catch (e) {
      trouble(name + '.frame', e)
    }
  if (screen === 'menu') drift(dt)
  if (!draw || blind || lostContext) return
  if (stale || renderer.getPixelRatio() !== sharpness()) resize()
  if ((unsent || unprepared) && screen !== 'play' && performance.now() >= warmAt) {
    const rendered = unsent
    sendAll()
    if (rendered && !unsent) (ctx.fx as CoreFx).blink()
  }
  renderer.info.reset()
  try {
    fx.away(true)
    fx.render(dt)
  } catch (e) {
    trouble('fx.render', e)
  } finally {
    fx.away(false)
  }
}
let last = 0,
  running = true
function loop(t: number) {
  rafId = 0
  if (disposing || document.hidden) return
  rafId = requestAnimationFrame(loop)
  const real = Math.max((t - last) / 1000, 0),
    dt = Math.min(real, 0.1)
  last = t
  if (!running || changing || document.hidden) return
  if (!blind && !lostContext) {
    if (screen === 'menu' || screen === 'over') want = (ctx.fx as CoreFx).wish ?? want
    if (want !== ctx.quality && screen !== 'play') {
      void change()
      return
    }
  }
  input.poll(dt)
  frame(dt, true, real)
}

function tell(label = 'Unlocking the gate') {
  ctx.ui.setProgress(Math.min(1, assets.progress * 0.85 + (started / parts.length) * 0.15), label)
}
document.body.dataset.screen = 'loading'
ctx.ui.show('loading')
tell()
try {
  await Promise.all(
    named.map(async ([name, p]) => {
      try {
        await p.init()
      } catch (e) {
        throw new Error(`${name} did not start`, { cause: e })
      }
      started++
      tell()
    }),
  )
  if (!disposing) {
    ctx.sound.setVolume(settings.volume, settings.music, settings.muted)
    reset()
    resize()
    if (!blind) {
      await warm()
      if (!disposing) reset()
    }
    assets.dropTranscoder()
    if (import.meta.env.DEV || query.has('check')) {
      const { openHatch } = await import('./core/hatch.ts')
      openHatch({
        ctx,
        parts: named,
        input,
        start,
        resume,
        quit,
        step,
        frame,
        screen: () => screen,
        setRunning: on => {
          running = on
          if (on) wakeLoop()
        },
        lost: () => lostContext,
      })
    }
    if (!disposing) {
      show('menu')
      ready = true
      wakeLoop()
    }
  }
} catch (e) {
  if (!disposing) giveUp(e, 'Something did not load. Check the connection, then reload the page.')
}
