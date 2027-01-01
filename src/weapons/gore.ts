// A film on the cutting edge, in addition to the fine spray on everything the player holds.
// Work in blade metres so it stays put through a swing and across the seams of the steel's UVs.
import * as THREE from 'three'
import type { Settings } from '../contract.ts'

const DRY = 20,
  OFF = 75,
  MOST = 0.82,
  CUTS = 3

const HEAD = /* glsl */ `
#define BLADE_FILM
uniform vec2 gore; // amount, dryness of the underlying stain
uniform vec4 goreAt, goreCuts[${CUTS}]; // bounds and recent cuts (centre, slant, load, freshness)
varying vec3 vGore;

vec3 goreDice(vec2 cell) {
	vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
	p += dot(p, p.yzx + 33.33);
	return fract((p.xxy + p.yzz) * p.zyx);
}
float goreNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(goreDice(i).x, goreDice(i + vec2(1, 0)).x, f.x),
		mix(goreDice(i + vec2(0, 1)).x, goreDice(i + 1.0).x, f.x), f.y);
}
// A raised cap inside a cell, with smaller drops breaking away from the smear.
float goreBead(vec2 p, float density) {
	vec3 h = goreDice(floor(p));
	float r = 0.12 + 0.29 * h.x * h.x;
	vec2 d = (fract(p) - mix(vec2(r), vec2(1.0 - r), h.yz)) / r;
	return max(0.0, 1.0 - dot(d, d)) * smoothstep(h.z, h.z + 0.08, density);
}
`

// Last material layer, after the steel's normal, grain and fx/soil drops but before
// Three builds the BRDF. Both the baked field and the room reflection see the same normal.
const FILM = /* glsl */ `
float wetGlint = 0.0;
if (gore.x > 0.001) {
	vec2 blade = (vGore.zy - goreAt.xz) / (goreAt.yw - goreAt.xz);
	float tip = smoothstep(0.0, 1.0, blade.x), edge = 1.0 - smoothstep(0.0, 1.0, blade.y);
	float reach = smoothstep(0.0, 0.22, blade.x);
	vec2 p = vGore.zy + vec2(1.63, 0.59) * step(0.0, vGore.x);
	float pool = goreNoise(p * 43.0);
	float across = p.x + p.y * 0.33 + pool * 0.004;
	float drag = goreNoise(vec2(across * 170.0, p.y * 23.0));
	float streak = goreNoise(vec2(across * 510.0, p.y * 39.0));
	float grain = goreNoise(p * 425.0);
	// A hit brings fresh streaks across the older ones. Only the new strokes glisten again.
	float load = 0.0, wet = 1.0 - gore.y;
	for (int i = 0; i < ${CUTS}; i++) {
		vec4 cut = goreCuts[i];
		float d = abs(min(blade.x, 1.0) - cut.x + blade.y * cut.y + (pool - 0.5) * 0.14);
		float swipe = (1.0 - smoothstep(0.0, 0.22 + 0.33 * cut.z, d)) * cut.z;
		load = max(load, swipe);
		wet = max(wet, cut.w * smoothstep(0.0, 0.35, swipe));
	}
	float amount = min(1.0, gore.x / ${MOST});
	float field = 0.22 * tip + 0.25 * amount + 0.38 * load + 0.54 * edge
		+ 0.23 * pool + 0.30 * drag + 0.19 * streak + 0.13 * grain - 1.13;
	float aa = max(0.012, 0.5 * fwidth(field));
	float smear = smoothstep(-aa, aa, field);
	float density = (0.13 * tip + 0.30 * amount + 0.42 * load) * smoothstep(0.16, 0.76, pool);
	float bead = max(goreBead(p * vec2(126.0, 92.0), density), 0.56 * goreBead(p * 275.0, density * 0.57));
	// A bead on bare steel stands proud. In a pool it joins the film.
	bead *= 1.0 - smoothstep(0.0, 0.25, field);
	float cap = smoothstep(0.0, 0.18, bead);
	float mask = reach * smoothstep(0.001, 0.045, gore.x) * max(smear, cap);
	float thick = max(smoothstep(-0.04, 0.42, field) * (0.72 + 0.28 * drag), bead);
	// Narrow raised lip, ripples where the steel dragged, and rounded drops. Heights in metres.
	float height = mask * (0.00011 + 0.00014 * thick + 0.00023 * drag + 0.00012 * streak
		+ 0.00024 * (1.0 - smoothstep(0.0, 0.08, abs(field))) + 0.00072 * bead) * mix(0.18, 1.0, wet);
	vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
	vec2 slope = vec2(dFdx(height), dFdy(height));
	if (mask > 0.0) {
		// Thick blood absorbs more light. A thin wipe still lets some of the steel show through.
		vec3 fresh = mix(vec3(0.20, 0.004, 0.002), vec3(0.046, 0.0013, 0.0008), thick);
		vec3 dry = mix(vec3(0.061, 0.010, 0.005), vec3(0.020, 0.003, 0.002), thick);
		float thin = 1.0 - thick;
		wetGlint = mask * wet * (0.3 + 0.7 * thick);
		vec3 through = diffuseColor.rgb * vec3(0.14, 0.008, 0.004) * thin;
		diffuseColor.rgb = mix(diffuseColor.rgb, mix(dry + through * 0.25, fresh + through, wet), mask);
		// Preserve a fraction of the tinted reflection from the steel under shallow liquid.
		metalnessFactor *= 1.0 - mask * (1.0 - 0.34 * wet * thin * thin);
		roughnessFactor = mix(roughnessFactor, mix(0.59 + 0.13 * grain, 0.17 - 0.07 * thick + 0.03 * grain, wet), mask);
		// Fill in fine scratches, then bend the highlights. Limit the slope on grazing faces.
		vec3 a = cross(dy, nonPerturbedNormal), b = cross(nonPerturbedNormal, dx);
		float det = dot(dx, a);
		vec3 rise = (a * slope.x + b * slope.y) * sign(det) / max(1e-10, abs(det));
		normal = normalize(mix(normal, nonPerturbedNormal, 0.8 * wet * thick * mask)
			- mask * rise * inversesqrt(1.0 + 2.2 * dot(rise, rise)));
	}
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
export function createGore(
  settings: Pick<Settings, 'gore'>,
  from: readonly [z0: number, z1: number, edge: number, back: number] = [-0.12, -0.3, -0.04, 0.02],
): Gore {
  const now = { value: new THREE.Vector2() },
    at = { value: new THREE.Vector4(...from) },
    red = { value: 0 },
    done = new WeakSet<THREE.Material>()
  const cuts = { value: Array.from({ length: CUTS }, () => new THREE.Vector4(0, 0, 0, 0)) }
  let next = 0
  function reset() {
    now.value.set(0, 0)
    red.value = 0
    next = 0
    for (let i = 0; i < CUTS; i++) cuts.value[i].set(0, 0, 0, 0)
  }
  function dress(m: THREE.Material) {
    if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || done.has(m)) return
    done.add(m)
    const before = m.onBeforeCompile.bind(m),
      key = m.customProgramCacheKey.bind(m)
    m.onBeforeCompile = (s, renderer) => {
      before(s, renderer)
      s.uniforms.gore = now
      s.uniforms.goreAt = at
      s.uniforms.goreCuts = cuts
      const put = (t: string, after: string, what: string) => {
        if (!t.includes(after)) throw new Error('three.js changed: ' + after)
        return t.replace(after, after + '\n' + what)
      }
      s.vertexShader =
        'varying vec3 vGore;\n' +
        put(
          s.vertexShader,
          '#include <begin_vertex>',
          '\t#ifdef USE_INSTANCING\n\tvGore = (instanceMatrix * vec4(position, 1.0)).xyz;\n\t#else\n\tvGore = position;\n\t#endif',
        )
      s.fragmentShader = put(put(s.fragmentShader, '#include <common>', HEAD), '#include <emissivemap_fragment>', FILM)
    }
    m.customProgramCacheKey = () => key() + '|gore'
    m.needsUpdate = true
  }
  return {
    red,
    dress(root) {
      root.traverse(o => {
        if (o instanceof THREE.Mesh) for (const m of [(o as THREE.Mesh).material].flat()) dress(m)
      })
    },
    add(much) {
      if (!settings.gore || much <= 0) return
      const v = now.value
      if (!v.x) v.y = 0
      v.x = Math.min(MOST, v.x + much * (1 - (v.x / MOST) * 0.7))
      red.value = v.x / MOST
      // A replayable spread across the edge, independent of the simulation's random stream.
      const centre = 0.34 + 0.76 * (((next + 1) * 0.618034) % 1),
        tilt = (next % 2 ? -1 : 1) * (0.12 + 0.16 * centre)
      cuts.value[next++ % CUTS].set(centre, tilt, Math.min(1, much / 0.16), 1)
    },
    frame(dt) {
      // Blood can be switched off in the pause, while the clock is stopped.
      if (!settings.gore) return reset()
      const v = now.value
      if (!v.x || !dt) return
      const fade = 0.5 ** (dt / OFF)
      v.y = Math.min(1, v.y + dt / DRY)
      v.x *= fade
      red.value = v.x / MOST
      for (let i = 0; i < CUTS; i++) {
        const cut = cuts.value[i]
        cut.w = Math.max(0, cut.w - dt / DRY)
        cut.z *= fade
      }
      if (v.x < 0.001) reset()
    },
    reset,
  }
}
