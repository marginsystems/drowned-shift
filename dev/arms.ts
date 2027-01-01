import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { loadArms, type Arm } from '../src/weapons/arms.ts'
import { HOLDS } from '../src/weapons/holds.ts'

interface Place {
  pose: string
  at: [number, number, number]
  turn?: [number, number, number] | undefined
  seat?: boolean
  over?: boolean
}
const PISTOL: Place = { pose: 'pistol', at: [0.001, -0.034, 0], turn: [-10, 8, 0], seat: true }
const wide = (y: number, z: number, rx: number, ry: number): Place => ({
    pose: 'rifle',
    at: [0.003, y, z],
    turn: [rx, ry, 0],
    seat: true,
  }),
  stock = (y: number, rx: number): Place => ({ pose: 'stock', at: [0.003, y, 0.012], turn: [rx, 2, 0], seat: true })
const OVER: Place = { ...PISTOL, pose: 'support', turn: [-8, -8, 0], over: true },
  under = (x: number, y: number, z: number, turn: Place['turn'] = [0, 0, 0]): Place => ({
    pose: 'foreend',
    at: [x, y, z],
    turn,
    seat: true,
  })
interface Grip {
  right: Place
  left: Place
  trigger: number
  mag?: Place
}

const GRIP: Record<string, Grip> = {
  sidearm: { right: PISTOL, left: OVER, trigger: -0.019 },
  flare: { right: PISTOL, left: OVER, trigger: -0.019 },
  smg: {
    right: { ...PISTOL, at: [0.0049, -0.0346, 0.011], turn: [-2.2, -10.7, -2.2] },
    left: { pose: 'mag_hold', at: [0, -0.065, -0.136], turn: [0, -10, 0], seat: true },
    trigger: -0.03,
    mag: { pose: 'mag_hold', at: [0, -0.095, -0.1358], seat: true },
  },
  lmg: {
    right: { ...wide(0, 0, 0, 0), at: [0.0209, -0.0485, 0.0139], turn: [-7.1, 24.7, -20.1] },
    left: under(-0.012, -0.02, -0.335, [0, -20, 15]),
    trigger: -0.019,
  },
  harpoon: { right: wide(-0.04, 0.01, 2, -6), left: under(-0.012, 0.002, -0.25, [12, 0, 0]), trigger: -0.019 },
  pump: { right: stock(-0.022, -22), left: under(-0.012, -0.003, -0.375), trigger: -0.026 },
  carbine: { right: stock(-0.022, -22), left: under(-0.012, 0.002, -0.28, [0, 10, 0]), trigger: -0.024 },
  lever: { right: stock(-0.03, -20), left: under(-0.012, 0.0025, -0.3, [0, 20, 0]), trigger: -0.028 },
}

const ask = new URLSearchParams(location.search),
  id = ask.get('gun') ?? 'sidearm',
  view = ask.get('view') ?? 'eye',
  num = (name: string, or: number) => (ask.has(name) ? Number(ask.get(name)) : or)
const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  say = document.querySelector<HTMLElement>('#say')!,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }),
  scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(52, 1, 0.01, 50)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
renderer.shadowMap.enabled = true
scene.background = new THREE.Color(0x1a2226)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture
scene.environmentIntensity = 0.5
const lamp = new THREE.DirectionalLight(0xffe2c0, 2.4)
lamp.position.set(-0.6, 1.4, 0.5)
scene.add(lamp)

const files = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  gltf = (p: string) => files.loadAsync('/' + p),
  place = (p: Place) => ({
    at: V(...p.at),
    turn: new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...((p.turn ?? [0, 0, 0]).map(THREE.MathUtils.degToRad) as [number, number, number])),
    ),
  })
const arms = await loadArms({ assets: { gltf } as never, renderer }),
  grips = GRIP[id]
if (!arms || !grips) throw new Error(arms ? `no gun ${id}` : 'no arms')
const gun = (await gltf(`weapons/${id}.glb`)).scene.getObjectByName('gun')!,
  eye = new THREE.Group(),
  hold = HOLDS[id],
  sight = gun.getObjectByName('sight')!.position
gun.getObjectByName('shell')?.removeFromParent()
gun.rotation.order = 'XYZ'
eye.add(gun, arms.root)
scene.add(eye)

const at = V(0, 0, 0),
  turn = new THREE.Quaternion(),
  there = V(0, 0, 0),
  turned = new THREE.Quaternion()
const bring = (p: ReturnType<typeof place>, to: THREE.Vector3, toward: THREE.Quaternion) => {
  to.copy(p.at).applyMatrix4(gun.matrix)
  toward.copy(gun.quaternion).multiply(p.turn)
}
for (const [name, side] of [
  ['put', 'left'],
  ['hold', 'right'],
] as const) {
  const put = ask.get(name)?.split(',').map(Number)
  if (put)
    grips[side] = {
      ...grips[side],
      at: [put[0] / 1000, put[1] / 1000, put[2] / 1000],
      turn: [put[3] || 0, put[4] || 0, put[5] || 0],
    }
}
if (ask.has('from')) grips.right = { ...grips.right, pose: ask.get('from')! }
if (ask.has('hold') && grips.left.over) grips.left = { ...grips.left, at: grips.right.at, turn: grips.right.turn }
const right = place(grips.right),
  left = place(grips.left),
  mag = grips.mag && place(grips.mag),
  told: string[] = []
function fit(arm: Arm, name: string, p: Place) {
  const t = performance.now(),
    f = arm.fit(name, {
      pose: p.pose,
      ...place(p),
      gun,
      solid: p.over ? [gun, arms!.right.mesh] : [gun],
      trigger: arm.side === 'right' ? V(0, grips.trigger, -0.0465) : undefined,
      seat: p.seat,
      around: arm.side === 'right' ? ask.get('around')?.split(',').map(Number) : undefined,
    }),
    mm = (x: number) => (x * 1000).toFixed(1)
  told.push(
    `${arm.side} ${name} from ${p.pose}: ${(performance.now() - t).toFixed(0)} ms, gaps ${f.gaps.map((g, i) => (f.touches[i] ? mm(g) : `(${mm(g)})`)).join(' ')} mm${f.pull === null ? '' : `, trigger ${mm(f.pull)}`}, moved ${mm(f.seat)}`,
  )
}
const poseOf = { right: ask.get('pose') ?? 'fit', left: ask.get('left') ?? 'fit' }
function frame(dt: number, time: number) {
  const h = hold.hip,
    a = view === 'aim' ? 1 : 0,
    moving = ask.has('move'),
    sway = moving ? Math.sin(time * 1.3) : 0
  gun.position.set(a ? -sight.x : h.x, a ? -sight.y : h.y, a ? -hold.eye - sight.z : h.z)
  gun.rotation.set(a ? 0 : h.rx + sway * 0.1, a ? 0 : h.ry + sway * 0.15, a ? 0 : h.rz)
  gun.position.x += sway * 0.03
  gun.updateMatrix()
  bring(right, at, turn)
  arms!.right.take(
    poseOf.right,
    at,
    turn,
    num('closed', 1),
    moving ? Math.max(0, Math.sin(time * 6)) : num('trigger', 0),
  )
  bring(left, at, turn)
  arms!.left.take(arms!.left.has(poseOf.left) ? poseOf.left : 'open', at, turn, num('closed', 1))
  if (mag && arms!.left.has('mag') && (moving || ask.has('mag'))) {
    const k = moving ? THREE.MathUtils.smoothstep(Math.sin(time * 1.1), -0.3, 0.5) : num('mag', 1)
    bring(mag, there, turned)
    arms!.left.take('mag', there, turned, 1 - Math.sin(k * Math.PI) * 0.8, 0, k)
  }
  arms!.frame(dt)
  scene.updateMatrixWorld(true)
}
arms.right.fit('fit', { pose: grips.right.pose, ...right, gun, solid: [gun] })
frame(0, 0)
told.length = 0
fit(arms.right, 'fit', grips.right)
arms.snap()
frame(0, 0)
fit(arms.left, 'fit', grips.left)
if (grips.mag) fit(arms.left, 'mag', grips.mag)
arms.snap()
frame(0, 0)
arms.left.mesh.visible = !ask.has('alone')

if (view !== 'eye' && view !== 'aim') {
  const p = V(0, 0, 0)
  ;(ask.get('at') === 'left' ? arms.left : arms.right).bones.get('middle1')!.getWorldPosition(p)
  const from =
    {
      left: V(-1, 0.15, -0.1),
      right: V(1, 0.15, -0.1),
      below: V(-0.1, -1, 0.15),
      front: V(-0.35, 0.05, -1),
      top: V(0, 1, 0.25),
      back: V(0.1, 0.3, 1),
    }[view] ?? V(1, 0, 0)
  camera.fov = 30
  camera.position.copy(p).addScaledVector(from.applyQuaternion(gun.quaternion).normalize(), num('far', 0.55))
  camera.lookAt(p)
}
say.textContent = told.join('\n')
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
}
addEventListener('resize', resize)
resize()
let time = 0,
  last = performance.now()
if (ask.has('move'))
  renderer.setAnimationLoop(t => {
    const dt = Math.min((t - last) / 1000, 0.1)
    last = t
    time += dt
    frame(dt, time)
    renderer.render(scene, camera)
  })
Object.assign(window, { dev: { arms, gun, grips, frame, render: () => renderer.render(scene, camera) } })
document.body.dataset.ready = '1'
