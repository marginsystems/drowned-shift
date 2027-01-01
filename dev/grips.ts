// Every grip of public/weapons/arms.glb around the thing it was made for (tools/weapons/hands/README.md): npm run dev, then /dev/grips.html?grip=bolt.
// The whole picture is what the player sees. The two small ones look at the same hand from its two sides.
//   &trigger=0..1, &closed=0..1   as in dev/arms.html
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadArms, type Side } from '../src/weapons/arms.ts'

const steel = new THREE.MeshStandardMaterial({ color: 0x4a5054, metalness: 0.9, roughness: 0.42 }),
  brass = new THREE.MeshStandardMaterial({ color: 0xa8843c, metalness: 1, roughness: 0.35 }),
  wood = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.6 })
type V3 = [number, number, number]
/** In millimetres, like the table of the README. `tilt`: degrees that the foot is swung back. */
function box(at: V3, size: V3, r: number, paint = steel, tilt = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(size[0] / 1000, size[1] / 1000, size[2] / 1000, 5, r / 1000), paint)
  m.position.set(at[0] / 1000, at[1] / 1000, at[2] / 1000)
  m.rotation.x = -THREE.MathUtils.degToRad(tilt)
  return m
}
function rod(a: V3, b: V3, r: number, paint = steel) {
  const p = new THREE.Vector3(...a).divideScalar(1000),
    q = new THREE.Vector3(...b).divideScalar(1000),
    m = new THREE.Mesh(new THREE.CylinderGeometry(r / 1000, r / 1000, p.distanceTo(q), 40), paint)
  m.position.lerpVectors(p, q, 0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize())
  return m
}
const guard = () => [rod([0, -8, -32], [0, -8, -74], 2.5), rod([0, -8, -74], [0, 24, -80], 2.5)],
  trigger = () => box([0, 9, -41], [8, 22, 7], 2.5)
const pistol = () => [
    box([0, -30, 9], [30, 104, 48], 11, wood, 14),
    box([0, 34, -52], [26, 26, 190], 4),
    ...guard(),
    trigger(),
  ],
  rifle = () => [
    box([0, -34, 12], [36, 104, 46], 13, wood, 22),
    box([0, 36, -60], [44, 34, 230], 6),
    ...guard(),
    trigger(),
  ]
interface Shown {
  side: Side
  things: () => THREE.Mesh[]
  /** Where the grip point is, from the eye, and how it is turned, in degrees. */ at: V3
  turn?: V3
  other?: string
}
const LONG: V3 = [0.04, -0.13, -0.42],
  NEAR: V3 = [0.0, -0.09, -0.36]
const GRIPS: Record<string, Shown> = {
  pistol: { side: 'right', things: pistol, at: LONG, turn: [6, 14, 0] },
  pistol_trigger: { side: 'right', things: pistol, at: LONG, turn: [6, 14, 0] },
  support: { side: 'left', things: pistol, at: LONG, turn: [6, 14, 0], other: 'pistol' },
  rifle: { side: 'right', things: rifle, at: LONG, turn: [6, 14, 0] },
  rifle_trigger: { side: 'right', things: rifle, at: LONG, turn: [6, 14, 0] },
  stock: { side: 'right', things: rifle, at: LONG, turn: [6, 14, 0] },
  stock_trigger: { side: 'right', things: rifle, at: LONG, turn: [6, 14, 0] },
  foreend: {
    side: 'left',
    things: () => [rod([0, 0, 110], [0, 0, -110], 22, wood)],
    at: [0.02, -0.12, -0.46],
    turn: [6, 14, 0],
  },
  mag_hold: { side: 'left', things: () => [box([0, -20, 0], [26, 170, 62], 4)], at: NEAR, turn: [10, -20, 10] },
  mag_push: { side: 'left', things: () => [box([0, 60, 0], [26, 120, 62], 4)], at: NEAR, turn: [10, 30, 14] },
  bolt: {
    side: 'right',
    things: () => [
      rod([-46, 0, 0], [0, 0, 0], 4.5),
      new THREE.Mesh(new THREE.SphereGeometry(0.0085, 32, 24), steel),
      box([-60, 0, -20], [32, 40, 200], 8),
    ],
    at: [0.04, -0.07, -0.36],
    turn: [8, 18, 0],
  },
  cartridge: {
    side: 'left',
    things: () => [rod([0, 0, 30], [0, 0, -18], 6, brass), rod([0, 0, -18], [0, 0, -42], 4.5)],
    at: NEAR,
    turn: [12, -10, 165],
  }, // round, so it can be turned around itself until the arm comes from below
  shell_push: {
    side: 'left',
    things: () => [
      rod([0, 0, 24], [0, 0, -32], 10, new THREE.MeshStandardMaterial({ color: 0x8c2a22, roughness: 0.5 })),
      rod([0, 0, 32], [0, 0, 24], 10.4, brass),
    ],
    at: NEAR,
    turn: [14, -24, 0],
  },
  lever: { side: 'right', things: () => [rod([0, 90, 0], [0, -90, 0], 8)], at: NEAR, turn: [10, 10, 0] },
  break_open: {
    side: 'left',
    things: () => [box([0, 0, 0], [48, 42, 200], 16, wood)],
    at: [0.02, -0.12, -0.44],
    turn: [-14, 14, 0],
  },
  knife: {
    side: 'right',
    things: () => [box([0, 0, 0], [22, 30, 130], 10, wood), box([0, 0, -140], [3, 26, 150], 1)],
    at: NEAR,
    turn: [24, 30, 0],
  },
  open: { side: 'left', things: () => [], at: NEAR, turn: [20, -10, 0] },
}

const ask = new URLSearchParams(location.search),
  name = ask.get('grip') ?? 'pistol',
  grip = GRIPS[name]
if (!grip) throw new Error(`no grip ${name}`)
const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true }),
  scene = new THREE.Scene()
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
renderer.autoClear = false
scene.background = new THREE.Color(0x1a2226)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture
scene.environmentIntensity = 0.5
const lamp = new THREE.DirectionalLight(0xffe2c0, 2.4)
lamp.position.set(-0.6, 1.4, 0.5)
scene.add(lamp)
const files = new GLTFLoader(),
  arms = await loadArms({ assets: { gltf: (p: string) => files.loadAsync('/' + p) } as never, renderer })
if (!arms) throw new Error('no arms')
const at = new THREE.Vector3(...grip.at),
  turn = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(...((grip.turn ?? [0, 0, 0]).map(THREE.MathUtils.degToRad) as V3), 'YXZ'),
  ),
  held = new THREE.Group()
held.position.copy(at)
held.quaternion.copy(turn)
const things = grip.things()
if (things.length) held.add(...things)
scene.add(held, arms.root)
for (const side of ['left', 'right'] as const) {
  const pose = side === grip.side ? name : grip.other
  arms[side].mesh.visible = !!pose
  if (pose) arms[side].take(pose, at, turn, Number(ask.get('closed') ?? 1), Number(ask.get('trigger') ?? 0))
}
arms.frame(0)
scene.updateMatrixWorld(true)

const eye = new THREE.PerspectiveCamera(52, 1, 0.01, 10),
  side = new THREE.PerspectiveCamera(20, 1, 0.01, 10),
  middle = arms[grip.side].bones.get('middle1')!.getWorldPosition(new THREE.Vector3()).lerp(at, 0.5)
function draw() {
  const w = innerWidth,
    h = innerHeight,
    iw = Math.round(w * 0.3),
    ih = Math.round(h * 0.42),
    gap = Math.round(w * 0.012)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(w, h, false)
  renderer.setScissorTest(true)
  const show = (c: THREE.PerspectiveCamera, x: number, y: number, a: number, b: number) => {
    c.aspect = a / b
    c.updateProjectionMatrix()
    renderer.setViewport(x, y, a, b)
    renderer.setScissor(x, y, a, b)
    renderer.clear()
    renderer.render(scene, c)
  }
  show(eye, 0, 0, w, h)
  for (const [k, from] of [new THREE.Vector3(-1, 0.25, -0.35), new THREE.Vector3(1, 0.1, -0.5)].entries()) {
    side.position.copy(middle).addScaledVector(from.applyQuaternion(turn).normalize(), 0.62)
    side.lookAt(middle)
    show(side, gap, k ? gap : h - gap - ih, iw, ih)
  }
}
addEventListener('resize', draw)
draw()
document.querySelector('#say')!.textContent = ''
document.body.dataset.ready = '1'
