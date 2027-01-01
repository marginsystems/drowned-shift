// The drowned on a test level, without the rest of the game. Click to look, WASD to walk, left button shoots, right button blasts.
//   ?n=12 how many  &gait=walk|run|sprint|crawl  &boards=0..6  &seed=1  &skip=20 seconds played before the first picture
//   &cam=x,y,z,tx,ty,tz a fixed camera  &follow=1 the camera looks at the first one  &day=1 bright light  &hold=1 stop after skip
//   &shoot=head|torso|arm|leg@22.5 one shot at that second  &q=low
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { STEP, type Ctx, type Gait, type Player, type Rules } from '../src/contract.ts'
import { stubAssets, stubBus } from '../test/zombies/stubs.ts'
import { createZombies } from '../src/zombies/index.ts'
import { B } from '../src/zombies/motion.ts'
import { makeLevel } from '../test/zombies/level.ts'
const q = new URLSearchParams(location.search),
  num = (k: string, d: number) => +(q.get(k) ?? d),
  canvas = document.querySelector('canvas')!,
  text = document.querySelector<HTMLElement>('#t')!
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.setPixelRatio(num('dpr', 1))
renderer.setSize(innerWidth, innerHeight)
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(num('fov', 70), innerWidth / innerHeight, 0.03, 200),
  level = makeLevel(),
  day = q.has('day')
scene.background = new THREE.Color(day ? 0x8a9aa4 : 0x0b151b)
scene.fog = day ? null : new THREE.FogExp2(0x0b151b, 0.045)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture
scene.environmentIntensity = day ? 0.7 : num('env', 0.05)
const mats: Record<string, THREE.Material> = {
  wall: new THREE.MeshStandardMaterial({ color: 0x59615f, roughness: 0.85 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x3c4242, roughness: 0.45 }),
  table: new THREE.MeshStandardMaterial({ color: 0x8a9294, roughness: 0.35, metalness: 0.7 }),
  sill: new THREE.MeshStandardMaterial({ color: 0x4c4a44, roughness: 0.8 }),
  lintel: new THREE.MeshStandardMaterial({ color: 0x4c4a44, roughness: 0.8 }),
}
for (const b of [...level.boxes, level.door]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), mats[b.kind])
  m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2)
  m.castShadow = b.kind !== 'floor'
  m.receiveShadow = true
  scene.add(m)
}
const moon = new THREE.DirectionalLight(day ? 0xffffff : 0x7fa6c4, day ? 2.2 : 0.9)
moon.position.set(-5, 9, -12)
moon.castShadow = true
moon.shadow.mapSize.set(2048, 2048)
Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 40 })
moon.shadow.bias = -0.0004
moon.shadow.normalBias = 0.02
scene.add(moon)
if (!day)
  for (const [x, z, c, p] of [
    [0, 1.5, 0xffb469, 14],
    [9, 0, 0x8fc4ff, 9],
  ]) {
    const l = new THREE.SpotLight(c, p, 11, 1.05, 0.7, 1.6)
    l.position.set(x, 2.9, z)
    l.target.position.set(x, 0, z)
    l.castShadow = true
    l.shadow.mapSize.set(1024, 1024)
    l.shadow.bias = -0.002
    scene.add(l, l.target)
  }
let seed = num('seed', 1) >>> 0
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const keys = new Set<string>(),
  position = new THREE.Vector3(...((q.get('at')?.split(',').map(Number) ?? [0, 0, 1]) as [number, number, number]))
let hurt = 0
const player = {
  position,
  velocity: new THREE.Vector3(),
  yaw: num('yaw', 0),
  pitch: 0,
  alive: true,
  health: 100,
  maxHealth: 100,
  radius: 0.32,
  eye: (v: THREE.Vector3) => v.copy(position).setY(position.y + 1.65),
  look: (v: THREE.Vector3) =>
    v.set(
      -Math.sin(player.yaw) * Math.cos(player.pitch),
      Math.sin(player.pitch),
      -Math.cos(player.yaw) * Math.cos(player.pitch),
    ),
  hurt() {
    hurt++
  },
} as unknown as Player
const boards = new Map(level.world.windows.filter(w => w.sill > 0).map(w => [w.id, num('boards', 3)])),
  planks = new THREE.Group()
scene.add(planks)
function drawBoards() {
  planks.clear()
  for (const w of level.world.windows)
    for (let i = 0; i < (boards.get(w.id) ?? 0); i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.width + 0.25, 0.13, 0.03), mats.sill)
      m.position.set(w.position.x, w.position.y + w.sill + 0.12 + (i + 0.5) * 0.17, w.position.z)
      m.rotation.set(0, w.yaw, (i % 2 ? 1 : -1) * 0.06)
      m.castShadow = true
      planks.add(m)
    }
}
const rules = {
  tide: num('tide', 1),
  boards,
  breakBoard(id: string) {
    boards.set(id, Math.max(0, (boards.get(id) ?? 0) - 1))
    drawBoards()
    return boards.get(id)!
  },
} as unknown as Rules
const ctx = {
  scene,
  camera,
  renderer,
  bus: stubBus(),
  quality: q.get('q') ?? 'high',
  now: 0,
  random,
  world: level.world,
  player,
  rules,
  settings: { gore: !q.has('clean') },
  assets: stubAssets(q.has('captured') ? ['zombies/clips.json'] : []),
} as unknown as Ctx
const zombies = (ctx.zombies = createZombies(ctx))
await zombies.init()
drawBoards()
const n = num('n', 6),
  gait = (q.get('gait') ?? 'walk') as Gait,
  at = q.get('windows')?.split(','),
  wins = level.world.windows.filter(w => (at ? at.includes(w.id) : true))
let sent = 0
const shots = (q.get('shoot')?.split(',') ?? []).map(s => {
    const [part, t] = s.split('@')
    return { part, t: +t, done: false }
  }),
  dir = new THREE.Vector3(),
  eye = new THREE.Vector3()
const aim: Record<string, number> = { head: B.head, torso: B.spine3, arm: B.armR, leg: B.calfL }
function step() {
  ctx.now += STEP
  if (sent < n && zombies.alive < 24 && Math.floor(ctx.now * 60) % Math.round(num('every', 0.8) * 60) === 0) {
    zombies.spawn(wins[sent % wins.length], { health: num('health', 100), gait, damage: 34 })
    sent++
  }
  const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
    s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
    v = 4.2 * STEP
  if (f || s)
    level.world.move(
      position,
      dir.set(
        (-Math.sin(player.yaw) * f + Math.cos(player.yaw) * s) * v,
        0,
        (-Math.cos(player.yaw) * f - Math.sin(player.yaw) * s) * v,
      ),
      0.32,
      1.8,
    )
  zombies.step(STEP)
  for (const x of shots)
    if (!x.done && ctx.now >= x.t) {
      x.done = true
      const z = zombies.list.find(a => a.state !== 'dying') as unknown as { wp: Float32Array } | undefined
      if (z) {
        const b = aim[x.part] * 3
        player.eye(eye)
        dir
          .set(z.wp[b], z.wp[b + 1] + 0.03, z.wp[b + 2])
          .sub(eye)
          .normalize()
        shoot(num('damage', 40), num('push', 3))
      }
    }
}
function shoot(damage = 45, push = 3) {
  const h = zombies.ray(eye, dir, 60)[0],
    w = level.world.ray(eye, dir, 60)
  if (h && (!w || h.distance < w.distance)) {
    zombies.damage(h, damage, { weapon: 'sidearm', dir: dir.clone(), push, by: 'gun' })
    text.dataset.hit = h.part
  }
}
const fixed = q.get('cam')?.split(',').map(Number)
function view() {
  if (fixed) {
    camera.position.set(fixed[0], fixed[1], fixed[2])
    const z = zombies.list[0] as unknown as { wp: Float32Array } | undefined
    if (q.has('follow') && z) camera.lookAt(z.wp[9], z.wp[10] + num('lift', 0), z.wp[11])
    else camera.lookAt(fixed[3], fixed[4], fixed[5])
  } else {
    player.eye(camera.position)
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
  }
  if (q.has('face')) {
    const z = zombies.list[num('face', 0)] as unknown as { wp: Float32Array; yaw: number } | undefined
    if (z) {
      const d = num('dist', 0.9),
        a = z.yaw + num('turn', 0.3)
      camera.position.set(z.wp[15] - Math.sin(a) * d, z.wp[16] + num('up', 0.05), z.wp[17] - Math.cos(a) * d)
      camera.lookAt(z.wp[15], z.wp[16] + num('lift', 0.05), z.wp[17])
    }
  }
  camera.updateMatrixWorld()
}
const skip = num('skip', 0)
for (let i = 0; i < skip * 60; i++) step()
canvas.addEventListener('click', () => {
  if (!fixed) void canvas.requestPointerLock()
})
addEventListener('keydown', e => keys.add(e.code))
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('contextmenu', e => e.preventDefault())
addEventListener('mousemove', e => {
  if (document.pointerLockElement) {
    player.yaw -= e.movementX * 0.0022
    player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - e.movementY * 0.0022))
  }
})
addEventListener('mousedown', e => {
  if (!document.pointerLockElement) return
  player.eye(eye)
  player.look(dir)
  if (e.button === 0) shoot()
  else {
    const w = level.world.ray(eye, dir, 40)
    if (w) zombies.blast(w.point, 3.2, 300, 'harpoon')
  }
})
let last = performance.now(),
  owed = 0,
  frames = 0,
  busy = 0
Object.assign(window, { zombies, ctx, step, view, renderer, scene, camera, shoot, eye, dir })
renderer.setAnimationLoop(t => {
  const dt = Math.min((t - last) / 1000, 0.1)
  last = t
  const a = performance.now()
  if (!q.has('hold')) {
    owed += dt
    while (owed >= STEP) {
      owed -= STEP
      step()
    }
  }
  view()
  zombies.frame(dt, q.has('hold') ? 1 : owed / STEP)
  busy += (performance.now() - a - busy) * 0.05
  renderer.render(scene, camera)
  frames++
  text.textContent = `${zombies.alive} up · ${ctx.now.toFixed(1)} s · hurt ${hurt} · ${busy.toFixed(2)} ms · calls ${renderer.info.render.calls} · triangles ${(renderer.info.render.triangles / 1000) | 0}k`
  if (frames > 2) document.body.dataset.ready = '1'
})
