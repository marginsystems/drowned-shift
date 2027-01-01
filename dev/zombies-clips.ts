// Contact sheet: one clip in several moments, or several clips in a row. ?clips=walk_drag,idle&n=6&body=0&yaw=40  ?outfits&mix&clips=idle,idle,idle,idle,idle,idle: every body in every outfit; without mix one body in all of them
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  BONES,
  Pose,
  place,
  readClips,
  readRig,
  sample,
  solve,
  travel,
  type ClipFile,
  type RigFile,
} from '../src/zombies/motion.ts'
import { View, type Shown } from '../src/zombies/view.ts'
import { LOOKS } from '../src/zombies/outfits.ts'
import { bodiesFrom } from '../src/zombies/files.ts'
import { Wounds } from '../src/zombies/wounds.ts'
const q = new URLSearchParams(location.search),
  names = (q.get('clips') ?? 'idle').split(','),
  n = +(q.get('n') ?? 6),
  base = q.get('base') ?? '../zombies/' // base: another set of clips, the bodies stay
const [rf, cf, bin] = await Promise.all([
  fetch('../zombies/rig.json').then(r => r.json() as Promise<RigFile>),
  fetch(base + 'clips.json').then(r => r.json() as Promise<ClipFile>),
  fetch(base + 'clips.bin').then(r => r.arrayBuffer()),
])
const rig = readRig(rf),
  clips = readClips(cf, bin),
  glb = await new GLTFLoader().loadAsync('../zombies/bodies.glb')
const slots: Shown[] = []
const view = new View(rig, bodiesFrom(glb.scene, rig.bodies.length, rf.lods), 96),
  r = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true })
r.setPixelRatio(1)
r.setSize(innerWidth, innerHeight)
r.toneMapping = THREE.ACESFilmicToneMapping
r.shadowMap.enabled = true
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x30363a)
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture
scene.environmentIntensity = +(q.get('env') ?? 0.6)
const sun = new THREE.DirectionalLight(0xffffff, 2.4)
sun.position.set(3, 6, 5)
sun.castShadow = true
sun.shadow.camera.left = -12
sun.shadow.camera.right = 12
sun.shadow.camera.top = 8
sun.shadow.camera.bottom = -8
sun.shadow.mapSize.set(2048, 2048)
scene.add(sun, view.group)
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x50585c, roughness: 0.9 }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const pose = new Pose(),
  gap = +(q.get('gap') ?? 1.25),
  yaw = (+(q.get('yaw') ?? 35) * Math.PI) / 180,
  row = +(q.get('row') ?? 2.3)
names.forEach((name, k) => {
  const c = clips.get(name)!
  for (let i = 0; i < n; i++) {
    const z: Shown = {
      body: (+(q.get('body') ?? 0) + (q.has('mix') ? i : 0)) % rig.bodies.length,
      wq: new Float32Array(BONES * 4),
      wp: new Float32Array(BONES * 3),
      pq: new Float32Array(BONES * 4),
      pp: new Float32Array(BONES * 3),
      size: 1,
      gone: new Float32Array(BONES),
      fade: 0,
      seed: (i * 0.37) % 1,
      moon: 0,
      wet: +(q.get('wet') ?? 0.5),
      outfit: q.has('outfits') ? (q.has('mix') ? k : i) % LOOKS : +(q.get('outfit') ?? 0),
      wounds: new Wounds(),
    }
    const t = (c.seconds * i) / Math.max(1, c.loop ? n : n - 1)
    sample(c, t, pose)
    solve(rig, rig.bodies[z.body], pose, null, 0.5, 0.5, 1, z.wq, z.wp)
    const go = q.has('go') ? travel(c, t) : 0
    place(
      z.wq,
      z.wp,
      (i - (n - 1) / 2) * gap + Math.sin(yaw) * go,
      (names.length - 1 - k) * +(q.get('up') ?? 0),
      -k * row + Math.cos(yaw) * go,
      yaw,
    )
    z.pq.set(z.wq)
    z.pp.set(z.wp)
    slots.push(z)
  }
})
const cam = new THREE.PerspectiveCamera(+(q.get('fov') ?? 30), innerWidth / innerHeight, 0.05, 100),
  look = (q.get('look') ?? `0,0.9,${(-(names.length - 1) * row) / 2}`).split(',').map(Number),
  at = (q.get('at') ?? `0,${1.6 + names.length * 1.1},${9 + names.length}`).split(',').map(Number)
cam.position.set(at[0], at[1], at[2])
cam.lookAt(look[0], look[1], look[2])
cam.updateMatrixWorld()
view.frame(slots, 1, cam, +(q.get('near') ?? 100), 0)
r.render(scene, cam)
document.body.dataset.ready = '1'
console.log('triangles', r.info.render.triangles, 'calls', r.info.render.calls)
