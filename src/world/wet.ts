// What the sea leaves behind those who come in: a wet sole for each step, a smear for one who crawls. They dry from the edge inwards.
// Picture only. Nothing here is read by the simulation or takes from ctx.random(): what differs comes from the id and the number of the step.
import * as THREE from 'three'
import type { Ctx, ZombieView } from '../contract.ts'
import { SLIP, WATER, floorAt, slipFloor } from './layout.ts'
import { PROBES, type Shared } from './shade.ts'
import { CELLS, SMEAR, SOAKED } from './traces.ts'

/** A ring of marks: enough for 24 who walk in at once. The first steps are as wet as can be, and after STEPS the feet are dry: that is from the windows of the packing hall to the lamps over the tables. */
export const MOST = 720,
  FULL = 16,
  STEPS = 30
const DRY = 20,
  LONGER = 20,
  SMEARS = 0.42,
  SAME = 0.25,
  SLOTS = 256 // seconds, and up to so many more. Metres from one smear to the next, and how far a foot has to go for a new mark: some gaits set it down twice. A tide has 90 of them at most and ends with the last, so two that are there together never have ids 256 apart, and no two share a slot
const RAMP = slipFloor(SLIP.top - 1) - slipFloor(SLIP.top - 2),
  nobody: readonly ZombieView[] = []
const dice = (id: number, n: number) => {
  const s = Math.sin(id * 12.9898 + n * 78.233) * 43758.5453
  return s - Math.floor(s)
}
export interface Wet {
  mesh: THREE.Mesh
  step(): void
  frame(now: number, fog: number): void
  reset(): void
}

/** shared: with the picture in the puddles, see mirror.ts. A film of water shows by what it mirrors. */
export function createWet(ctx: Ctx, map: THREE.Texture, shared: Shared = {}): Wet {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5], 3),
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
  const make = (name: string) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
    a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  }
  /** Where, and which way it points (0: towards +Z). Then: when it was made, how long it takes to dry, how dry it was from the start, and its cell in the pictures, below zero for a left one. */
  const place = make('place'),
    form = make('form'),
    at = place.array as Float32Array,
    how = form.array as Float32Array
  const who = new Int32Array(SLOTS).fill(-1),
    done = new Float32Array(SLOTS),
    lastX = new Float32Array(SLOTS * 2),
    lastZ = new Float32Array(SLOTS * 2) // where the last mark is, of each foot. One who crawls needs the first alone
  let next = 0,
    fresh = false,
    until = -Infinity,
    ground = 0
  const fog = { value: 0 },
    now = { value: 0 }
  g.instanceCount = MOST
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, map: { value: map }, wFog: fog, wNow: now },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor, // the colour is what it mirrors, alpha how much of the floor is seen through it
      vertexShader:
        PROBES +
        /* glsl */ `
attribute vec4 place, form; uniform float wNow; varying vec2 vAt; varying vec3 vTo; varying vec4 vMirror; varying float vAlong; flat varying float vDry, vMirrors; flat varying vec3 vTurn, vTone, vLamp; uniform mat4 wMirrorAt; uniform float wMirrorOn;
void main() {
	float t = form.y > 0.0 ? (wNow - form.x) / form.y : 1.0; if (t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // dry, or never there
	float cell = abs(form.w), s = sin(place.w), c = cos(place.w); vec2 q = position.xz * (cell == ${SMEAR.toFixed(1)} ? vec2(0.62, 0.65) : vec2(0.58));
	vAt = (vec2(mod(cell, ${CELLS}.0), floor(cell / ${CELLS}.0)) + 0.5 + position.xz * vec2(form.w < 0.0 ? 1.0 : -1.0, 1.0)) / ${CELLS}.0; vDry = mix(form.z, 1.0, max(0.0, t));
	vTurn = vec3(s, c, form.w < 0.0 ? 1.0 : -1.0);
	vAlong = cell == ${SMEAR.toFixed(1)} ? position.z : 0.0; vec3 p = vec3(q.x * c + q.y * s, 0.006, q.y * c - q.x * s); if (place.y < -0.001) p.y += p.z * ${RAMP.toFixed(5)}; // the ramp of the slip
	vMirrors = wMirrorOn * step(abs(place.y), 0.04); // the picture is that of a floor at height 0
	Baked k = wProbe(place.xyz + vec3(0.0, 0.5, 0.0)); vTone = wAll(k); vTone *= 3.2 / (1.0 + 6.0 * wLum(vTone)); vLamp = k.aSlope * wLum(k.a) + k.bSlope * wLum(k.b) + vec3(0.0, 1e-3, 0.0); for (int i = 0; i < 3; i++) vLamp += wToLamp(i, place.xyz).xyz * wLum(wHue(i)) * k.live[i]; vLamp = normalize(vLamp); // how much light there is, held down where there is much of it, and where most of it comes from
	p += place.xyz; vTo = cameraPosition - p; vMirror = wMirrorAt * vec4(p.x, 0.0, p.z, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D map, wMirror; uniform float wFog; varying vec2 vAt; varying vec3 vTo; varying vec4 vMirror; varying float vAlong; flat varying float vDry, vMirrors; flat varying vec3 vTurn, vTone, vLamp;
float wLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float stands(vec2 at) { return smoothstep(vDry * 0.85, vDry * 0.85 + 0.45, texture(map, at, 1.5).r); } // softer than the edge itself, or one sees the points of the picture
void main() {
	float far = length(vTo), film = smoothstep(vDry * 0.85, vDry * 0.85 + 0.15, texture(map, vAt).r) * (1.0 - 0.6 * vDry * vDry) * exp(-wFog * wFog * far * far);
	film *= min(1.0, (0.5 - abs(vAlong)) * 2.8); // where the end of one smear lies under the start of the next, both together are as wet as one
	float low = 1.0 - max(0.0, vTo.y) / far, shine = 0.03 + 0.97 * low * low * low * low * low; // from above it is only dark, along the floor it is a mirror
	// Water stands up at its edge and in its drops. Some of that always faces the lamps, wherever one stands, and glints. On a floor as dark as the mark that is all one sees of it.
	const float e = 0.006; vec2 up = vec2(stands(vAt + vec2(e, 0.0)) - stands(vAt - vec2(e, 0.0)), stands(vAt + vec2(0.0, e)) - stands(vAt - vec2(0.0, e))) * 1.5; up.x *= vTurn.z;
	vec3 n = normalize(vec3(-up.x * vTurn.y - up.y * vTurn.x, 1.0, up.x * vTurn.x - up.y * vTurn.y));
	float face = max(0.0, dot(n, normalize(vLamp + vTo / far))), glint = pow(face, 7.0) * smoothstep(0.02, 0.4, length(up)) + 0.2 * pow(face, 4.0);
	vec3 edge = vTone * glint; edge /= 1.0 + 23.0 * wLum(edge); // never a tenth of the brightest there is: from there on an edge that jumps with the view counts as a flash
	vec3 seen = vMirrors > 0.0 ? textureLod(wMirror, vMirror.xy / vMirror.w, 1.5).rgb : vec3(0.0);
	gl_FragColor = vec4((seen * shine + edge) * film, mix(1.0, mix(0.3, 1.3, vMirrors > 0.0 ? 0.0 : shine), film)); // without the picture it is the floor itself that gets lighter
}`,
    }),
  )
  mesh.name = 'wet'
  mesh.frustumCulled = false
  mesh.renderOrder = 1.9
  mesh.matrixAutoUpdate = false
  mesh.visible = false

  function put(id: number, n: number, x: number, y: number, z: number, turn: number, cell: number) {
    const i = next * 4,
      long = DRY + LONGER * dice(id, n)
    at[i] = x
    at[i + 1] = y
    at[i + 2] = z
    at[i + 3] = turn
    how[i] = ctx.now
    how[i + 1] = long
    how[i + 2] = 0.9 * Math.max(0, (n - FULL) / (STEPS - FULL))
    how[i + 3] = cell
    next = (next + 1) % MOST
    fresh = true
    until = Math.max(until, ctx.now + long)
  }
  /** The number of the slot of one who may leave a mark here, or -1, and in `ground` how high the floor is. The feet are wet again where the sea reaches, and dry after STEPS. */
  function wetAt(id: number, x: number, y: number, z: number): number {
    const s = id % SLOTS,
      floor = floorAt(x, z, y + 0.1)
    if (!floor || y - floor.y > 0.12) return -1 // outside, or a hand on the sill
    if (who[s] !== id) {
      who[s] = id
      done[s] = 0
      for (let k = s * 2; k < s * 2 + 2; k++) lastX[k] = lastZ[k] = Infinity
    }
    if (floor.y < WATER.high) {
      done[s] = 0
      return -1
    }
    ground = floor.y
    return done[s]! < STEPS && floor.floor.surface !== 'metal' ? s : -1 // it runs through a grating
  }
  const find = (id: number) => {
    for (const z of ctx.zombies?.list ?? nobody) if (z.id === id) return z
    return null
  }
  ctx.bus?.on('zombie:step', e => {
    const s = wetAt(e.id, e.at.x, e.at.y, e.at.z),
      z = s < 0 ? null : find(e.id)
    if (!z || z.state === 'outside' || z.state === 'window') return
    const fx = -Math.sin(z.yaw),
      fz = -Math.cos(z.yaw),
      side = (e.at.x - z.position.x) * fz - (e.at.z - z.position.z) * fx > 0 ? 1 : -1 // 1: the left one
    const x = e.at.x + fx * 0.07 + fz * 0.035 * side,
      w = e.at.z + fz * 0.07 - fx * 0.035 * side,
      k = s * 2 + (side > 0 ? 1 : 0) // from the ankle to the middle of the sole
    if (Math.hypot(x - lastX[k]!, w - lastZ[k]!) < SAME) return
    const n = done[s]!++
    lastX[k] = x
    lastZ[k] = w
    put(
      e.id,
      n,
      x,
      ground,
      w,
      z.yaw + Math.PI + side * (0.04 + 0.2 * dice(e.id, n + 40)),
      -side * SOAKED[dice(e.id, n + 80) < 0.5 ? 0 : 1]!,
    )
  })
  return {
    mesh,
    step() {
      // One who crawls sets down no soles, so nothing tells of it.
      for (const z of ctx.zombies?.list ?? nobody) {
        if (z.gait !== 'crawl' || z.state === 'outside' || z.state === 'window' || z.state === 'gone') continue
        const p = z.position,
          s = z.id % SLOTS,
          k = s * 2,
          known = who[s] === z.id,
          dx = p.x - lastX[k]!,
          dz = p.z - lastZ[k]!,
          far = known ? Math.hypot(dx, dz) : Infinity
        if (far < SMEARS) continue
        const wet = wetAt(z.id, p.x, p.y, p.z) >= 0
        lastX[k] = p.x
        lastZ[k] = p.z
        if (!wet) continue // the floor is looked up once for each smear, and not in every step
        const n = done[s]!++
        put(
          z.id,
          n,
          p.x,
          ground,
          p.z,
          far < 1 ? Math.atan2(dx, dz) : z.yaw + Math.PI,
          dice(z.id, n) < 0.5 ? -SMEAR : SMEAR,
        )
      }
    },
    frame(t, density) {
      now.value = t
      fog.value = density
      mesh.visible = t < until
      if (fresh) {
        place.needsUpdate = form.needsUpdate = true
        fresh = false
      } // 23 KB, and only when there is a new one
    },
    reset() {
      who.fill(-1)
      how.fill(0)
      until = -Infinity
      next = 0
      fresh = true
      mesh.visible = false
    },
  }
}
