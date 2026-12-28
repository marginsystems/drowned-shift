// The blood on a blade. fx/soil.ts lays drops on everything one holds; this is what stays on the steel itself: it starts at the edge and at the tip, where the
// blade has been in somebody, is wiped along it in streaks by the next one, and dries. Worked out from the place on the surface, without a picture.
import * as THREE from 'three'
import type { Settings } from '../contract.ts'

/** Seconds until it is dry, and until half of it has come off. most: the largest part of the steel that is ever covered, or nobody would see the blade. */
const DRY = 20, OFF = 75, MOST = 0.82

const HEAD = /* glsl */`
uniform vec2 gore; uniform vec4 goreAt; // how much, how much of it is dry. Where it begins along z, where it is all there, the height of the edge and of the back.
varying vec3 vGore;
float goreDice(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float goreNoise(vec3 p) {
	vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(goreDice(i), goreDice(i + vec3(1, 0, 0)), f.x), mix(goreDice(i + vec3(0, 1, 0)), goreDice(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(goreDice(i + vec3(0, 0, 1)), goreDice(i + vec3(1, 0, 1)), f.x), mix(goreDice(i + vec3(0, 1, 1)), goreDice(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`
const COLOR = /* glsl */`
	float goreHere = 0.0, goreThick = 0.0;
	if (gore.x > 0.004) {
		float far = 1.0 - smoothstep(goreAt.y, goreAt.x, vGore.z), low = 1.0 - smoothstep(goreAt.z, goreAt.w, vGore.y), side = vGore.x > 0.0 ? 5.0 : 0.0;
		// Streaks run from the edge to the back, a little slanted, with clots in them and runs that have gone further.
		float streak = goreNoise(vec3(side, vGore.y * 26.0 + vGore.z * 9.0, vGore.z * 150.0)), clot = goreNoise(vec3(side + 3.0, vGore.yz * vec2(210.0, 170.0))), wide = goreNoise(vec3(side + 9.0, vGore.yz * vec2(24.0, 20.0)));
		goreThick = far * (0.35 + 0.65 * low) + 0.5 * streak + 0.35 * wide + 0.16 * clot - 0.82 + (gore.x - 0.5) * 1.5 * step(0.001, far);
		goreHere = smoothstep(0.0, 0.10, goreThick) * step(0.001, far); goreThick = smoothstep(0.05, 0.55, goreThick);
		vec3 wet = mix(vec3(0.085, 0.0035, 0.0026), vec3(0.034, 0.0014, 0.0011), goreThick), old = mix(vec3(0.045, 0.011, 0.007), vec3(0.018, 0.0045, 0.0032), goreThick);
		diffuseColor.rgb = mix(diffuseColor.rgb, mix(wet, old, gore.y), goreHere * mix(0.62, 0.96, goreThick));
	}
`
export interface Gore {
  /** 0..1. */
  readonly red: { value: number }
  dress(root: THREE.Object3D): void
  /** One more cut. */
  add(much: number): void
  frame(dt: number): void
  reset(): void
}
/** @param from where it begins along the blade and where it is all there (z), and the heights of the edge and the back (y) */
export function createGore(settings: Pick<Settings, 'gore'>, from: readonly [z0: number, z1: number, edge: number, back: number] = [-0.12, -0.3, -0.04, 0.02]): Gore {
  const now = { value: new THREE.Vector2() }, at = { value: new THREE.Vector4(...from) }, red = { value: 0 }, done = new WeakSet<THREE.Material>()
  function reset() { now.value.set(0, 0); red.value = 0 }
  function dress(m: THREE.Material) {
    if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || done.has(m)) return
    done.add(m); const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m)
    m.onBeforeCompile = (s, renderer) => {
      before(s, renderer); s.uniforms.gore = now; s.uniforms.goreAt = at
      const put = (t: string, after: string, what: string) => { if (!t.includes(after)) throw new Error('three.js changed: ' + after); return t.replace(after, after + '\n' + what) }
      s.vertexShader = 'varying vec3 vGore;\n' + put(s.vertexShader, '#include <begin_vertex>', '\t#ifdef USE_INSTANCING\n\tvGore = (instanceMatrix * vec4(position, 1.0)).xyz;\n\t#else\n\tvGore = position;\n\t#endif')
      s.fragmentShader = put(put(put(put(s.fragmentShader, '#include <common>', HEAD), '#include <color_fragment>', COLOR), '#include <roughnessmap_fragment>', '\troughnessFactor = mix(roughnessFactor, mix(mix(0.30, 0.16, goreThick), 0.62, gore.y), goreHere);'),
        '#include <metalnessmap_fragment>', '\tmetalnessFactor *= 1.0 - 0.9 * goreHere;')
    }
    m.customProgramCacheKey = () => key() + '|gore'; m.needsUpdate = true
  }
  return {
    red,
    dress(root) { root.traverse(o => { if (o instanceof THREE.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) dress(m) }) },
    add(much) {
      if (!settings.gore) return
      const v = now.value, was = v.x; v.x = Math.min(MOST, v.x + much * (1 - v.x / MOST * 0.7)); v.y *= was / Math.max(v.x, 1e-4) * 0.75; red.value = v.x / MOST
    },
    frame(dt) {
      // Blood can be switched off in the pause, while the clock is stopped.
      if (!settings.gore) return reset()
      const v = now.value; v.y = Math.min(1, v.y + dt / DRY * (1.05 - v.y)); v.x *= 0.5 ** (dt / OFF); red.value = v.x / MOST
    },
    reset,
  }
}
