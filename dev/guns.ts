// A bench to look at a gun file from close by: /dev/guns.html?file=/weapons/pump.glb. Drag to turn, wheel to come nearer. tools/weapons/models/look.ts takes pictures with it.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const canvas = document.querySelector<HTMLCanvasElement>('#bench')!,
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(30, 1, 0.005, 20),
  turn = new OrbitControls(camera, canvas)
scene.background = new THREE.Color(0x1a2023)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.02).texture
scene.environmentIntensity = 0.55
for (const [x, y, z, color, power] of [
  [-1.2, 1.6, 0.6, 0xffd9ae, 9],
  [1.5, 1.2, -1, 0xbfd6ff, 7],
  [0, -1.2, 0.4, 0xffe6cc, 2.5],
] as const) {
  const l = new THREE.PointLight(color, power, 0, 1.6)
  l.position.set(x, y, z)
  scene.add(l)
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene: gun } = await loader.loadAsync(new URLSearchParams(location.search).get('file') ?? '/weapons/pump.glb')
gun.traverse(o => {
  if (o instanceof THREE.Mesh) {
    const m = o.material as THREE.MeshStandardMaterial
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8
  }
})
scene.add(gun)
const size = () => {
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
size()
addEventListener('resize', size)
/** Looks at a point in metres from a side, `wide` metres of it across the picture. */
function look(at: number[], from: number[], wide: number) {
  const to = new THREE.Vector3(...at),
    way = new THREE.Vector3(...from).normalize()
  camera.position.copy(to).addScaledVector(way, wide / 2 / Math.tan(THREE.MathUtils.degToRad(15)) / camera.aspect)
  turn.target.copy(to)
  turn.update()
  renderer.render(scene, camera)
}
look([0, 0.01, -0.16], [-1, 0.12, 0], 1.05)
Object.assign(window, { bench: { gun, look, part: (name: string) => gun.getObjectByName(name) } })
renderer.setAnimationLoop(() => {
  turn.update()
  renderer.render(scene, camera)
})
document.body.dataset.ready = '1'
