// A place to try the player and the weapons while the other parts are stubs: npm run dev, then /dev/player.html.
// Click to play. Mouse, WASD, shift, ctrl, space, R, V, Q, 1 and 2 for the slots; 3 to 0 give a weapon. tools/weapons/look.ts drives it for pictures.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { STEP, type Assets } from '../src/contract.ts'
import { createPlayer } from '../src/player/index.ts'
import { createWeapons } from '../src/weapons/index.ts'
import { box, createStage } from '../test/player/room.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  say = document.querySelector<HTMLElement>('#say')!,
  cross = [...document.querySelectorAll<HTMLElement>('#cross i')]
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const boxes = [
  box(-12, -1, -24, 12, 0, 8),
  box(-12, 0, -24.2, 12, 5, -24, 'brick'),
  box(-12, 0, 8, 12, 5, 8.2, 'brick'),
  box(-12.2, 0, -24, -12, 5, 8, 'brick'),
  box(12, 0, -24, 12.2, 5, 8, 'brick'),
  box(-12, 5, -24, 12, 5.2, 8),
  box(-7, 0, -8, -4, 0.92, -4, 'metal'),
  box(4, 0, -12, 6, 1.2, -10, 'wood'),
  box(3, 0, -4, 7, 0.2, 0),
  box(3, 0, -4, 7, 0.4, -1),
  box(3, 0, -4, 7, 0.6, -2),
  box(-3, 0, -18, -2.6, 5, -17.6, 'metal'),
]
const { ctx, keys, dummies } = createStage(
  boxes,
  [V(0, 0, -6), V(-1.6, 0, -9), V(1.4, 0, -9), V(1.5, 0, -10.2), V(0.2, 0, -16), V(-5, 0, -13)],
  V(0, 0, 2),
  500,
)
const renderer = (ctx.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
const { scene, camera, bus } = ctx
scene.background = new THREE.Color(0x05090c)
scene.fog = new THREE.Fog(0x05090c, 12, 34)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture
scene.environmentIntensity = 0.28
scene.add(new THREE.HemisphereLight(0x8fb4c4, 0x2a2118, 0.35))
for (const [x, z, color, power] of [
  [-1.5, 0.6, 0xffc58a, 34],
  [2.5, -9, 0xffb877, 40],
  [-7, -16, 0x9cc7ff, 40],
] as const) {
  const l = new THREE.SpotLight(color, power, 16, 1.05, 0.5, 1.6)
  l.position.set(x, 4.6, z)
  l.target.position.set(x, 0, z - 0.6)
  l.castShadow = true
  l.shadow.mapSize.set(1024, 1024)
  l.shadow.bias = -0.0006
  scene.add(l, l.target)
}
const paint = { concrete: 0x6b6f6c, metal: 0x596469, wood: 0x6a4a30, brick: 0x5d4a42 } as Record<string, number>
for (const b of boxes) {
  const size = b.max.clone().sub(b.min),
    m = new THREE.Mesh(
      new THREE.BoxGeometry(size.x, size.y, size.z),
      new THREE.MeshStandardMaterial({
        color: paint[b.surface],
        roughness: b.surface === 'metal' ? 0.4 : 0.85,
        metalness: b.surface === 'metal' ? 0.8 : 0,
      }),
    )
  m.position.copy(b.min).add(b.max).multiplyScalar(0.5)
  m.castShadow = m.receiveShadow = true
  scene.add(m)
}
const shapes = dummies.list.map(d => {
  const g = new THREE.Group(),
    m = new THREE.MeshStandardMaterial({ color: 0x56645a, roughness: 0.6 })
  g.add(
    new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), m),
    new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.32, 6, 18), m),
    new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 6, 18), m),
  )
  g.children.forEach((c, i) => {
    c.position.y = [1.62, 1.15, 0.42][i]
    c.castShadow = c.receiveShadow = true
  })
  g.position.copy(d.at)
  scene.add(g)
  return { g, m }
})
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
ctx.assets = {
  gltf: p => gltf.loadAsync('/' + p),
  texture: p => new THREE.TextureLoader().loadAsync('/' + p),
  json: async p => (await fetch('/' + p)).json() as Promise<unknown>,
  binary: async p => (await fetch('/' + p)).arrayBuffer(),
  pixels: async p => createImageBitmap(await (await fetch('/' + p)).blob()),
  optional: async () => null,
} as Assets

// What src/fx will do much better: a light and a mark, so that a shot can be seen.
const flash = new THREE.PointLight(0xffc27a, 0, 14, 1.8),
  marks: THREE.Mesh[] = []
scene.add(flash)
const spark = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2ac }))
spark.visible = false
scene.add(spark)
let glow = 0,
  clicked = 0,
  latency = 0,
  late = 0,
  lit = false,
  kills = 0
bus.on('weapon:fire', e => {
  glow = 1
  flash.position.copy(e.muzzle)
  spark.position.copy(e.muzzle)
  lit = clicked > 0
})
bus.on('weapon:impact', e => {
  const m =
    marks.length < 60
      ? new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), new THREE.MeshBasicMaterial({ color: 0x101312 }))
      : marks.shift()!
  marks.push(m)
  m.position.copy(e.point).addScaledVector(e.normal, 0.004)
  m.lookAt(m.position.clone().add(e.normal))
  scene.add(m)
})
bus.on('zombie:die', () => kills++)

ctx.player = createPlayer(ctx)
ctx.weapons = createWeapons(ctx)
ctx.rules = { perks: new Set() } as never
ctx.fx = { hitStop() {} } as never
ctx.sound = {} as never
await Promise.all([ctx.player.init(), ctx.weapons.init()])
bus.emit('screen', { screen: 'play', from: 'menu' })

const bound: Record<string, string> = {
    ShiftLeft: 'sprint',
    ControlLeft: 'crouch',
    KeyC: 'crouch',
    Space: 'jump',
    KeyR: 'reload',
    KeyV: 'melee',
    KeyQ: 'swap',
    KeyE: 'use',
    Digit1: 'slot1',
    Digit2: 'slot2',
  },
  wasd = new Set<string>()
const steer = () => {
  keys.input.move.x = +wasd.has('KeyD') - +wasd.has('KeyA')
  keys.input.move.y = +wasd.has('KeyW') - +wasd.has('KeyS')
}
const guns = Object.keys(ctx.weapons.stats)
addEventListener('keydown', e => {
  if (e.repeat) return
  if ('KeyWKeyAKeySKeyD'.includes(e.code)) {
    wasd.add(e.code)
    steer()
  } else if (bound[e.code]) keys.press(bound[e.code])
  else if (e.code.startsWith('Digit')) {
    const g = guns[(+e.code[5] + 7) % 10]
    if (g) ctx.weapons.give(g)
  }
})
addEventListener('keyup', e => {
  wasd.delete(e.code)
  steer()
  if (bound[e.code]) keys.release(bound[e.code])
})
addEventListener('mousemove', e => {
  if (document.pointerLockElement) {
    keys.look.yaw -= e.movementX * 0.0022
    keys.look.pitch -= e.movementY * 0.0022
  }
})
canvas.addEventListener('mousedown', e => {
  if (!document.pointerLockElement && !dev.hold) {
    void canvas.requestPointerLock()
    return
  }
  if (e.button === 0) {
    clicked = e.timeStamp
    late = 0
    keys.press('fire')
  } else keys.press('aim')
})
addEventListener('mouseup', e => keys.release(e.button === 0 ? 'fire' : 'aim'))
addEventListener('contextmenu', e => e.preventDefault())
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

let owed = 0
const record: [ms: number, late: number][] = []
function advance(dt: number, paint = true) {
  owed += dt
  while (owed >= STEP - 1e-9) {
    owed -= STEP
    ctx.now += STEP
    ctx.player.step(STEP)
    ctx.weapons.step(STEP)
  }
  ctx.player.frame(dt, owed / STEP)
  ctx.weapons.frame(dt, owed / STEP)
  flash.intensity = glow * 26
  spark.visible = glow > 0.5
  glow *= Math.exp(-dt * 38)
  if (glow < 0.02) glow = 0
  dummies.list.forEach((d, i) => {
    d.flash = Math.max(0, d.flash - dt * 6)
    shapes[i].m.emissive.setRGB(d.flash * 0.5, d.flash * 0.06, 0)
    shapes[i].g.visible = d.health > 0
  })
  if (!paint) return
  renderer.render(scene, camera)
  // From the click to the frame that shows the flash being handed to the screen, and how many frames went by without it.
  if (lit) {
    latency = performance.now() - clicked
    clicked = 0
    lit = false
    record.push([latency, late])
  } else if (clicked) late++
  const w = ctx.weapons,
    s = w.slots[w.active],
    gap = ((Math.tan(w.spread) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * innerHeight) / 2 + 2
  cross.forEach((c, i) => {
    const a = i < 2,
      sign = i % 2 ? 1 : -1
    c.style.cssText = `width:${a ? 8 : 1.5}px;height:${a ? 1.5 : 8}px;left:${a ? (sign > 0 ? gap : -gap - 8) : -0.75}px;top:${a ? -0.75 : sign > 0 ? gap : -gap - 8}px;opacity:${(1 - w.aiming) * 0.8}`
  })
  say.textContent = `${s ? w.stats[s.id].name : ''}  ${s?.mag} / ${s?.reserve}   health ${Math.round(ctx.player.health)}   speed ${Math.hypot(ctx.player.velocity.x, ctx.player.velocity.z).toFixed(1)}   kills ${kills}   click to flash ${latency.toFixed(1)} ms`
}
/** For pictures: hold the clock and move it by hand. */
const dev = {
  hold: false,
  run(n: number) {
    for (let i = 0; i < n; i++) advance(1 / 60, i === n - 1)
  },
  ctx,
  keys,
  dummies,
  advance,
  record,
  clean() {
    say.hidden = true
  },
}
Object.assign(window, { dev })
if (new URLSearchParams(location.search).has('hold')) {
  dev.hold = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
}
let last = performance.now()
renderer.setAnimationLoop(t => {
  const dt = Math.min((t - last) / 1000, 0.1)
  last = t
  if (!dev.hold && dt > 0) advance(dt)
})
document.body.dataset.ready = '1'
