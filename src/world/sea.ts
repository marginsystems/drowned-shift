// The storm outside: the sky, the sea that rises, and the rain.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { BUILDING, SKY_TURN, SLIP, WATER, outsideGround, slipFloor } from './layout.ts'
import type { Shared } from './shade.ts'

const SKY = /* glsl */ `
uniform sampler2D wSky; uniform vec3 wMoonDir; uniform float wFlash;
vec3 wSkyAt(vec3 d, float blur) {
	float u = fract(0.5 - (atan(d.z, -d.x) + ${SKY_TURN.toFixed(4)}) / 6.2831853), v = 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;
	vec3 c = textureGrad(wSky, vec2(u, 1.0 - v), vec2(0.0003 + blur * 0.03, 0.0), vec2(0.0, (0.0006 + blur * 0.05) * 1088.0 / 2048.0)).rgb;
	float m = max(0.0, dot(d, wMoonDir));
	c *= 0.42 + 1.5 * pow(m, 5.0);
	// The moon itself, behind thin cloud.
	float thin = smoothstep(0.1, 0.65, c.b);
	c += vec3(0.62, 0.8, 1.0) * (smoothstep(0.99955, 0.9998, m) * (0.5 + 2.0 * thin) + pow(m, 260.0) * 0.45 + pow(m, 40.0) * 0.1);
	c = max(vec3(0.0), c + vec3(0.75, 0.85, 1.0) * wFlash * (0.08 + 1.6 * c) * smoothstep(-0.05, 0.25, d.y));
	return c;
}
`

/** How much air there is in front of the sky, in metres. At a fog tide's thickest one sees 16. */
const FAR = 15

export function createSea(ctx: Ctx, sky: THREE.Texture, shared: Shared, toMoon: THREE.Vector3) {
  const group = new THREE.Group()
  group.name = 'outside'
  const u: Shared = {
    wSky: { value: sky },
    wMoonDir: { value: toMoon },
    wFlash: shared.wFlash!,
    wTime: shared.wTime!,
    wGrain: shared.wGrain!,
    wLevel: { value: WATER.calm },
    wTide: { value: 0 },
  }

  // The haze of an ordinary tide is in the photograph already. What a fog tide lays on top of it hides the sky like all else, the most at
  // the horizon: as much as `FAR` metres of it would, and a third of that straight up. Without a fog tide it is nothing.
  const haze = { value: 0 }
  // `wPart`: the part of the picture in which the outside can be. In the puddles one looks under the foot of a wall, and there must be no sky.
  const wPart = { value: new THREE.Vector4(-1, -1, 1, 1) }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u, wHaze: haze, wPart },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: true,
      vertexShader:
        'varying vec3 vWay, vOn; void main() { vWay = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); vOn = p.xyw; gl_Position = p.xyww; }',
      fragmentShader:
        SKY +
        `varying vec3 vWay, vOn; uniform vec3 fogColor; uniform float fogDensity, wHaze; uniform vec4 wPart;
void main() {
	vec2 on = vOn.xy / vOn.z; if (any(lessThan(on, wPart.xy)) || any(greaterThan(on, wPart.zw))) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
	vec3 d = normalize(vWay); float lies = max(0.0, fogDensity - wHaze) * ${FAR.toFixed(1)} * mix(1.0, 0.33, smoothstep(0.05, 0.8, d.y));
	gl_FragColor = vec4(mix(fogColor, wSkyAt(d, 0.0), exp(-lies * lies)), 1.0);` +
        '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = -1
  group.add(dome)

  // Fine near the walls, where it breaks; coarse further out. Each corner knows how high the ground is under it.
  const line = (a: number, b: number) => {
    const out: number[] = []
    for (let x = a; x <= b; x += 0.9) out.push(x)
    for (let d = 1.6; d < 150; d *= 1.5) {
      out.unshift(a - d)
      out.push(out[out.length - 1]! + (d - d / 1.5))
    }
    return out
  }
  const xs = line(BUILDING.x0 - 16, BUILDING.x1 + 16),
    zs = line(BUILDING.z0 - 18, BUILDING.z1 + 16),
    at: number[] = [],
    ground: number[] = [],
    tri: number[] = []
  const inside = (x: number, z: number) =>
    x > BUILDING.x0 + 0.3 &&
    x < BUILDING.x1 - 0.3 &&
    z > BUILDING.z0 + 0.3 &&
    z < BUILDING.z1 - 0.3 &&
    !(x > SLIP.x0 - 1 && x < SLIP.x1 + 1 && z < SLIP.top)
  const slip = (x: number, z: number) => x > SLIP.x0 - 1 && x < SLIP.x1 + 1 && z > BUILDING.z0 && z < SLIP.top + 1 // it comes in and up the ramp, and ends behind the edge of the quay and not before it
  for (const z of zs)
    for (const x of xs) {
      at.push(x, 0, z)
      ground.push(slip(x, z) ? slipFloor(z) : inside(x, z) ? 0 : outsideGround(x, z))
    }
  for (let j = 1; j < zs.length; j++)
    for (let i = 1; i < xs.length; i++) {
      if (inside((xs[i - 1]! + xs[i]!) / 2, (zs[j - 1]! + zs[j]!) / 2)) continue
      const a = (j - 1) * xs.length + i - 1,
        b = a + 1,
        c = a + xs.length,
        d = c + 1
      tri.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('ground', new THREE.Float32BufferAttribute(ground, 1))
  g.setIndex(tri)
  const water = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u },
      transparent: true,
      fog: true,
      vertexShader: /* glsl */ `
attribute float ground; varying vec3 vAt; varying float vDeep;
uniform float wTime, wLevel, wTide;
#include <fog_pars_vertex>
void main() {
	vec3 p = position; float far = smoothstep(0.3, 3.0, wLevel - ground);
	p.y = wLevel + far * (sin(p.x * 0.21 + p.z * 0.33 + wTime * 0.8) * 0.13 + sin(p.z * 0.61 - p.x * 0.27 + wTime * 1.3) * 0.07) * (1.0 + wTide) + sin(p.z * 0.9 + wTime * 0.7) * 0.03;
	vAt = p; vDeep = p.y - ground;
	vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`,
      fragmentShader:
        SKY +
        /* glsl */ `
varying vec3 vAt; varying float vDeep; uniform float wTime, wTide;
#include <common>
#include <fog_pars_fragment>
uniform sampler2D wGrain;
float n(vec2 p) { return texture(wGrain, p / 64.0).a; }
float wave(vec2 p) { float t = wTime; return n(p * 0.55 + vec2(t * 0.35, t * 0.5)) * 0.55 + n(p * 1.4 + vec2(-t * 0.6, t * 0.75)) * 0.27 + n(p * 3.7 + vec2(t * 0.9, t * 1.1)) * 0.12 + n(p * 9.0 - vec2(t * 1.5, t * 1.2)) * 0.05; }
void main() {
	vec3 toEye = cameraPosition - vAt; float d = length(toEye); toEye /= d;
	float e = 0.06 + d * 0.004, w = wave(vAt.xz);
	vec3 nor = normalize(vec3(w - wave(vAt.xz + vec2(e, 0.0)), e * 1.5, w - wave(vAt.xz + vec2(0.0, e))));
	nor = normalize(mix(nor, vec3(0.0, 1.0, 0.0), smoothstep(20.0, 110.0, d) * 0.75));
	float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(nor, toEye), 0.0, 1.0), 5.0); // above 1 by rounding, pow would give NaN
	vec3 r = reflect(-toEye, nor); r.y = abs(r.y);
	vec3 c = vec3(0.006, 0.013, 0.015) * (0.6 + w) + wSkyAt(r, 0.35) * f * 0.9;
	// Moonlight on the crests, broken up.
	float past = step(${BUILDING.x0.toFixed(1)}, vAt.x) * step(vAt.x, ${BUILDING.x1.toFixed(1)}) * step(vAt.z, ${BUILDING.z1.toFixed(1)}) * max(0.0, vAt.z - ${BUILDING.z0.toFixed(1)}); vec3 gate = vAt + wMoonDir * past / max(0.05, -wMoonDir.z); // indoors only where the moon looks in through the mouth of the slip
	float moon = past > 0.0 ? (1.0 - smoothstep(-0.3, 0.3, gate.y - ${SLIP.mouth.toFixed(1)})) * smoothstep(-0.3, 0.3, min(gate.x - ${SLIP.x0.toFixed(1)}, ${SLIP.x1.toFixed(1)} - gate.x)) : 1.0;
	c += vec3(0.6, 0.8, 1.0) * pow(max(0.0, dot(normalize(toEye + wMoonDir), nor)), 220.0) * 1.6 * moon;
	// Foam: where it is shallow, and torn off the crests at high tide.
	float edge = (1.0 - smoothstep(0.0, 0.22, vDeep + (n(vAt.xz * 1.7 + wTime * 0.3) - 0.5) * 0.3 + sin(wTime * 0.7 + vAt.x * 0.4 + vAt.z * 0.3) * 0.06));
	float lace = smoothstep(0.42, 0.75, n(vAt.xz * 4.5 + vec2(wTime * 0.4, -wTime * 0.25)) * 0.45 + n(vAt.xz * 11.0) * 0.3 + n(vAt.xz * 31.0) * 0.3);
	float foam = clamp(edge * (0.25 + lace) + smoothstep(0.66 - 0.06 * wTide, 0.82, w) * lace * 0.7, 0.0, 1.0);
	c = mix(c, vec3(0.085, 0.11, 0.12) * (1.0 + wFlash * 4.0) * mix(1.0, 0.45, smoothstep(-18.5, -15.0, vAt.z)), foam * 0.8); // darker the further it comes in under the roof
	gl_FragColor = vec4(c, max(1.0 - exp(-5.0 * max(0.0, vDeep) / max(0.2, toEye.y)), foam * 0.85) * step(0.0, vDeep + 0.02)); // how far the look goes through black water
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,
    }),
  )
  water.frustumCulled = false
  water.renderOrder = 1
  group.add(water)
  const w = (water.material as THREE.ShaderMaterial).uniforms
  for (const k in u) w[k] = u[k]!

  // Rain, only out of doors: streaks in a box that goes with the eye, and none where the building stands.
  const drops = ctx.quality === 'high' ? 1500 : 500,
    from = new Float32Array(drops * 6)
  let seed = 9
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < drops; i++) {
    const x = roll(),
      y = roll(),
      z = roll()
    from.set([x, y, z, x, y, z + 2], i * 6)
  }
  const streaks = new THREE.BufferGeometry()
  streaks.setAttribute('position', new THREE.BufferAttribute(from, 3))
  const rain = new THREE.LineSegments(
    streaks,
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
uniform float wTime, wTide; varying float vSee;
void main() {
	float tail = step(1.0, position.z); vec3 seed = vec3(position.xy, position.z - 2.0 * tail), box = vec3(34.0, 14.0, 34.0), fall = vec3(1.6, -11.0 - 3.0 * seed.x, 3.4) * (1.0 + 0.2 * wTide);
	vec3 p = mod(seed * box + fall * wTime - cameraPosition, box) - box * 0.5 + cameraPosition; // the head of the streak, for both of its ends
	vec2 d = max(vec2(${(BUILDING.x0 - 0.1).toFixed(2)}, ${(BUILDING.z0 - 0.1).toFixed(2)}) - p.xz, p.xz - vec2(${(BUILDING.x1 + 0.1).toFixed(2)}, ${(BUILDING.z1 + 0.1).toFixed(2)}));
	vSee = step(0.0, max(d.x, d.y)) * (1.0 - smoothstep(6.0, 17.0, length(p.xz - cameraPosition.xz))) * (1.0 - 0.75 * tail);
	p -= fall * 0.028 * tail;
	gl_Position = vSee > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
      fragmentShader:
        'uniform float wFlash; varying float vSee;\nvoid main() { gl_FragColor = vec4(vec3(0.3, 0.38, 0.46) * (1.0 + 4.0 * wFlash), vSee * 0.4);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }),
  )
  rain.frustumCulled = false
  rain.renderOrder = 1.5
  group.add(rain)

  return {
    group,
    part: wPart.value,
    water: [dome, water] as THREE.Object3D[],
    frame(level: number, tide: number) {
      u.wLevel!.value = level
      u.wTide!.value = tide
    },
    follow(eye: THREE.Vector3, density: number) {
      dome.position.copy(eye)
      dome.updateMatrixWorld()
      haze.value = density
    },
  }
}
