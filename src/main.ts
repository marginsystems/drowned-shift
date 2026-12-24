// Makes the context and the parts, and runs the loop. Core owns this file; what is here is the smallest thing that runs.
import * as THREE from 'three'
import { STEP, type Ctx, type Part, type Screen } from './contract.ts'
import { createBus } from './core/bus.ts'
import { createFx } from './fx/index.ts'
import { createPlayer } from './player/index.ts'
import { createRules } from './rules/index.ts'
import { createSound } from './sound/index.ts'
import { createStations } from './stations/index.ts'
import { createUi } from './ui/index.ts'
import { createWeapons } from './weapons/index.ts'
import { createWorld } from './world/index.ts'
import { createZombies } from './zombies/index.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
const missing = () => Promise.reject(new Error('core has not landed yet'))
const ctx = {
  scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(75, 1, 0.03, 200), renderer, bus: createBus(), quality: 'high', now: 0,
  random: Math.random,
  input: { move: { x: 0, y: 0 }, takeLook: () => ({ yaw: 0, pitch: 0 }), held: () => false, pressed: () => false, device: 'mouse' },
  settings: { volume: 1, music: 0.6, muted: false, sensitivity: 1, fov: 75, shake: 1, gore: true, quality: 'auto', save() {} },
  assets: { gltf: missing, texture: missing, json: missing, binary: missing, optional: async () => null },
} as unknown as Ctx
ctx.scene.background = new THREE.Color(0x0a1216)
const parts: Part[] = [
  (ctx.world = createWorld(ctx)), (ctx.player = createPlayer(ctx)), (ctx.weapons = createWeapons(ctx)), (ctx.zombies = createZombies(ctx)),
  (ctx.rules = createRules(ctx)), (ctx.stations = createStations(ctx)), (ctx.fx = createFx(ctx)), (ctx.sound = createSound(ctx)), (ctx.ui = createUi(ctx)),
]
let screen: Screen = 'loading'
function show(next: Screen) { const from = screen; screen = next; document.body.dataset.screen = next; ctx.ui.show(next); ctx.bus.emit('screen', { screen: next, from }) }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix(); ctx.fx.resize() }
addEventListener('resize', resize)
await Promise.all(parts.map(p => p.init()))
resize(); show('menu')
let last = performance.now(), owed = 0
renderer.setAnimationLoop(t => {
  const dt = Math.min((t - last) / 1000, 0.1); last = t
  if (screen === 'play') { owed += dt; while (owed >= STEP) { owed -= STEP; ctx.now += STEP; for (const p of parts) p.step(STEP) } }
  for (const p of parts) p.frame(dt, owed / STEP)
  ctx.fx.render(dt)
})
