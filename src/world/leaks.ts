// Where the roof has given up: a string of water that falls into the puddle under it, one more every tide or two. Picture only: one walks through it.
import * as THREE from 'three'
import type { ZoneId } from '../contract.ts'
import { ageOf } from './age.ts'
import { PROBES, type Shared } from './shade.ts'

/** Each falls into the middle of a hollow, where shade.ts has the rings of a puddle. x and z are the middle of a cell of 1.4 m, beside the ways and not on them. tide: the one that opens it. */
export const LEAKS: readonly { zone: ZoneId; x: number; z: number; top: number; tide: number }[] = [
  { zone: 'packing', x: -16.1, z: -2.1, top: 5.5, tide: 3 },
  { zone: 'slipway', x: 4.9, z: 0.7, top: 7.4, tide: 4 },
  { zone: 'packing', x: -0.7, z: -13.3, top: 5.5, tide: 5 },
  { zone: 'boiler', x: 0.7, z: 11.9, top: 7.4, tide: 6 },
  { zone: 'packing', x: -18.9, z: -10.5, top: 5.5, tide: 8 },
  { zone: 'slipway', x: 16.1, z: 0.7, top: 7.4, tide: 10 },
]
const OPENS = 0.09,
  ROWS = 8

export function createLeaks(
  shared: Shared,
  wFog: THREE.IUniform<number>,
): { mesh: THREE.Mesh; show(seen: (zone: string) => boolean): void } {
  const g = new THREE.InstancedBufferGeometry(),
    at: number[] = [],
    tri: number[] = []
  // x across, y from the roof (0) to the floor (1), z what it is: the string, the rings on the water, the spray over it.
  for (let i = 0; i <= ROWS; i++) {
    at.push(-1, i / ROWS, 0, 1, i / ROWS, 0)
    if (i) {
      const k = i * 2
      tri.push(k - 2, k, k - 1, k - 1, k, k + 1)
    }
  }
  for (const kind of [1, 2]) {
    const k = at.length / 3
    at.push(-1, -1, kind, 1, -1, kind, 1, 1, kind, -1, 1, kind)
    tri.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(tri)
  g.setAttribute(
    'leak',
    new THREE.InstancedBufferAttribute(new Float32Array(LEAKS.flatMap(l => [l.x, l.z, l.top, ageOf(l.tide)])), 4),
  )
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, wFog },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, // like the drops: water only ever catches light
      vertexShader:
        PROBES +
        /* glsl */ `
attribute vec4 leak; centroid varying vec2 vOn; varying vec4 vTone; varying float vFall, vKind; flat varying float vOwn; uniform float wAge, wTime, wFog;
void main() {
	float open = smoothstep(leak.w - ${OPENS}, leak.w, wAge); vKind = position.z; vOn = position.xy; vOwn = leak.x * 3.7 + leak.y; vFall = 0.0;
	vec3 to = vec3(leak.x, 0.0, leak.y), way = to - cameraPosition, side = normalize(vec3(-way.z, 0.0, way.x)), p; float d = length(way.xz), a = open;
	if (vKind < 0.5) { vFall = position.y * leak.z; p = to + vec3(0.02 * sin(wTime * 1.3 + vOwn) * position.y, leak.z - vFall, 0.0) + side * position.x * max(mix(0.009, 0.022, position.y), d * 0.0008); a *= 0.32 * smoothstep(0.35, 1.2, d); }
	else if (vKind < 1.5) { p = to + vec3(position.x, 0.0, position.y) * 0.62 + vec3(0.0, 0.013, 0.0); a *= 0.22 * (1.0 - smoothstep(7.0, 14.0, d)); }
	else { p = to + side * position.x * 0.2 + vec3(0.0, 0.11 + 0.11 * position.y, 0.0); a *= 0.5 * (1.0 - smoothstep(8.0, 15.0, d)) * smoothstep(0.35, 1.2, d); }
	Baked k = wProbe(vec3(p.x, max(0.6, p.y), p.z)); float far = distance(cameraPosition, p) * wFog; vTone = vec4(wAll(k) * 1.7 + 0.004, a * exp(-far * far));
	gl_Position = open > 0.001 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
      fragmentShader: /* glsl */ `
centroid varying vec2 vOn; varying vec4 vTone; varying float vFall, vKind; flat varying float vOwn; uniform float wTime; uniform sampler2D wGrain;
float grain(vec2 p) { return texture(wGrain, p / 64.0).r; }
void main() {
	float a;
	if (vKind < 0.5) { // What left the roof at one time falls together. At the top it is one thread, and on the way down it tears into drops.
		float left = wTime - sqrt(vFall / 4.9), body = grain(vec2(left * 34.0, vOwn)) * 0.6 + grain(vec2(left * 83.0, vOwn + 7.0)) * 0.4, torn = smoothstep(0.1, 1.8, vFall);
		float wide = mix(0.55, 0.35 + 0.9 * body, torn), x = vOn.x / wide; a = max(0.0, 1.0 - x * x) * mix(0.7, 0.12 + smoothstep(0.42, 0.68, body), torn);
	} else if (vKind < 1.5) { // rings that run out, one after the other
		float r = length(vOn); a = 0.0; for (float i = 0.0; i < 3.0; i++) { float t = fract(wTime * 1.1 + i / 3.0 + vOwn); a += (1.0 - smoothstep(0.0, 0.05, abs(r - t * 0.95))) * (1.0 - t) * (1.0 - t); } a += 0.5 * (1.0 - smoothstep(0.0, 0.16, r));
	} else { // what jumps up where it lands
		float t = wTime * 2.3 + vOwn; vec2 q = vec2(vOn.x * 3.0, vOn.y * 2.0 + 4.0 * (fract(t) - fract(t) * fract(t) * 0.9)); a = smoothstep(0.66, 0.8, grain(q * 7.0 + floor(t) * vec2(13.0, 5.0))) * (1.0 - smoothstep(0.3, 1.0, length(vec2(vOn.x, vOn.y * 0.5 + 0.5))));
	}
	gl_FragColor = vec4(vTone.rgb, vTone.a * a);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
    }),
  )
  mesh.name = 'leaks'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 2.7
  mesh.visible = false
  const age = shared.wAge as THREE.IUniform<number>
  /** One draw call, and none before the first of them opens or where no room in the picture has one. */
  return {
    mesh,
    show(seen) {
      mesh.visible = false
      for (const l of LEAKS)
        if (age.value > ageOf(l.tide) - OPENS && seen(l.zone)) {
          mesh.visible = true
          return
        }
    },
  }
}
