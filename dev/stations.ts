// The stations in a plain hall, without the rest of the game. Click to look round, WASD to walk. The buttons play what rules would do.
// From a script: stations.at(x, y, z, yaw, pitch) puts the camera, stations.play(seconds) runs the clock.
import * as THREE from 'three'
import { STEP, type PerkId } from '../src/contract.ts'
import { createStations } from '../src/stations/index.ts'
import { createFake } from '../test/stations/fake.ts'

const canvas = document.querySelector('canvas')!,
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
const ask = new URLSearchParams(location.search),
  dark = ask.has('dark'),
  scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(75, 1, 0.03, 100)
scene.background = new THREE.Color(0x0b1418)
camera.rotation.order = 'YXZ'
scene.add(camera)
const files = new THREE.TextureLoader(),
  fake = createFake({
    scene,
    camera,
    renderer,
    texture: p => files.loadAsync(`../${p}`),
    binary: p => fetch(`../${p}`).then(r => r.arrayBuffer()),
  })
const grey = new THREE.MeshStandardMaterial({ color: 0x59605f, roughness: 0.92 })
for (const b of fake.blocks)
  if (!b.door) {
    const s = b.max.clone().sub(b.min),
      m = new THREE.Mesh(new THREE.BoxGeometry(s.x, s.y, s.z), grey)
    m.position.copy(b.min).addScaledVector(s, 0.5)
    m.receiveShadow = m.castShadow = true
    scene.add(m)
  }
scene.add(new THREE.HemisphereLight(0x8fb0c0, 0x2a2620, dark ? 0.12 : 0.9))
for (const [x, z] of [
  [-7, -1],
  [1, -2],
  [8, -1],
  [0, 3.5],
]) {
  const l = new THREE.PointLight(0xffe2b8, dark ? 1.5 : 26, 16, 1.9)
  l.position.set(x, 3.9, z)
  scene.add(l)
}
const lamp = new THREE.SpotLight(0xffe8c8, dark ? 4 : 60, 24, 1.1, 0.6, 1.6)
lamp.position.set(-1, 4.2, 5.5)
lamp.castShadow = true
lamp.shadow.mapSize.set(2048, 2048)
lamp.shadow.bias = -0.0006
lamp.shadow.normalBias = 0.015
scene.add(lamp, lamp.target)
const night = new THREE.DirectionalLight(0x6fa0c0, 0.7)
night.position.set(-4, 5, -14)
scene.add(night)

const stations = createStations(fake.ctx)
fake.ctx.stations = stations
await stations.init()
stations.reset()
let yaw = Math.PI,
  pitch = 0,
  owed = 0,
  last = performance.now(),
  auto = !ask.has('still')
const eye = new THREE.Vector3(0, 1.65, 3),
  keys = new Set<string>()
addEventListener('keydown', e => keys.add(e.code))
addEventListener('keyup', e => keys.delete(e.code))
canvas.addEventListener('click', () => {
  void canvas.requestPointerLock()
})
addEventListener('mousemove', e => {
  if (document.pointerLockElement) {
    yaw -= e.movementX * 0.002
    pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.002))
  }
})
function size() {
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', size)
size()
function place() {
  camera.position.copy(eye)
  camera.rotation.set(pitch, yaw, 0)
  camera.updateMatrixWorld()
  fake.ctx.player.position.set(eye.x, 0, eye.z)
}
function draw(alpha = 1, dt = 0) {
  place()
  stations.frame(dt, alpha)
  renderer.render(scene, camera)
}
function step() {
  fake.ctx.now += STEP
  hold()
  stations.step(STEP)
}
// A player who holds use at a window, as rules would count it.
let nail: string | null = null
function hold() {
  const r = fake.rules
  if (!nail || r.boards.get(nail)! >= 6) {
    r.progress = 0
    r.prompt = null
    nail = null
    return
  }
  r.prompt = { id: nail, kind: 'board', label: 'Nail up a plank', cost: 0, can: true, hold: 1.1 }
  r.progress += STEP / 1.1
  if (r.progress >= 1) {
    r.progress = 0
    fake.fix(nail)
  }
}
let show: ReturnType<typeof setTimeout>[] = []
const later = (s: number, f: () => void) => show.push(setTimeout(f, s * 1000)),
  quiet = () => {
    show.forEach(clearTimeout)
    show = []
  }
function crane(weapon?: string) {
  quiet()
  fake.crate('lift', { seconds: 3.2 })
  later(3.2, () => fake.crate('roll', { weapon, seconds: 3.4 }))
  if (weapon) {
    later(6.6, () => fake.crate('offer', { weapon, seconds: 8 }))
    later(12, () => fake.crate('taken', { weapon, seconds: 2.6 }))
  } else {
    later(6.6, () => fake.crate('sunk', { seconds: 2.6 }))
    later(9.2, () =>
      fake.crate('move', { seconds: 6, at: fake.ctx.world.crates.find(c => c !== stations.crateAt)!.position }),
    )
  }
}
const PERKS: PerkId[] = ['ironbelly', 'quickhands', 'sealegs', 'secondwind']
const buttons: Record<string, () => void> = {
  'pull a plank': () => fake.tear('w2'),
  'push one in': () => fake.tear('w2', true),
  'hold use': () => {
    nail = 'w2'
  },
  'somebody at it': () => {
    if (fake.list.length) fake.list.length = 0
    else
      fake.list.push({
        id: 1,
        position: fake.ctx.world.windows[1].outside,
        yaw: 0,
        gait: 'walk',
        state: 'window',
        health: 1,
      })
  },
  'fresh boards': () => {
    for (const w of fake.rules.boards.keys()) fake.rules.boards.set(w, 6)
  },
  shutter: () => fake.open('shutter'),
  freezer: () => fake.open('freezer'),
  net: () => fake.open('net'),
  'crane: a weapon': () => crane('pump'),
  'crane: a body': () => crane(),
  'eat a tin': () => {
    const left = PERKS.find(p => !fake.rules.perks.has(p))
    if (left) fake.perk(left)
  },
  pickups: () =>
    (['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const).forEach((p, i) =>
      fake.drop(i + 1, p, new THREE.Vector3(-1.5 + i, 0, 0), 12),
    ),
  reset: () => {
    fake.rules.openDoors.clear()
    fake.rules.perks.clear()
    for (const w of fake.rules.boards.keys()) fake.rules.boards.set(w, 6)
    fake.list.length = 0
    nail = null
    quiet()
    stations.reset()
  },
}
for (const [t, f] of Object.entries(buttons)) {
  const b = document.createElement('button')
  b.textContent = t
  b.onclick = f
  document.querySelector('#bar')!.append(b)
}
if (ask.has('still')) document.querySelector<HTMLElement>('#bar')!.style.display = 'none'
renderer.setAnimationLoop(t => {
  if (!auto) return
  const dt = Math.min(0.1, (t - last) / 1000)
  last = t
  owed += dt
  const v = 3.4 * dt,
    f = Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
    r = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
  eye.x += (-Math.sin(yaw) * f + Math.cos(yaw) * r) * v
  eye.z += (-Math.cos(yaw) * f - Math.sin(yaw) * r) * v
  while (owed >= STEP) {
    owed -= STEP
    step()
  }
  draw(owed / STEP, dt)
})
Object.assign(window, {
  stations: {
    stations,
    fake,
    renderer,
    scene,
    THREE,
    camera,
    buttons,
    draw,
    at(x: number, y: number, z: number, ya: number, p = 0) {
      auto = false
      eye.set(x, y, z)
      yaw = ya
      pitch = p
      place()
    },
    /** Runs the clock without drawing. draw() shows where it got to. */
    play(seconds: number) {
      auto = false
      for (let i = 0, n = Math.round(seconds / STEP); i < n; i++) {
        step()
        stations.frame(STEP, 1)
      }
    },
    nail(id: string | null) {
      nail = id
    },
  },
})
document.body.dataset.ready = '1'
