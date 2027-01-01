import * as THREE from 'three'
import type { Ctx, ZombieView } from '../contract.ts'
import { SLIP, STAIRS, slipFloor, zoneOf, type Floor } from './layout.ts'
import { createMarks } from './marks.ts'

const FALL = 0.5,
  SLOTS = 256
const MOST = 40,
  FAR = 24
const { boiler, slipway } = STAIRS,
  nobody: readonly ZombieView[] = []
const inside = (r: Pick<Floor, 'x0' | 'x1' | 'z0' | 'z1'>, x: number, z: number) =>
    x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1,
  onStairs = (x: number, z: number) => inside(boiler, x, z) || inside(slipway, x, z)
const between = (a: number, b: number, k: number) => a + (b - a) * k
interface Feet {
  mesh: THREE.Mesh
  frame(eye: THREE.Vector3, fog: number): void
}

export function createFeet(ctx: Ctx): Feet {
  const { geometry: g, place, form, at, how } = createMarks(MOST)
  const who = new Int32Array(SLOTS).fill(-1),
    when = new Float32Array(SLOTS)
  ctx.bus?.on('zombie:die', e => {
    who[e.id % SLOTS] = e.id
    when[e.id % SLOTS] = ctx.now
  })
  g.instanceCount = 0
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      vertexShader: `
attribute vec4 place, form; varying vec2 vAt; flat varying float vDark;
void main() {
	vAt = 2.0 * position.xz; vDark = place.w; float s = sin(form.x), c = cos(form.x); vec2 q = position.xz * form.zy;
	vec3 p = vec3(q.x * c + q.y * s, 0.012, q.y * c - q.x * s); p.y += p.z * form.w;
	gl_Position = projectionMatrix * viewMatrix * vec4(place.xyz + p, 1.0);
}`,
      fragmentShader: `
varying vec2 vAt; flat varying float vDark;
void main() { float d = max(0.0, 1.0 - dot(vAt, vAt)); gl_FragColor = vec4(vec3(1.0 - vDark * d * d * (3.0 - 2.0 * d)), 1.0); }`,
    }),
  )
  mesh.name = 'feet'
  mesh.frustumCulled = false
  mesh.renderOrder = 2.3
  mesh.matrixAutoUpdate = false
  mesh.visible = false
  return {
    mesh,
    frame(eye, fog) {
      let n = 0
      for (const z of ctx.zombies?.list ?? nobody) {
        const p = z.position
        if (
          n >= MOST ||
          z.state === 'outside' ||
          z.state === 'window' ||
          z.state === 'gone' ||
          !zoneOf(p.x, p.z) ||
          onStairs(p.x, p.z)
        )
          continue
        const far = p.distanceTo(eye)
        if (far > FAR) continue
        const u =
            z.state !== 'dying'
              ? 0
              : who[z.id % SLOTS] === z.id
                ? Math.min(1, Math.max(0, (ctx.now - when[z.id % SLOTS]) / FALL))
                : 1,
          lies = u * u * (3 - 2 * u),
          crawls = z.gait === 'crawl',
          slope =
            p.x > SLIP.x0 && p.x < SLIP.x1 && p.z < SLIP.top - 0.3
              ? (slipFloor(p.z + 0.2) - slipFloor(p.z - 0.2)) / 0.4
              : 0,
          i = n++ * 4
        at[i] = p.x
        at[i + 1] = p.y
        at[i + 2] = p.z
        at[i + 3] =
          between(crawls ? 0.7 : 0.82, 0.4, lies) * Math.exp(-fog * fog * far * far) * Math.min(1, (FAR - far) / 6)
        how[i] = z.yaw
        how[i + 1] = between(crawls ? 1.9 : z.gait === 'walk' ? 1.24 : 1.56, 1.8, lies)
        how[i + 2] = between(0.84, 1.8, lies)
        how[i + 3] = slope
      }
      g.instanceCount = n
      mesh.visible = n > 0
      if (n) place.needsUpdate = form.needsUpdate = true
    },
  }
}
