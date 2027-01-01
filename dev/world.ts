// The map on its own, for its owner: walk with WASD and the mouse, 1 to 4 opens a door, T brings the tide in, N shows the ways, G what is solid.
// ?at=x,y,z,yaw,pitch puts the eye there, ?tide=0..1, ?open=1 and ?night=1..10 (the tide that has just begun) set the scene, ?quality=low. For screenshots: tools/world/shots.ts.
import * as THREE from 'three'
import { STEP, type Ctx } from '../src/contract.ts'
import { createBus } from '../src/core/bus.ts'
import { createWorld } from '../src/world/index.ts'
import { greybox } from './world-solids.ts'

const q = new URLSearchParams(location.search),
  canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  say = document.querySelector<HTMLElement>('#say')!
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
const textures = new THREE.TextureLoader()
let seed = 1961
const url = (path: string) => new URL('../' + path, location.href).href
const get = async (path: string) => {
  const r = await fetch(url(path))
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r
}
const ctx = {
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(75, 1, 0.03, 200),
  renderer,
  bus: createBus(),
  quality: q.get('quality') === 'low' ? 'low' : 'high',
  now: 0,
  random: () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  },
  assets: {
    texture: async (path: string, o?: { srgb?: boolean; repeat?: boolean }) => {
      const t = await textures.loadAsync(url(path))
      if (o?.srgb) t.colorSpace = THREE.SRGBColorSpace
      if (o?.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
      return t
    },
    gltf: async (path: string) => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
      return new GLTFLoader().loadAsync(url(path))
    },
    json: async (path: string) => (await get(path)).json() as Promise<unknown>,
    binary: async (path: string) => (await get(path)).arrayBuffer(),
    pixels: async (path: string) => createImageBitmap(await (await get(path)).blob()),
    optional: async (load: () => Promise<unknown>) => load().catch(() => null),
  },
} as unknown as Ctx
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
const world = (ctx.world = createWorld(ctx))
const t0 = performance.now()
await world.init()
const loaded = performance.now() - t0
world.reset()

const feet = world.start.position.clone(),
  eye = new THREE.Vector3(),
  speed = new THREE.Vector3(),
  step = new THREE.Vector3(),
  keys = new Set<string>()
let yaw = world.start.yaw,
  pitch = 0,
  fixed = false,
  fall = 0,
  marks: THREE.Object3D | null = null
const at = q.get('at')?.split(',').map(Number)
if (at) {
  fixed = true
  eye.set(at[0]!, at[1]!, at[2]!)
  yaw = at[3] ?? 0
  pitch = at[4] ?? 0
}
if (q.get('open')) for (const d of world.doors) world.setDoor(d.id, true)
const tide = Number(q.get('tide') ?? 0)
world.setTide(tide)
if (q.get('night')) ctx.bus.emit('tide:start', { tide: Number(q.get('night')), total: 1 })
for (let i = 0; i < 60 * 20; i++) {
  ctx.now += STEP
  world.step(STEP)
}
function ways() {
  if (marks) {
    ctx.scene.remove(marks)
    marks = null
    return
  }
  marks = new THREE.Group()
  for (const s of [
    ...world.windows.map(w => w.inside),
    ...world.perks.map(p => p.position),
    ...world.crates.map(p => p.position),
  ]) {
    const way = world.path(feet, s)
    if (way.length < 2) continue
    marks.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(way.map(p => p.clone().setY(p.y + 0.1))),
        new THREE.LineBasicMaterial({ color: 0x66ff99 }),
      ),
    )
  }
  ctx.scene.add(marks)
}
addEventListener('keydown', e => {
  if (e.repeat) return
  keys.add(e.code)
  const n = Number(e.key)
  if (n >= 1 && n <= world.doors.length) {
    const d = world.doors[n - 1]!
    open[n - 1] = !open[n - 1]
    world.setDoor(d.id, open[n - 1]!)
  }
  if (e.code === 'KeyT') world.setTide((up = up > 0.5 ? 0 : 1))
  if (e.code === 'KeyN') ways()
  if (e.code === 'KeyG') {
    if (solid) ctx.scene.remove(solid)
    solid = solid ? null : greybox()
    if (solid) ctx.scene.add(solid)
  }
})
let solid: THREE.Object3D | null = null
const open = world.doors.map(() => !!q.get('open'))
let up = tide
addEventListener('keyup', e => keys.delete(e.code))
canvas.addEventListener('click', () => {
  fixed = false
  void canvas.requestPointerLock()
})
addEventListener('mousemove', e => {
  if (document.pointerLockElement) {
    yaw -= e.movementX * 0.002
    pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.002))
  }
})
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
  ctx.camera.aspect = innerWidth / innerHeight
  ctx.camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

let last = performance.now(),
  owed = 0,
  frames = 0,
  spent = 0
renderer.setAnimationLoop(t => {
  const dt = Math.min((t - last) / 1000, 0.1)
  last = t
  owed += dt
  while (owed >= STEP) {
    owed -= STEP
    ctx.now += STEP
    world.step(STEP)
    if (fixed) continue
    const f = Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      s = Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      v = keys.has('ShiftLeft') ? 6.4 : 4.2
    speed.set(s * Math.cos(yaw) - f * Math.sin(yaw), 0, -s * Math.sin(yaw) - f * Math.cos(yaw))
    if (speed.lengthSq() > 1) speed.normalize()
    fall -= 14 * STEP
    step
      .copy(speed)
      .multiplyScalar(v * STEP)
      .setY(fall * STEP)
    if (world.move(feet, step, 0.32, 1.8).ground) fall = keys.has('Space') ? 4.6 : 0
  }
  if (!fixed) eye.copy(feet).setY(feet.y + 1.65)
  ctx.camera.position.copy(eye)
  ctx.camera.rotation.set(pitch, yaw, 0, 'YXZ')
  ctx.camera.updateMatrixWorld()
  const a = performance.now()
  world.frame(dt, owed / STEP)
  renderer.render(ctx.scene, ctx.camera)
  spent += performance.now() - a
  if (++frames % 20 === 0) {
    say.textContent =
      q.get('hud') === '0'
        ? ''
        : `${world.zoneAt(feet)}  ${feet
            .toArray()
            .map(v => v.toFixed(1))
            .join(
              ' ',
            )}\n${renderer.info.render.calls} calls  ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles  ${(spent / 20).toFixed(1)} ms  loaded in ${(loaded / 1000).toFixed(1)} s`
    spent = 0
  }
  if (frames === 30) document.body.dataset.ready = '1'
})
Object.assign(window, {
  world,
  ctx,
  info: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    textures: renderer.info.memory.textures,
    geometries: renderer.info.memory.geometries,
    loaded,
  }),
  pose: (x: number, y: number, z: number, a: number, b: number) => {
    fixed = true
    eye.set(x, y, z)
    yaw = a
    pitch = b
  },
})
