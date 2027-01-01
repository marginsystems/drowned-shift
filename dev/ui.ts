// The interface with a pretend game behind it. ?screen=menu|play|pause|over|settings|loading shows one of them, and the
// tests in tools/ui drive it through window.fake. ?thumbs shows the touch controls. Not part of the build.
import * as THREE from 'three'
import type { Ctx, Habit, PerkId, PickupId, Screen } from '../src/contract.ts'
import { createBus } from '../src/core/bus.ts'
import { createUi } from '../src/ui/index.ts'

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const stat = (id: string, name: string, mag: number, reserve: number) => ({ id, name, mag, reserve })
const query = new URLSearchParams(location.search),
  fed: unknown[][] = []
const ctx = {
  bus: createBus(),
  camera: new THREE.PerspectiveCamera(75, innerWidth / innerHeight),
  now: 0,
  quality: 'high',
  random: Math.random,
  input: {
    device: query.has('thumbs') ? 'touch' : 'mouse',
    touch: {
      move: (x: number, y: number) => fed.push(['move', x, y]),
      look: (x: number, y: number) => fed.push(['look', x, y]),
      press: (a: string, down: boolean) => {
        fed.push([a, down])
        if (a === 'pause' && down) show(screen === 'play' ? 'pause' : 'play')
      },
    },
  },
  zombies: { alive: 0, list: [] },
  settings: {
    volume: 0.8,
    music: 0.6,
    muted: false,
    sensitivity: 1,
    fov: 75,
    shake: 1,
    gore: true,
    quality: 'auto',
    fewerFlashes: false,
    cinematic: true,
    save() {},
  },
  fx: { shot: null as Ctx['fx']['shot'], timeScale: 1 },
  player: { position: v(), yaw: 0, health: 100, maxHealth: 100 },
  weapons: {
    stats: {
      sidearm: stat('sidearm', 'Foreman', 9, 72),
      pump: stat('pump', 'Gutter', 6, 36),
      lmg: stat('lmg', 'Net Hauler', 120, 240),
    },
    slots: [{ id: 'sidearm', mag: 9, reserve: 72 }, null],
    active: 0,
    aiming: 0,
    spread: 0.02,
    reloading: 0,
  },
  rules: {
    tide: 0,
    phase: 'slack',
    left: 0,
    scrip: 500,
    kills: 0,
    headshots: 0,
    perks: new Set<PerkId>(),
    boards: new Map(),
    openDoors: new Set(),
    buffs: new Map<PickupId, number>(),
    prompt: null,
    progress: 0,
    special: null,
    best: { tide: 6, scrip: 5210 },
  },
  sound: { setVolume() {} },
} as unknown as Ctx & { rules: { perks: Set<PerkId>; buffs: Map<PickupId, number> } }
const ui = (ctx.ui = createUi(ctx))
let screen: Screen = 'loading',
  running = true
function show(next: Screen) {
  const from = screen
  screen = next
  document.body.dataset.screen = next
  ui.show(next)
  ctx.bus.emit('screen', { screen: next, from })
}
function start() {
  ctx.now = 0
  const r = ctx.rules
  Object.assign(r, {
    tide: 0,
    phase: 'slack',
    left: 0,
    scrip: 500,
    kills: 0,
    headshots: 0,
    prompt: null,
    progress: 0,
    special: null,
  })
  r.perks.clear()
  r.buffs.clear()
  Object.assign(ctx.player, { health: 100, maxHealth: 100 })
  ui.reset()
  ctx.bus.emit('run:start', { seed: 1 })
  show('play')
}
Object.assign(ui.on, { play: start, resume: () => show('play'), restart: start, quit: () => show('menu') })
/** One step of the pretend game, with drawing, without waiting. */
function run(seconds: number) {
  for (let t = 0; t < seconds - 1e-6; t += 1 / 60) {
    if (screen === 'play') ctx.now += 1 / 60
    ui.frame(1 / 60, 0)
  }
}

const fake = {
  ctx,
  ui,
  show,
  start,
  run,
  v,
  fed,
  hold() {
    running = false
  },
  tide(n: number, total: number) {
    Object.assign(ctx.rules, { tide: n, phase: 'rising', left: total })
    ctx.bus.emit('tide:start', { tide: n, total })
  },
  clear(slack = 12, learned?: Habit) {
    Object.assign(ctx.rules, { phase: 'slack', left: 0 })
    ctx.bus.emit('tide:clear', { tide: ctx.rules.tide, slack, learned })
  },
  /** A run of some tides, played in no time. */
  shift(tides: number) {
    start()
    for (let n = 1; n <= tides; n++) {
      fake.tide(n, 6 + 4 * n)
      run(40 + n * 21)
      const k = n === tides ? 9 : 6 + 4 * n
      ctx.rules.kills += k
      ctx.rules.headshots += k >> 2
      ctx.rules.left -= k
      run(0.1)
      if (n < tides) {
        fake.clear()
        run(12)
      }
    }
  },
  /** Everything the HUD can show at once. */
  busy() {
    fake.shift(4)
    const r = ctx.rules
    r.scrip = 1240
    r.perks.add('ironbelly').add('quickhands').add('secondwind')
    r.buffs.set('doublescrip', 21.4)
    Object.assign(ctx.player, { health: 88, maxHealth: 200 })
    ctx.weapons.slots[1] = { id: 'pump', mag: 2, reserve: 24 }
    ctx.weapons.active = 1
    ctx.weapons.spread = 0.055
    r.prompt = { id: 'x', kind: 'door', label: 'Raise the shutter to the cold store', cost: 1500, can: false, hold: 0 }
    r.special = 'fog'
    ctx.bus.emit('pickup:take', { id: 1, pickup: 'doublescrip', at: v() })
    ctx.bus.emit('player:hurt', { damage: 34, health: 88, from: v(5, 0, 2) })
    ctx.bus.emit('scrip', { amount: 110, total: 1240, reason: 'headshot' })
    ctx.bus.emit('zombie:die', { id: 1, part: 'head', point: v(), dir: v(), weapon: 'pump', by: 'gun', gibbed: false })
    run(0.05)
  },
  /** One more in a row, and the end of it with what it paid. */
  combo(count: number, seconds = 3) {
    ctx.bus.emit('combo', { count, at: v(), seconds })
  },
  comboOver(count: number) {
    const amount = Math.max(0, count - 2) * 10
    ctx.bus.emit('combo', { count, at: v(), over: true })
    if (amount) {
      ctx.rules.scrip += amount
      ctx.bus.emit('scrip', { amount, total: ctx.rules.scrip, reason: 'combo' })
    }
  },
  /** The camera goes away, or comes back. */
  shot(on = true, kind = 'last', k = 0) {
    ctx.fx.shot = on ? { kind, seconds: kind === 'opening' ? 5 : 2.5, k } : null
  },
  over() {
    const r = ctx.rules
    r.best = { tide: Math.max(6, r.tide), scrip: 8420 }
    ctx.bus.emit('run:over', {
      tide: r.tide,
      kills: r.kills,
      headshots: r.headshots,
      scrip: 8420,
      seconds: ctx.now,
      streak: 23,
      combo: 14,
      left: 3,
      before: { tide: 11, scrip: 9120, streak: 31 },
      blow: { by: 'sprint', near: 6, behind: true },
    })
    show('over')
  },
}
export type Fake = typeof fake
Object.assign(window, { fake })

ui.setProgress(0.62, 'Hanging the fish')
void ui.init()
const want = query.get('screen') ?? 'menu'
if (want === 'play') fake.busy()
else if (want === 'over') {
  fake.shift(9)
  fake.over()
} else if (want === 'pause') {
  fake.busy()
  show('pause')
} else if (want === 'settings') {
  show('menu')
  ;[...document.querySelectorAll('button')].find(b => b.textContent === 'Settings')!.click()
} else if (want === 'controls') {
  show('menu')
  ;[...document.querySelectorAll('button')].find(b => b.textContent === 'Controls')!.click()
} else if (want !== 'loading') show('menu')
let last = performance.now()
requestAnimationFrame(function loop(t) {
  const dt = Math.min(0.1, (t - last) / 1000)
  last = t
  if (running) {
    if (screen === 'play') ctx.now += dt
    ui.frame(dt, 0)
  }
  requestAnimationFrame(loop)
})
