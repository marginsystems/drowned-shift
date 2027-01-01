// Makes the context and the parts, moves the game from screen to screen, and runs the loop.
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
import { createWorld, type CoreWorld } from './world/index.ts'
import { createZombies } from './zombies/index.ts'

const AFTERMATH = 2.6 // s of simulation between the end of a run and the screen that says so

const query = new URLSearchParams(location.search)
// ?check=blind plays without a picture, for the long runs of tools/pilot.ts.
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

// ---------------------------------------------------------------- screens
/** Milliseconds. Whoever starts again so soon wants to play. */
const AGAIN = 60_000
let early = false,
  begun = -Infinity // early: the opening plays, and the run has not begun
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
/** A new run, also from the pause and from the end of the last one. open: with the opening shot, but not for who has seen it a moment ago. */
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
}
function resume() {
  if (screen !== 'pause' || lostContext || changing) return
  ctx.sound.wake()
  show('play')
  input.lock()
}
function quit() {
  if (screen === 'loading' || changing) return
  reset()
  show('menu')
}
function onPauseKey() {
  if (screen === 'play') show('pause')
  else if (screen === 'pause') resume()
}
bus.on('run:over', () => {
  if (!ending) ending = ctx.now + AFTERMATH
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') show('pause')
})

function takeSettings() {
  ctx.sound.setVolume(settings.volume, settings.music, settings.muted)
  // Automatic starts from the guess again, and from there follows the frame time.
  if (settings.quality !== chosen) want = firstQuality()
  chosen = settings.quality
  if (!running || blind) take() // a check goes on at once, and waits for nothing
  stale = true
}
function firstQuality(): 'high' | 'low' {
  return settings.quality === 'auto' ? (isPhone() || weak(renderer.getContext()) ? 'low' : 'high') : settings.quality
}
// Another quality has other lights, and so other shaders. The graphics card builds all of it anew, which can take seconds, so it never happens
// in play: by hand in the menu or in the pause, on auto in the menu or after a run. A curtain says so as long as it takes.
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
    }) // or nobody would see the words before the work begins
    take()
    resize()
    if (ctx.quality === 'high') await assets.ready() // low let go of the pictures of the drowned close by, and they come back one after the other
    await warm()
  } catch (e) {
    trouble('quality', e)
  } finally {
    changing = false
    curtain.hidden = true
    last = performance.now()
  }
}

// ---------------------------------------------------------------- the picture's size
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
// A new size empties the canvas, so it is only taken on right before the next picture is drawn.
addEventListener('resize', () => {
  stale = true
})

// The browser may take the graphics card away at any time. three.js puts its own things back when it returns.
let disposing = false,
  rafId = 0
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
  // Until all of it is back nothing is drawn and nobody can go on, and not at all if the card was taken away once more in between.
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
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  assets.dropTranscoder()
  disposeGraphics(ctx.scene, renderer, () => {
    ;(ctx.fx as CoreFx).dispose()
    ;(ctx.world as CoreWorld).dispose()
  })
})

/** Nothing goes on from here, and the loading screen says why. */
function giveUp(e: unknown, label: string) {
  console.error(e, (e as Error).cause ?? '')
  document.body.dataset.failed = ''
  show('loading')
  ctx.ui.setProgress(assets.progress, label)
}

/** Builds the shaders of all there is, without holding up the page. Every part draws a frame first, without a picture: what it sets there, like
 *  the light all round, makes another shader. So does fx's own target beside the canvas. */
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
/** One picture with all there is, so that nothing has to go to the graphics card when it first comes into view. */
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

// ---------------------------------------------------------------- the loop
// One part that fails must not stop the others. It says so once a second at most, and the checks fail on that.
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
// Draw the blade at contact before another catch-up step can move it or the body.
let cleaverHit = false
bus.on('zombie:hit', e => {
  if (e.weapon === 'cleaver') cleaverHit = true
})
function playStep() {
  cleaverHit = false
  if (screen === 'play') step()
  return !cleaverHit
}
/** Who draws what the camera sees has it on its way during a shot. The player, the gun, the ear and the screen keep the eyes, and so
 *  do the steps: they never see that the camera was away. */
const OUTSIDE = new Set(['world', 'zombies', 'rules', 'stations', 'fx'])
/** The time before a run, while the opening plays: the sea, the rain and the lamps go by ctx.now, and nobody takes a step. At its end the run
 *  begins as it does without one. The press that ended it is forgotten, and a key that is held stays held. */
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
/** real: the time that has really gone by, where dt counts a long picture as a tenth of a second. The run goes slower on a computer that cannot
 *  follow, but nobody waits longer for it to begin: the opening takes its 5 seconds everywhere. */
function frame(dt: number, draw = true, real = dt) {
  const fx = ctx.fx as CoreFx,
    pressed = input.waiting
  if (screen === 'play' && !early) clock.run(dt, ctx.fx.takeStop(), ctx.fx.timeScale, pressed, playStep)
  // Whoever fights taps the keys to walk with all the time, and would never see the last one fall. So those end the opening only.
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
  } // the eye saw every lamp at once there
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
  if (disposing) return
  rafId = requestAnimationFrame(loop)
  const real = Math.max((t - last) / 1000, 0),
    dt = Math.min(real, 0.1)
  last = t
  if (!running || changing) return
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

// ---------------------------------------------------------------- getting going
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
      await warm() // now, behind the loading screen, and not at the first shot
      if (!disposing) reset() // the eye has got used to a picture that nobody sees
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
        },
        lost: () => lostContext,
      })
    }
    if (!disposing) {
      show('menu')
      rafId = requestAnimationFrame(t => {
        last = t
        loop(t)
      })
    }
  }
} catch (e) {
  if (!disposing) giveUp(e, 'Something did not load. Check the connection, then reload the page.')
}
