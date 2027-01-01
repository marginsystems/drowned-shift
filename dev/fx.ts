// Every effect against a test room, while the other parts are stubs. Open /dev/fx.html, press the buttons.
import * as THREE from 'three'
import { STEP, type Ctx, type Hit, type Surface } from '../src/contract.ts'
import { createBus } from '../src/core/bus.ts'
import { createClock } from '../src/core/clock.ts'
import { createDice } from '../src/core/random.ts'
import { DEFAULTS } from '../src/core/settings.ts'
import { createFx } from '../src/fx/index.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  renderer = new THREE.WebGLRenderer({ canvas })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(75, 1, 0.03, 200)
scene.background = new THREE.Color(0x05080a)
scene.fog = new THREE.FogExp2(0x0a1216, 0.035)
scene.add(camera, new THREE.HemisphereLight(0x8fb0c8, 0x2a241c, 0.35))
const lamp = new THREE.SpotLight(0xffd9a0, 60, 14, 1, 0.6)
lamp.position.set(-1, 3.6, -3)
lamp.target.position.set(-1, 0, -4)
lamp.castShadow = true
scene.add(lamp, lamp.target)
const solid: THREE.Mesh[] = []
const slab = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: number,
  surface: Surface,
  metalness = 0,
  roughness = 0.9,
) => {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, metalness, roughness }),
  )
  m.position.set(x, y, z)
  m.userData.surface = surface
  m.castShadow = m.receiveShadow = true
  scene.add(m)
  solid.push(m)
  m.updateMatrixWorld()
}
slab(16, 0.2, 16, 0, -0.1, -4, 0x6b6b66, 'concrete')
slab(16, 0.2, 16, 0, 4.1, -4, 0x4a4a48, 'concrete')
const kinds: [Surface, number, number, number][] = [
  ['concrete', 0x7d7a72, 0, 0.9],
  ['metal', 0x8d9498, 0.9, 0.42],
  ['wood', 0x8a6a48, 0, 0.85],
  ['brick', 0x7c4636, 0, 0.95],
  ['ice', 0xa9c4d4, 0, 0.3],
  ['glass', 0x5b7880, 0, 0.1],
  ['flesh', 0x9a7a70, 0, 0.5],
  ['water', 0x16262c, 0, 0.1],
]
kinds.forEach(([s, color, m, r], i) => slab(1.5, 4, 0.2, -5.6 + i * 1.6, 2, -7, color, s, m, r))
slab(0.2, 4, 16, -8, 2, -4, 0x7d7a72, 'concrete')
slab(0.2, 4, 16, 8, 2, -4, 0x7d7a72, 'concrete')

const caster = new THREE.Raycaster(),
  bus = createBus(),
  dice = createDice(5),
  eye = new THREE.Vector3(0, 1.65, 0)
let zone = 'packing'
const none = () => {}
const ctx = {
  scene,
  camera,
  renderer,
  bus,
  settings: { ...DEFAULTS, quality: 'high', save: none },
  quality: 'high',
  now: 0,
  random: dice.random,
  world: {
    light: none,
    zoneAt: () => zone,
    ray(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null {
      caster.set(o, d)
      caster.far = max
      const h = caster.intersectObjects(solid, false)[0]
      return h
        ? {
            point: h.point,
            normal: h.face!.normal.clone(),
            distance: h.distance,
            surface: h.object.userData.surface as Surface,
          }
        : null
    },
  },
  player: {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    health: 100,
    maxHealth: 100,
    alive: true,
    eye: (o: THREE.Vector3) => o.copy(eye),
    look: (o: THREE.Vector3) => o.set(0, 0, -1),
  },
  zombies: { alive: 1 },
  rules: {},
  // Only how fast each gun shoots counts here: it says how much a shot lights the room.
  weapons: {
    stats: { sidearm: { rpm: 400 }, smg: { rpm: 840 }, lmg: { rpm: 560 }, lever: { rpm: 76 }, pump: { rpm: 72 } },
  },
} as unknown as Ctx
const fx = createFx(ctx)
await fx.init()
bus.emit('screen', { screen: 'play', from: 'menu' })
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  fx.resize()
}
addEventListener('resize', resize)
camera.position.copy(eye)
resize()

const fill = new THREE.PointLight(0xdfe8ff, 9, 12, 2)
fill.position.set(0, 3, -4.5)
scene.add(fill)
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
let id = 0
/** Aims at a point on the far wall. */
function shoot(x: number, y: number, weapon = 'sidearm') {
  const muzzle = v(0.16, 1.5, -0.55),
    dir = v(x, y, -6.9).sub(eye).normalize()
  const eject = v(0.17, 1.52, -0.3),
    byHand = weapon === 'pump' || weapon === 'lever'
  bus.emit('weapon:fire', { weapon, origin: eye.clone(), dir, muzzle, eject: byHand ? undefined : eject })
  if (byHand) setTimeout(() => bus.emit('weapon:cycle', { weapon, eject }), 300)
  const hit = ctx.world.ray(eye, dir, 50)
  if (hit) bus.emit('weapon:impact', { point: hit.point, normal: hit.normal, surface: hit.surface, weapon })
}
const acts: Record<string, () => void> = {
  shoot: () => kinds.forEach((_, i) => shoot(-5.6 + i * 1.6 + (dice.random() - 0.5) * 0.9, 1.2 + dice.random() * 1.2)),
  one: () => shoot(-1.2, 1.7),
  near: () => {
    eye.set(-3.4, 1.6, -5.2)
    camera.position.copy(eye)
  },
  row: () => {
    for (let i = 0; i < 6; i++) shoot(-4.9 + i * 0.6, 1.3 + (i % 3) * 0.3)
  },
  far: () => {
    eye.set(1.2, 1.6, -5.2)
    camera.position.copy(eye)
  },
  rowB: () => {
    for (let i = 0; i < 6; i++) shoot(-0.2 + i * 0.55, 1.3 + (i % 3) * 0.3)
  },
  pump: () => {
    for (let i = 0; i < 8; i++) shoot((dice.random() - 0.5) * 1.6 - 4, 1.4 + dice.random() * 1.2, 'pump')
  },
  flare: () => {
    shoot(2.4, 1.2, 'flare')
    bus.emit('blast', { at: v(2.4, 1.2, -6.8), radius: 3.5, weapon: 'flare' })
  },
  knife: () => {
    for (let i = 0; i < 8; i++) {
      const hit = ctx.world.ray(
        eye,
        v(-5.6 + i * 1.6, 1.5, -6.9)
          .sub(eye)
          .normalize(),
        50,
      )
      if (hit) bus.emit('weapon:impact', { ...hit, weapon: 'knife' })
    }
  },
  hit: () =>
    bus.emit('zombie:hit', {
      id: ++id,
      part: 'torso',
      damage: 40,
      point: v(-0.6, 1.2, -3),
      dir: v(0.05, 0, -1),
      weapon: 'sidearm',
      lethal: true,
    }),
  gib: () =>
    bus.emit('zombie:die', {
      id: ++id,
      part: 'head',
      point: v(-1, 1.6, -3.4),
      dir: v(0.2, 0, -1),
      weapon: 'pump',
      by: 'gun',
      gibbed: true,
    }),
  board: () => bus.emit('board:break', { window: 'w', left: 3, at: v(1.5, 1.6, -4), dir: v(0, 0, 1) }),
  door: () => bus.emit('door:open', { door: 'd', at: v(0, 0, -4) }),
  hurt: () => {
    bus.emit('player:hurt', { damage: 34, health: 60, from: v(-2, 0, 0.4) })
  },
  low: () => {
    ctx.player.health = ctx.player.health < 50 ? 100 : 15
  },
  sea: () => {
    zone = 'slipway'
  },
  cold: () => {
    zone = 'cold'
  },
  inside: () => {
    zone = 'packing'
  },
  clear: () => bus.emit('tide:clear', { tide: 1, slack: 12 }),
  over: () => bus.emit('run:over', { tide: 1, kills: 1, headshots: 0, scrip: 0, seconds: 9 }),
  gore: () => {
    ctx.settings.gore = !ctx.settings.gore
  },
  quality: () => {
    ctx.quality = ctx.quality === 'high' ? 'low' : 'high'
    bus.emit('quality', { quality: ctx.quality })
    fx.resize()
  },
  reset: () => {
    ctx.now = 0
    fx.reset()
  },
}
const keys = document.querySelector('#keys')!
for (const [name, act] of Object.entries(acts)) {
  const b = document.createElement('button')
  b.textContent = name
  b.onclick = act
  keys.append(b)
}

const clock = createClock()
let last = performance.now(),
  held = false
function advance(dt: number) {
  for (let n = clock.advance(dt, fx.takeStop(), fx.timeScale); n--;) {
    ctx.now += STEP
    fx.step(STEP)
  }
  fx.frame(dt, clock.alpha)
}
renderer.setAnimationLoop(t => {
  const dt = Math.min(Math.max((t - last) / 1000, 0), 0.1)
  last = t
  if (held) return
  advance(dt)
  fx.render(dt)
})
Object.assign(window, {
  dev: {
    acts,
    ctx,
    fx,
    hold: () => {
      held = true
    },
    run(s: number) {
      for (let i = Math.round(s * 60); i--;) advance(STEP)
      fx.render(STEP)
    },
  },
})
