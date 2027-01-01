// Splinters, chips and dust of wood, flakes of frost, drops of sea water and grit off old steel: one pool, one draw call.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { jitter, noise } from './build.ts'
import { THROUGH } from './materials.ts'

const MOST = 220
export type Bit = 'splinter' | 'chip' | 'dust' | 'frost' | 'drop' | 'rill' | 'grit'
/** heavy: how much of its weight pulls it down. Dust hangs in the air and sinks. A rill is a piece of the string of water that runs off something wet. */
const LOOK: Record<
  Bit,
  { size: [number, number, number]; color: number; drag: number; bounce: number; heavy?: number }
> = {
  splinter: { size: [0.007, 0.05, 0.004], color: 0xb39a78, drag: 0.6, bounce: 0.25 },
  chip: { size: [0.007, 0.003, 0.021], color: 0xcfa977, drag: 0.7, bounce: 0.3 },
  dust: { size: [0.0035, 0.0035, 0.0035], color: 0xd2c4aa, drag: 3.2, bounce: 0, heavy: 0.09 },
  frost: { size: [0.016, 0.012, 0.014], color: 0xe8f4fa, drag: 0.8, bounce: 0.15 },
  drop: { size: [0.0042, 0.0042, 0.0042], color: 0x9fc4c8, drag: 0.1, bounce: 0 },
  rill: { size: [0.0032, 0.024, 0.0032], color: 0x8fb0b6, drag: 0.1, bounce: 0 },
  grit: { size: [0.006, 0.005, 0.007], color: 0x8a5230, drag: 1.2, bounce: 0.1 },
}
const WET = (k: Bit) => k === 'drop' || k === 'rill'
export interface Bits {
  /** Throws n pieces from at, along dir and spread metres per second wide. floor is where they come to lie. */
  burst(kind: Bit, n: number, at: THREE.Vector3, dir: THREE.Vector3, spread: number, floor: number, area?: number): void
  clear(): void
  frame(dt: number): void
  readonly mesh: THREE.InstancedMesh
}
export function createBits(ctx: Ctx): Bits {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5 })
  mat.name = 'stations:bits'
  mat.onBeforeCompile = shader => {
    // Wood and grit have edges, water is as smooth as a ball: the same stone with eight sides, lit in two ways. A drop is as large as a pea.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wet; varying float vWet;')
      .replace('#include <beginnormal_vertex>', 'vWet = wet; vec3 objectNormal = mix( normal, position, wet );')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWet;')
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, .12, vWet );',
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>\n${THROUGH}`,
    )
  }
  mat.customProgramCacheKey = () => 'stations-bits'
  // Each of its sides has corners and a normal of its own, as long as it is not cut finer.
  const stone = new THREE.OctahedronGeometry(1),
    wet = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(THREE.DynamicDrawUsage)
  stone.setAttribute('wet', wet)
  const mesh = new THREE.InstancedMesh(stone, mat, MOST)
  mesh.name = 'stations:bits'
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.visible = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const pos = new Float32Array(MOST * 3),
    vel = new Float32Array(MOST * 3),
    spin = new Float32Array(MOST),
    life = new Float32Array(MOST),
    ground = new Float32Array(MOST),
    turn = new Float32Array(MOST)
  const kinds = new Array<Bit>(MOST).fill('drop')
  const color = new THREE.Color(),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    p = new THREE.Vector3(),
    s = new THREE.Vector3(),
    way = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < MOST; i++) mesh.setColorAt(i, color.set(0xffffff))
  let next = 0,
    seed = 0,
    alive = 0
  return {
    mesh,
    burst(kind, n, at, dir, spread, floor, area = 0.05) {
      if (ctx.quality === 'low') n = Math.ceil(n / 2)
      for (let k = 0; k < n; k++) {
        const i = next
        next = (next + 1) % MOST
        seed++
        for (let a = 0; a < 3; a++) {
          pos[i * 3 + a] = at.getComponent(a) + jitter(seed * 3.1 + a) * area
          vel[i * 3 + a] = dir.getComponent(a) * (0.4 + noise(seed * 1.7)) + jitter(seed * 5.3 + a) * spread
        }
        spin[i] = jitter(seed * 7.9) * 16
        turn[i] = noise(seed) * 6
        ground[i] = floor + 0.006
        kinds[i] = kind
        wet.setX(i, WET(kind) ? 1 : 0)
        life[i] = WET(kind) ? 1.6 : 2.4 + noise(seed * 2.3) * 2.5
        mesh.setColorAt(i, color.set(LOOK[kind].color).multiplyScalar(0.7 + noise(seed * 9.1) * 0.5))
      }
      mesh.instanceColor!.needsUpdate = true
      wet.needsUpdate = true
      alive = 1
    },
    clear() {
      life.fill(0)
      alive = 0
      mesh.count = 0
      mesh.visible = false
    },
    frame(dt) {
      if (!alive || !dt) return
      alive = 0
      for (let i = 0; i < MOST; i++) {
        if (life[i] > 0) {
          const L = LOOK[kinds[i]],
            j = i * 3
          life[i] -= dt
          alive++
          vel[j + 1] -= 9.8 * (L.heavy ?? 1) * dt
          const drag = Math.exp(-L.drag * dt)
          for (let a = 0; a < 3; a++) {
            vel[j + a] *= drag
            pos[j + a] += vel[j + a] * dt
          }
          turn[i] += spin[i] * dt
          if (pos[j + 1] < ground[i]) {
            pos[j + 1] = ground[i]
            if (L.bounce === 0) life[i] = 0
            vel[j + 1] = Math.abs(vel[j + 1]) * L.bounce
            vel[j] *= 0.5
            vel[j + 2] *= 0.5
            spin[i] *= 0.3
          }
          const k = Math.min(1, life[i] * 2)
          m.compose(
            p.set(pos[j], pos[j + 1], pos[j + 2]),
            q.setFromEuler(e.set(turn[i], turn[i] * 0.7, WET(kinds[i]) ? 0 : turn[i] * 0.4)),
            s.set(L.size[0] * k, L.size[1] * k, L.size[2] * k),
          )
          // Water is drawn out along its way, the faster the longer.
          if (WET(kinds[i])) {
            way.set(vel[j], vel[j + 1], vel[j + 2])
            const v = way.length()
            s.y *= 1 + v * 0.75
            m.compose(p, v > 0.01 ? q.setFromUnitVectors(UP, way.divideScalar(v)) : q.identity(), s)
          }
        } else m.makeScale(0, 0, 0)
        mesh.setMatrixAt(i, m)
      }
      mesh.count = MOST
      mesh.visible = alive > 0
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
