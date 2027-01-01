// What an eye outside sees of the life in the cannery: light behind the boards and the panes, the glow it leaves in the wet air, and the smoke
// of the two stacks. Two draw calls, and none at all for an eye inside. Nobody inside can see any of it.
import * as THREE from 'three'
import type { ZoneId } from '../contract.ts'
import { BUILDING, HIGH, SLIP, WALL, WINDOW, WINDOWS, ZONES, zoneOf, type V3 } from './layout.ts'
import type { Shared } from './shade.ts'

export interface Night {
  group: THREE.Group
  windows: THREE.Mesh
  show(outside: boolean, fog: number): void
}

/** The light of each room as one sees it from far away. */
const GLOW: Record<ZoneId, V3> = {
  packing: [1, 0.52, 0.17],
  cold: [0.2, 0.75, 0.7],
  boiler: [1, 0.27, 0.04],
  slipway: [0.45, 0.6, 0.62],
}
/** The tops of the stacks, as in above() of tools/world/cannery.py. */
export const STACKS: V3[] = [
  [8.02, 19.2, 12.35],
  [13.2, 17.6, 12.35],
]
const PUFFS = 14

/** Every opening one can look into from outside: the middle of its outer face, the way out, half its width and height, its room. */
export const LIT = [
  ...WINDOWS.filter(w => !w.open).map(w => ({
    x: w.at[0],
    z: w.at[2],
    y: (WINDOW.sill + WINDOW.top) / 2,
    w: w.width / 2,
    h: (WINDOW.top - WINDOW.sill) / 2,
    side: Math.abs(Math.sin(w.yaw)) < 0.5,
    zone: w.zone,
  })),
  ...HIGH.map(h => {
    const side = h.axis === 'x',
      x = side ? h.at : h.wall,
      z = side ? h.wall : h.at,
      inward = (v: number, mid: number) => v + Math.sign(mid - v)
    return {
      x,
      z,
      y: (h.y0 + h.y1) / 2,
      w: h.w / 2,
      h: (h.y1 - h.y0) / 2,
      side,
      zone: zoneOf(side ? x : inward(x, 0), side ? inward(z, 0) : z)!,
    }
  }),
  {
    x: (SLIP.x0 + SLIP.x1) / 2,
    z: BUILDING.z0,
    y: SLIP.mouth / 2,
    w: (SLIP.x1 - SLIP.x0) / 2,
    h: SLIP.mouth / 2,
    side: true,
    zone: 'slipway' as ZoneId,
  },
].map(o => {
  const out = Math.sign(o.side ? o.z : o.x),
    face = o.side ? (out < 0 ? BUILDING.z0 : BUILDING.z1) : out < 0 ? BUILDING.x0 : BUILDING.x1
  return {
    at: (o.side ? [o.x, o.y, face] : [face, o.y, o.z]) as V3,
    out: (o.side ? [0, out] : [out, 0]) as [number, number],
    w: o.w,
    h: o.h,
    zone: o.zone,
  }
})

function light(shared: Shared, wFog: THREE.IUniform<number>): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(),
    index = (z: ZoneId) => ZONES.findIndex(q => q.id === z)
  // Three times the same square: behind the boards, as a glow on the wall, and as what falls out onto the ground.
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [0, 1, 2].flatMap(k => [-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k]),
      3,
    ),
  )
  g.setIndex([0, 4, 8].flatMap(i => [i, i + 1, i + 2, i, i + 2, i + 3]))
  g.setAttribute(
    'at',
    new THREE.InstancedBufferAttribute(new Float32Array(LIT.flatMap(o => [...o.at, index(o.zone)])), 4),
  )
  g.setAttribute(
    'out4',
    new THREE.InstancedBufferAttribute(new Float32Array(LIT.flatMap(o => [...o.out, o.w, o.h])), 4),
  )
  g.setAttribute('tone', new THREE.InstancedBufferAttribute(new Float32Array(LIT.flatMap(o => GLOW[o.zone])), 3))
  g.instanceCount = LIT.length
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, wFog },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
attribute vec4 at, out4; attribute vec3 tone; varying vec2 vOn; varying vec4 vTone; varying float vSeed; uniform float wFog; uniform vec3 wPower[4];
void main() {
	vec3 way = vec3(out4.x, 0.0, out4.y), along = vec3(-out4.y, 0.0, out4.x), toEye = cameraPosition - at.xyz; float d = length(toEye), face = dot(toEye / d, way), far = d * wFog; vec3 p;
	bool glow = position.z > 0.5, ground = position.z > 1.5; vOn = position.xy; vSeed = ground ? -2.0 : glow ? -1.0 : fract(at.x * 0.37 + at.z * 0.71 + at.y * 0.13) * 40.0;
	// From near one looks into the room itself, through what hangs in its air. From far away its windows are all that is left of it.
	float s = ground ? (at.y < 2.5 ? 0.16 : 0.0) : glow ? 0.055 * smoothstep(3.0, 16.0, d) * max(0.0, face) : out4.w > 2.0 ? 0.0 : mix(0.2 * smoothstep(0.8, 2.5, d), 0.6, smoothstep(4.0, 26.0, d)); // the mouth of the slip stands open
	if (ground) { p = at.xyz + way * (0.04 + 0.78 * (position.y + 1.0)) + along * position.x * (out4.z + 0.35 * (position.y + 1.0)); p.y = 0.05; face = 1.0; }
	else if (glow) p = at.xyz + way * 0.05 + along * position.x * (out4.z + 3.2) + vec3(0.0, position.y * (out4.w + 2.6), 0.0);
	else p = at.xyz - way * ${(WALL + 0.35).toFixed(2)} + along * position.x * (out4.z + 0.5) + vec3(0.0, position.y * (out4.w + 0.5), 0.0);
	vTone = vec4(tone * wPower[int(at.w + 0.5)], s * exp(-far * far));
	gl_Position = face > 0.02 && vTone.a > 0.003 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
      fragmentShader: /* glsl */ `
varying vec2 vOn; varying vec4 vTone; varying float vSeed; uniform sampler2D wGrain;
void main() {
	float r = max(0.0, 1.0 - dot(vOn, vOn)), a = r * r * r;
	// Between the planks it falls out in stripes, over wet ground.
	if (vSeed < -1.5) { float y = vOn.y * 0.5 + 0.5; a = (1.0 - vOn.x * vOn.x) * smoothstep(0.0, 0.12, y) * (1.0 - y) * (0.45 + 0.55 * smoothstep(-0.2, 0.5, sin(y * 21.0 + 0.6))) * (0.5 + texture(wGrain, vOn * vec2(0.09, 0.05) + vTone.g).g); }
	// Behind the boards the light is not even: things stand in the room, and most of it comes from above.
	if (vSeed >= 0.0) { vec2 q = vOn * vec2(1.3, 0.8) + vSeed; a = (0.6 + 0.4 * vOn.y) * (0.55 + 0.9 * (texture(wGrain, q / 40.0).r * 0.7 + texture(wGrain, q / 17.0).g * 0.3 - 0.5)); }
	gl_FragColor = vec4(vTone.rgb, vTone.a * a);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
    }),
  )
  m.name = 'lit windows'
  m.renderOrder = 2.2
  m.frustumCulled = false
  m.matrixAutoUpdate = false
  return m
}

function smoke(shared: Shared, wFog: THREE.IUniform<number>): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(),
    puffs = STACKS.flatMap((s, k) => Array.from({ length: PUFFS }, (_, i) => [...s, (i + k * 0.5) / PUFFS]))
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('from', new THREE.InstancedBufferAttribute(new Float32Array(puffs.flat()), 4))
  g.instanceCount = puffs.length
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, wFog },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 from; varying vec2 vOn; varying float vAge, vSeed, vFar; uniform float wTime, wFog;
void main() {
	// The same wind as in the rain. It takes the smoke along, and pulls it apart.
	float t = wTime / 9.0 + from.w, n = floor(t); vAge = t - n; vSeed = fract(sin((n + from.w * 7.0) * 91.7) * 437.5) * 60.0; float s = vAge * 9.0;
	vec3 c = from.xyz + vec3(1.5 * s, 1.5 * s * (1.0 - 0.35 * vAge), 3.0 * s) * (0.35 + 0.65 * vAge) + vec3(sin(s * 1.1 + vSeed), 0.0, cos(s * 0.9 + vSeed)) * 0.5 * vAge;
	vec3 look = normalize(cameraPosition - c), right = normalize(vec3(look.z, 0.0, -look.x)), up = cross(look, right); float a = vSeed + vAge * 0.8, r = 0.45 + 3.6 * vAge;
	vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; vOn = position.xy; float far = distance(cameraPosition, c) * wFog; vFar = exp(-far * far);
	gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * q.x + up * q.y) * r, 1.0);
}`,
      fragmentShader: /* glsl */ `
varying vec2 vOn; varying float vAge, vSeed, vFar; uniform sampler2D wGrain; uniform float wFlash;
void main() {
	vec2 q = vOn * 1.1 + vSeed; float n = texture(wGrain, q / 12.0).r * 0.6 + texture(wGrain, q / 4.5).g * 0.4;
	float a = smoothstep(0.0, 0.85, (1.0 - length(vOn)) * 1.25 + (n - 0.55) * 0.9) * 0.62 * smoothstep(0.0, 0.05, vAge) * (1.0 - vAge) * vFar;
	vec3 c = vec3(0.016, 0.02, 0.024) * (0.7 + n) * (1.0 + 7.0 * wFlash) + vec3(0.11, 0.035, 0.008) * exp(-vAge * 26.0); // the fire under it still lights the first of it
	gl_FragColor = vec4(c, a);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
    }),
  )
  m.name = 'smoke'
  m.renderOrder = 1.2
  m.frustumCulled = false
  m.matrixAutoUpdate = false
  return m
}

export function createNight(shared: Shared): Night {
  const group = new THREE.Group(),
    wFog = { value: 0 }
  group.name = 'night'
  group.visible = false
  const windows = light(shared, wFog)
  group.add(smoke(shared, wFog), windows)
  return {
    group,
    windows,
    show(outside, fog) {
      group.visible = outside
      wFog.value = fog
    },
  }
}
