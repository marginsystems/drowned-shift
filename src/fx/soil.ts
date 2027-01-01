// Blood and water on what the player holds: gun, gloves, sleeves. Nothing is painted. Each material works out from the place on the
// surface, as it is at rest, where a drop sits, so a drop stays on its finger when the hand moves. No picture is needed for it.
import * as THREE from 'three'

/** Seconds until fresh blood is dry, until rain has made everything wet, and until that is gone. most: the largest part of the drops that ever shows, or the gun would be lost under it. */
export const SOIL = { dry: 22, rain: 14, air: 50, most: 0.75 }

const HEAD = /* glsl */ `
uniform vec4 soil; // how many drops of blood, how many of them are dry, how wet, and how much blood is dried on in patches: 0..1
varying vec3 vSoil;
vec4 soilDice(vec3 c) { vec4 p = fract(vec4(c.xyz, c.x + c.z) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
/** At most one drop in each cell of a grid, and all of it inside, so one look is enough. x: how thick it is here (m), y: its number, 0..1. The lowest numbers come first. */
vec2 soilDrop(vec3 at, float cell, float some) {
	vec3 q = at / cell, c = floor(q); vec4 h = soilDice(c); if (h.w >= some) return vec2(0.0, 1.0);
	float r = 0.12 + 0.35 * h.x * h.y; vec3 d = (q - c - r - (1.0 - 2.0 * r) * h.zxy) / r; d *= 1.0 + (0.1 + 0.35 * h.z) * sin(d.yzx * 2.6 + h.yzx * 40.0) * vec3(1.0, 0.6, 1.4);
	return vec2(sqrt(max(0.0, 1.0 - dot(d, d))) * r * cell, h.w);
}
float soilPatch(vec3 p) { p += 0.4 * sin(p.yzx * 1.7); return sin(p.x + sin(p.z * 1.3)) * sin(p.y * 1.1 + sin(p.x * 0.7)) * 0.5 + sin(p.z * 2.3 + p.x) * sin(p.y * 2.9) * 0.25 + 0.5; }
`
const COLOR = /* glsl */ `
	float soilThick = 0.0, soilBlood = 0.0, soilFresh = 0.0, soilBead = 0.0;
	if (soil.x + soil.z + soil.w > 0.001) {
		float here = soilPatch(vSoil * 34.0);
		if (soil.x > 0.001) {
			float some = soil.x * smoothstep(0.1, 0.75, here); vec2 a = soilDrop(vSoil, 0.0036, min(1.0, some * 1.7)), b = soilDrop((vSoil + 7.3) * vec3(1.0, 1.0, 0.3), 0.0082, some * 1.1), e = soilDrop(vSoil + 1.9, 0.0165, some * 0.55);
			a.y /= 1.7; if (b.x > a.x) a = vec2(b.x, b.y / 1.1); if (e.x > a.x) a = vec2(e.x * 0.8, e.y / 0.55);
			soilThick = a.x; soilBlood = smoothstep(0.00002, 0.00022, a.x); soilFresh = smoothstep(-0.02, 0.06, a.y / max(0.05, smoothstep(0.1, 0.75, here)) - soil.y);
		}
		float old = soil.w * smoothstep(0.62, 0.86, here + 0.12 * sin(vSoil.x * 900.0) * sin(vSoil.y * 1100.0 + vSoil.z * 700.0)) * 0.75; // what was wiped over it
		if (soil.z > 0.01 && soilBlood < 0.5) { float w = soilDrop(vSoil + 3.1, 0.0082, soil.z * 0.6 * smoothstep(0.0, 0.5, soilPatch(vSoil * 21.0 + 2.0))).x; soilBead = smoothstep(0.00002, 0.0002, w); soilThick = max(soilThick, w); }
		diffuseColor.rgb *= 1.0 - 0.4 * soil.z;
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.007, 0.005), old);
		diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.022, 0.005, 0.0035), vec3(0.055, 0.0016, 0.0012), soilFresh), soilBlood);
		soilBlood = max(soilBlood, old);
	}
`
const SHINE = /* glsl */ `
	roughnessFactor = mix(roughnessFactor, max(0.16, roughnessFactor * 0.6), soil.z * 0.8); roughnessFactor = mix(mix(roughnessFactor, 0.1, soilBead), mix(0.68, 0.3, soilFresh), soilBlood);
`
const BUMP = /* glsl */ `
	// A drop has a height. The derivatives stand outside the condition: inside one that differs from pixel to pixel they are undefined.
	vec3 soilX = dFdx(-vViewPosition), soilY = dFdy(-vViewPosition); vec2 soilRise = vec2(dFdx(soilThick), dFdy(soilThick));
	if (soilThick > 0.0) {
		vec3 r1 = cross(soilY, normal), r2 = cross(normal, soilX); float det = dot(soilX, r1); vec2 dh = clamp(soilRise * mix(1.0, 0.3 + 0.12 * soilFresh, soilBlood), -0.0012, 0.0012);
		normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
	}
`
export interface Soil {
  /** Blood, dry, wet, patches: what the shaders read. */
  readonly now: THREE.Vector4
  dress(root: THREE.Object3D): void
  /** Blood from a kill close by. much: 0..1. */
  blood(much: number): void
  /** Sea water at once. */
  splash(much: number): void
  /** rain: 0..1, how much of it there is where the player stands. */
  frame(dt: number, rain: number, gore?: boolean): void
  reset(): void
}
export function createSoil(): Soil {
  const now = new THREE.Vector4(),
    soil = { value: now },
    done = new WeakSet<THREE.Material>()
  let pace = 0 // how much dries in a second: little blood takes as long as much
  function dress(m: THREE.Material) {
    if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || done.has(m)) return
    done.add(m)
    const before = m.onBeforeCompile.bind(m),
      key = m.customProgramCacheKey.bind(m)
    m.onBeforeCompile = (s, renderer) => {
      before(s, renderer)
      s.uniforms.soil = soil
      const swap = (t: string, from: string, to: string) => {
        if (!t.includes(from)) throw new Error('three.js changed: ' + from)
        return t.replace(from, to)
      }
      s.vertexShader =
        'varying vec3 vSoil;\n' +
        swap(
          s.vertexShader,
          '#include <begin_vertex>',
          '#include <begin_vertex>\n\tvSoil = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));',
        )
      let f = swap(s.fragmentShader, '#include <common>', '#include <common>\n' + HEAD)
      f = swap(f, '#include <color_fragment>', '#include <color_fragment>\n' + COLOR)
      f = swap(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + SHINE)
      f = swap(
        f,
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n\tmetalnessFactor *= 1.0 - max(soilBlood, soilBead * 0.8);',
      )
      s.fragmentShader = swap(f, '#include <emissivemap_fragment>', BUMP + '#include <emissivemap_fragment>')
    }
    m.customProgramCacheKey = () => key() + '|soil'
    m.needsUpdate = true
  }
  return {
    now,
    dress(root) {
      root.traverse(o => {
        if (o instanceof THREE.Mesh) for (const m of [(o as THREE.Mesh).material].flat()) dress(m)
      })
    },
    blood(much) {
      now.x = Math.min(SOIL.most, now.x + much * (1 - now.x))
      pace = (now.x - now.y) / SOIL.dry
    },
    splash(much) {
      now.z = Math.min(1, now.z + much)
    },
    frame(dt, rain, gore = true) {
      now.z = rain > now.z ? Math.min(rain, now.z + dt / SOIL.rain) : Math.max(rain, now.z - dt / SOIL.air)
      if (!gore) {
        now.set(0, 0, now.z, 0)
        pace = 0
        return
      }
      // The drops that came first are dry first. Some of it is wiped into the glove, and water takes all of it along, slowly.
      now.y = Math.min(now.x, now.y + dt * pace)
      now.w += (now.x * 0.8 - now.w) * (1 - Math.exp(-dt / 30))
      now.x = Math.max(0, now.x - dt * (0.003 * now.x + 0.02 * now.z))
      if (now.y > now.x) now.y = now.x
    },
    reset() {
      now.set(0, 0, 0, 0)
      pace = 0
    },
  }
}
