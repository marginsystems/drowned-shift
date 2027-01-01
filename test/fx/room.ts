import * as THREE from 'three'
import { STEP, type Bus, type Ctx, type Hit, type Settings, type World } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createFx, type CoreFx } from '../../src/fx/index.ts'

type Pool = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>

export interface Room {
  bus: Bus
  fx: CoreFx
  at: { zone: string }
  settings: Partial<Settings>
  world: Partial<World>
  data: THREE.InterleavedBuffer
  smoke: THREE.Color
  lamps: THREE.PointLight[]
  dust(): THREE.ShaderMaterial
  quality(): Ctx['quality']
  time(): number
  flares(): THREE.Vector4[]
  step(): void
  from(now: number): void
  run(seconds: number): void
  lying(name: string): number
  marks(): number
}

export const at = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)

export const shot = { origin: at(0, 1.65, 0), dir: at(0, 0, -1), muzzle: at(0.1, 1.5, -0.5) }

export const floor = {
  ray(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null {
    const distance = o.y / -d.y
    if (d.y >= 0 || distance > max) return null
    return { point: o.clone().addScaledVector(d, distance), normal: at(0, 1, 0), distance, surface: 'concrete' }
  },
}

const attribute = (pool: Pool) => pool.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute

export async function room(quality: Ctx['quality'] = 'high', gore = true): Promise<Room> {
  const made: { fx?: CoreFx } = {},
    bus = createBus(),
    scene = new THREE.Scene(),
    zone = { zone: 'packing' },
    settings: Partial<Settings> = { gore, quality },
    world: Partial<World> = { ...floor, light() {}, zoneAt: () => zone.zone },
    player = {
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      yaw: 0,
      health: 100,
      maxHealth: 100,
      alive: true,
      eye: (o: THREE.Vector3) => o.set(0, 1.65, 0),
      look: (o: THREE.Vector3) => o.set(0, 0, -1),
    }
  const ctx = {
    bus,
    scene,
    camera: new THREE.PerspectiveCamera(),
    renderer: {
      capabilities: {},
      getContext: () => ({ getInternalformatParameter: () => [4] }),
      getDrawingBufferSize: (o: THREE.Vector2) =>
        o
          .set(1470, 800)
          .multiplyScalar(made.fx?.ratio(1470, 800, 2) ?? 1)
          .floor(),
    },
    quality,
    settings,
    now: 0,
    player,
    weapons: {
      aiming: 0,
      stats: {
        sidearm: { rpm: 400 },
        carbine: { rpm: 390 },
        smg: { rpm: 840 },
        lmg: { rpm: 560 },
        lever: { rpm: 76 },
        pump: { rpm: 72 },
      },
    },
    rules: { special: null, phase: 'slack' },
    zombies: { alive: 0, list: [] },
    world,
  }
  const fx = createFx(ctx as unknown as Ctx)
  made.fx = fx
  await fx.init()
  fx.reset()

  const grains = scene.getObjectByName('fx:particles') as Pool,
    traces = scene.getObjectByName('fx:marks') as Pool,
    { uniforms } = grains.material,
    m = new THREE.Matrix4()
  return {
    bus,
    fx,
    at: zone,
    settings,
    world,
    data: attribute(grains).data,
    smoke: uniforms.light.value as THREE.Color,
    lamps: scene.children.filter(o => o instanceof THREE.PointLight),
    dust: () => grains.material,
    quality: () => ctx.quality,
    time: () => uniforms.time.value as number,
    flares: () => uniforms.flares.value as THREE.Vector4[],
    step() {
      ctx.now += STEP
      fx.step(STEP)
    },
    from(now) {
      ctx.now = now
      fx.reset()
    },
    run(seconds) {
      for (let i = seconds / STEP; i-- > 0;) {
        ctx.now += STEP
        fx.step(STEP)
      }
      fx.frame(STEP, 1)
    },
    lying(name) {
      const mesh = scene.getObjectByName('fx:' + name) as THREE.InstancedMesh
      let n = 0
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m)
        if (m.elements[0] || m.elements[1] || m.elements[2]) n++
      }
      return n
    },
    marks() {
      const born = attribute(traces)
      let n = 0
      for (let i = 0; i < born.count; i++) if (born.getW(i)) n++
      return n
    },
  }
}
