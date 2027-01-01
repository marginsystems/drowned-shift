// How the cannery is lit. The light is baked in Blender (tools/world/build.py) in three sets: `a` is the moon and the sky, `b` is every
// lamp and fire that stands still, `live` those that turn, swing or pass by (signals.ts), one of them in each colour. b is multiplied by the
// power of its zone, so that the light on the walls dips with the lamp that makes it, and live by where its lamps point right now.
//
// Whatever moves takes the same light from probes, one box of them for each zone so that none leaks through a wall.
//
// Our own live lights are the ones that cast shadows: a few spots, put on the lamps nearest to the player, and the moon. The bake already
// holds their light. So on the building they only take light away, where something that moves stands in it, and add a highlight. On
// things that move, their part of the probe light is swapped for the real thing, with an edge and a shadow. Lights without a shadow map
// (a muzzle flash) are not ours and do what they always do.
import * as THREE from 'three'
import { SIGNALS, type V3 } from './layout.ts'
import { GLOW, glowLights } from './glow.ts'
import { ROOMS } from './rooms.ts'
import { WAKE } from './wake.ts'

const vec = (v: V3) => `vec3(${v.map(n => n.toFixed(5)).join(', ')})`,
  { tide: T, red: R, green: G, far: F } = SIGNALS,
  cd = (w: number) => (w / (4 * Math.PI)).toFixed(4)
/** The lamps that move, for every shader: signals.ts says where they point, the bake how much of each gets to a place. */
const LIVE = /* glsl */ `
uniform vec4 wTideLamp; uniform vec3 wLanternAt[2], wLanternWay[2], wFar; uniform vec2 wCalm; // what is left of the lamps on the quay, and how pale all of them are: with fewer flashes on
const vec3 wBeam = normalize(${vec(F.at.map(v => -v) as unknown as V3)}); // the way of the lighthouse's light
/** How much of the full light of each lamp goes to p right now. In the packing hall red is the tide lamp, on the slip the harbour. */
vec3 wLive(vec3 p) {
	vec3 k = vec3(0.0);
	if (p.x < 2.2) { vec2 d = p.xz - vec2(${T.at[0].toFixed(3)}, ${T.at[2].toFixed(3)}); k.r = wTideLamp.w + wTideLamp.z * exp(6.0 * (dot(d, wTideLamp.xy) / max(0.3, length(d)) - 1.0)); }
	else for (int i = 0; i < 2; i++) k[i] = (0.1 + 0.9 * smoothstep(-0.1, 0.28, dot(normalize(p - wLanternAt[i]), wLanternWay[i]))) * wCalm.x; // the cap keeps the light down, and its edge swings over the walls
	float off = (p.x - wFar.x - (p.z + 17.0) * ${(F.at[0] / F.at[2]).toFixed(4)}) * wFar.y; k.b = wFar.z * exp(-off * off);
	return k;
}
vec3 wHue(int i) { vec3 c = i == 0 ? ${vec(R.color)} : i == 1 ? ${vec(G.color)} : ${vec(F.color)}; return mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), wCalm.y); }
vec3 wHues(vec3 k) { return k.r * wHue(0) + k.g * wHue(1) + k.b * wHue(2); }
/** From p to a lamp, and in w the most that can get here from it, past nothing. */
vec4 wToLamp(int i, vec3 p) {
	if (i == 2) return vec4(-wBeam, ${F.power.toFixed(2)});
	bool hall = i == 0 && p.x < 2.2; vec3 d = (hall ? ${vec(T.at)} : wLanternAt[i]) - p; float l = dot(d, d);
	return vec4(d / sqrt(l), (hall ? ${cd(T.power)} : i == 0 ? ${cd(R.power)} : ${cd(G.power)}) / max(l, 0.04));
}
`

export const PROBES = /* glsl */ `
uniform highp sampler3D wProbes;
uniform vec3 wLow[4], wStep[4], wCount[4], wProbeSize, wMoonDir, wMoonColor, wSkyColor;
uniform float wFirst[4], wFlash; uniform vec3 wPower[4];
int wZone(vec3 p) { return p.x > 2.2 ? (p.z < 5.2 ? 3 : 2) : p.z < 1.2 ? 0 : p.x < -3.8 ? 1 : 2; }
float wOutside(vec3 p) { vec2 d = max(vec2(-22.2, -17.2) - p.xz, p.xz - vec2(22.6, 17.6)); return smoothstep(-0.3, 0.3, max(d.x, d.y)); }
${LIVE}
struct Baked { vec3 a, aSlope, b, bSlope, live; };
Baked wProbe(vec3 p) {
	int z = wZone(p);
	vec3 g = clamp((p - wLow[z]) / wStep[z], vec3(0.5), wCount[z] - 0.5);
	// Four equal slabs along Z. Clamping to probe centres above keeps interpolation within each slab.
	vec3 t = vec3(g.x, g.z, g.y + wFirst[z]) / wProbeSize, u = t + vec3(0.0, 0.0, 0.25);
	const vec3 lamps = vec3(0.0, 0.0, 0.5);
	vec4 a = texture(wProbes, t), b = texture(wProbes, t + lamps), a2 = texture(wProbes, u), b2 = texture(wProbes, u + lamps);
	Baked k = Baked(a.rgb, vec3(a.a, a2.rg), b.rgb * wPower[z], vec3(b.a, b2.rg), vec3(a2.ba, b2.b) * wLive(p));
	float o = wOutside(p);
	k.a = mix(k.a, wSkyColor + wMoonColor * 0.25, o); k.b *= 1.0 - o; k.live *= 1.0 - o; k.a *= 1.0 + wFlash * 5.0; k.aSlope = mix(k.aSlope, vec3(0.0, 0.5, 0.0) + wMoonDir * 1.2, o);
	return k;
}
/** Irradiance on a face that looks along n. */
vec3 wLight(vec3 mean, vec3 slope, vec3 n) { return mean * max(0.0, 1.0 + dot(slope, n)) * 3.14159265; }
float wLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
/** All of it, for what has no sides: mist, drops. */
vec3 wAll(Baked k) { return k.a + k.b + wHues(k.live); }
`

/** What shines, for the shader of a pixel. */
const SHINES = /* glsl */ `${ROOMS}
/** The way a rough surface looks: less and less like a mirror, and more straight ahead. */
vec3 wGlance(vec3 v, vec3 n, float rough) { return inverseTransformDirection(normalize(mix(reflect(-v, n), n, rough * rough)), viewMatrix); }
`

/** The chunk of three.js that adds up the live lights, with ours singled out. `own` is what happens with one of ours. */
function lights(point = ''): string {
  const re =
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
  let s = THREE.ShaderChunk.lights_fragment_begin
  const swap = (from: string, to: string) => {
    if (!s.includes(from)) throw new Error('three.js changed its light loop: ' + from)
    s = s.replace(from, to)
  }
  swap('IncidentLight directLight;', 'IncidentLight directLight; vec3 wBefore;')
  for (const [kind, count, at] of [
    ['spot', 'NUM_SPOT_LIGHT_SHADOWS', 'spotLightShadow = spotLightShadows[ i ];'],
    ['dir', 'NUM_DIR_LIGHT_SHADOWS', 'directionalLightShadow = directionalLightShadows[ i ];'],
  ] as const) {
    // The shadow map is only looked at where the lamp has something to give: 16 texels for each lamp are most of what a pixel costs.
    const own = kind === 'spot' ? 'wBakedB' : 'wBakedA',
      all = '( directLight.visible && receiveShadow )',
      from = s.indexOf(all, s.indexOf(at))
    if (from < 0) throw new Error('three.js changed its light loop: ' + all)
    s = s.slice(0, from) + `( directLight.visible && receiveShadow && W_NEEDS(${own}) )` + s.slice(from + all.length)
    swap(at, 'wBefore = directLight.color; ' + at)
    const i = s.indexOf(re, s.indexOf(at))
    s =
      s.slice(0, i) +
      `#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < ${count} )\n if (directLight.visible) W_OWN(${own})\n #else\n ${re}\n #endif` +
      s.slice(i + re.length)
  }
  // The points are the shots and the flare. point: what the surface does with their light.
  // Most of the time they are off, and then not even their distance is worked out.
  const at = 'pointLight = pointLights[ i ];'
  if (!s.includes(at)) throw new Error('three.js changed its light loop: ' + at)
  const i = s.indexOf(re, s.indexOf(at))
  s = s.slice(0, i) + (point || re) + ' }' + s.slice(i + re.length)
  swap(at, at + ' if ( pointLight.color != vec3( 0.0 ) ) {')
  // Where a light does not get to, three.js works out a highlight all the same.
  return s.replaceAll(re, `if (directLight.visible) ${re}`)
}

/** For everything that is not the building. */
const MOVING = {
  before: /* glsl */ `
vec3 wN = inverseTransformDirection(normal, viewMatrix);
Baked wBaked = wProbe(vWorldAt + wN * 0.12);
{ // Close to the wall outside it is almost night: what comes, comes from the sea. Whoever stands at a window is black against the mist, with an edge of light.
	vec2 d = max(vec2(-22.2, -17.2) - vWorldAt.xz, vWorldAt.xz - vec2(22.6, 17.6)); float o = wOutside(vWorldAt), far = max(d.x, d.y);
	vec3 away = d.x > d.y ? vec3(sign(vWorldAt.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(vWorldAt.z));
	wBaked.a *= mix(1.0, 0.22, o * (1.0 - smoothstep(1.2, 3.5, far))); wBaked.aSlope = mix(wBaked.aSlope, away * 0.9 + vec3(0.0, 0.35, 0.0), o * (1.0 - smoothstep(1.2, 3.5, far)));
}
vec3 wIrr = wLight(wBaked.a, wBaked.aSlope, wN) + wLight(wBaked.b, wBaked.bSlope, wN);
vec4 wBakedA = vec4(wBaked.aSlope, wLum(wBaked.a)), wBakedB = vec4(wBaked.bSlope, wLum(wBaked.b));
// How much of the lamp gets here past the building: what the probes see from its side, against what it would give with nothing between.
#ifdef USE_CLEARCOAT
#define W_NEEDS(BAKED) (BAKED.w > 0.0 && max(dot(geometryNormal, directLight.direction), dot(geometryClearcoatNormal, directLight.direction)) > 0.0)
#else
#define W_NEEDS(BAKED) (BAKED.w > 0.0 && dot(geometryNormal, directLight.direction) > 0.0)
#endif
#define W_OWN(BAKED) { vec3 l = inverseTransformDirection(directLight.direction, viewMatrix); float full = wLum(wBefore); \\
	float seen = full > 0.0 ? clamp(BAKED.w * PI * dot(BAKED.xyz, l) / (0.5 * full), 0.0, 1.0) : 0.0; \\
	wIrr = max(vec3(0.0), wIrr - wBefore * seen * max(0.0, (abs(l.x) + abs(l.y) + abs(l.z)) / 6.0 + 0.5 * dot(l, wN))); \\
	directLight.color *= seen; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
`,
  /** Of what the probes have of the lamps that move, two thirds come straight from them. For those glow.ts draws the real thing, with an edge and a shadow. The lighthouse is too far away for that. */
  live: /* glsl */ `
for (int i = 0; i < 3; i++) if (wBaked.live[i] > 1e-4) {
	wIrr += wHue(i) * wBaked.live[i] * 1.05; if (i < 2) continue;
	vec4 to = wToLamp(i, vWorldAt); IncidentLight one; one.visible = true; one.direction = (viewMatrix * vec4(to.xyz, 0.0)).xyz; one.color = wHue(i) * min(8.4 * wBaked.live[i], to.w);
	RE_Direct( one, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
`,
  after: /* glsl */ `
irradiance = wIrr; iblIrradiance = vec3(0.0);
#ifdef RE_IndirectSpecular
	radiance += wShine(vWorldAt, wN * 0.12, wGlance(geometryViewDir, geometryNormal, material.roughness), material.roughness) * clamp(wLum(wIrr) * 3.0 + 0.3, 0.3, 1.2);
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += wShine(vWorldAt, wN * 0.12, wGlance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness), material.clearcoatRoughness) * clamp(wLum(wIrr) * 3.0 + 0.3, 0.3, 1.2);
	#endif
#endif
`,
}

/** Smooth noise to tile: 64 cells of 8 texels, four of them that have nothing to do with each other. A look into it costs a tenth of making it. */
export function grain(): THREE.DataTexture {
  const cells = 64,
    k = 8,
    n = cells * k,
    out = new Uint8Array(n * n * 4),
    dots = new Float32Array(cells * cells * 4)
  let seed = 1961
  for (let i = 0; i < dots.length; i++) dots[i] = (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = Math.floor(x / k),
        j = Math.floor(y / k),
        u = (x % k) / k,
        v = (y % k) / k,
        fx = u * u * (3 - 2 * u),
        fy = v * v * (3 - 2 * v),
        i1 = (i + 1) % cells,
        j1 = (j + 1) % cells
      for (let c = 0; c < 4; c++) {
        const d = (a: number, b: number) => dots[(b * cells + a) * 4 + c]!
        out[(y * n + x) * 4 + c] = Math.round(
          255 * ((d(i, j) * (1 - fx) + d(i1, j) * fx) * (1 - fy) + (d(i, j1) * (1 - fx) + d(i1, j1) * fx) * fy),
        )
      }
    }
  const t = new THREE.DataTexture(out, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export type Shared = Record<string, THREE.IUniform>
const done = new WeakSet<THREE.Material>()
/** Gives a material that three.js lights the light of the cannery. Keeps an onBeforeCompile that is already there.
 *  shared may still be empty: the files of the map can come after those of a gun. The place among the changes of the shader is taken at once all the same, because another part puts its own on top. */
export function lightMaterial(m: THREE.Material, shared: Shared) {
  if (done.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return
  done.add(m)
  const was = m.onBeforeCompile,
    key = m.customProgramCacheKey(),
    there = () => 'wProbes' in shared
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r)
    if (!there()) return
    Object.assign(s.uniforms, shared)
    if (s.fragmentShader.includes('wProbes')) return // a copy of a material that was here before
    s.vertexShader =
      'varying vec3 vWorldAt;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
	{ vec4 w = vec4(transformed, 1.0);
	#ifdef USE_BATCHING
		w = batchingMatrix * w;
	#endif
	#ifdef USE_INSTANCING
		w = instanceMatrix * w;
	#endif
	vWorldAt = (modelMatrix * w).xyz; }`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldAt;\n' + PROBES + SHINES + GLOW)
      .replace('#include <lights_fragment_begin>', MOVING.before + lights() + MOVING.live + glowLights)
      .replace('#include <lights_fragment_maps>', MOVING.after)
  }
  m.customProgramCacheKey = () => key + (there() ? ':cannery' : '')
  m.needsUpdate = true
}
/** The same for all that hangs under root. again: it has been drawn before the light was there. */
export function lightAll(root: THREE.Object3D, shared: Shared, again = false) {
  root.traverse(o => {
    const m = (o as THREE.Mesh).material
    for (const q of Array.isArray(m) ? m : m ? [m] : []) {
      lightMaterial(q, shared)
      if (again) q.needsUpdate = true
    }
  })
}

/** The panes of the high windows and the splinters in the low ones. The tint of the vertices says what is a broken edge (red), which gathers the light of the sky and is brighter than what is behind it, and what is dirty (green). cannery.py writes both from 0 to 2 and build.py stores the half of every tint, so here 1 is all of it. */
export function glassMaterial(shared: Shared): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
      color: 0x35424a,
      roughness: 0.25,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    edge = { value: new THREE.Color(0x9fb4c6) }
  m.onBeforeCompile = s => {
    s.uniforms.wPane = edge
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTint; varying vec2 vGlass;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvGlass = vec2(aTint.r, min(1.0, aTint.g * 1.7));')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGlass; uniform vec3 wPane;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n\tdiffuseColor.a = mix(mix(diffuseColor.a, 0.72, vGlass.y), 0.85, vGlass.x);',
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight = outgoingLight * (1.0 - 0.9 * vGlass.y) + wPane * vGlass.x;\n#include <opaque_fragment>',
      )
  }
  lightMaterial(m, shared)
  return m
}

/** The building: layers of an array texture, light from the map or from the vertices, water, frost and dirt. */
export function buildingMaterial(own: Shared, shared: Shared, high: () => boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, own)
    // centroid: at the edge of a thin triangle the light would else be guessed from outside of it, and its cube is a white dot.
    s.vertexShader =
      /* glsl */ `
attribute float aSway; attribute vec2 aLm; attribute vec4 aLa, aLb, aLc, aData, aTint;
varying vec2 vSurf; varying vec3 vWorldAt, vFace; centroid varying vec2 vLm; centroid varying vec4 vLa, vLb, vLc, vData, vTint;
uniform float wTime, wGust;
` +
      s.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
	vSurf = uv; vLm = aLm; vLa = aLa; vLb = aLb; vLc = aLc; vData = aData; vTint = aTint;
	{ float at = position.z * 2.7 + position.x * 5.1; float hangs = aSway * aSway * (1.0 + wGust); transformed.x += hangs * (sin(wTime * 0.9 + at) * 0.05 + sin(wTime * 1.7 + at * 1.7) * 0.02); transformed.z += hangs * sin(wTime * 0.7 + at * 1.3) * 0.03; }`,
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n	vWorldAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vFace = normalize(mat3(modelMatrix) * normal);',
        )
    const f = s.fragmentShader
    const swap = (from: string, to: string, t: string) => {
      if (!t.includes(from)) throw new Error('three.js changed: ' + from)
      return t.replace(from, to)
    }
    let t = swap(
      '#include <common>',
      `#include <common>
varying vec2 vSurf; varying vec3 vWorldAt, vFace; centroid varying vec2 vLm; centroid varying vec4 vLa, vLb, vLc, vData, vTint;
uniform sampler2DArray wColor, wShape; uniform sampler2D wMapA, wMapB, wMapC, wMirror; uniform mat4 wMirrorAt; uniform float wMirrorOn; uniform float wReachA, wReachB, wReachC, wGlow, wTime, wAge; uniform vec3 wLamp;
${PROBES}${SHINES}uniform sampler2D wGrain; uniform float wScans;
${WAKE}
float wNoise(vec2 p) { return texture(wGrain, p / 64.0).r; }
`,
      f,
    )
    t = swap(
      '#include <map_fragment>',
      /* glsl */ `
	float wLayer = floor(vData.x * 255.0 + 0.5), wKind = wScans > 0.5 ? -1.0 : wLayer; // of tools/world/surfaces.json, and -1 for the things that were scanned whole
	vec4 wTexel, wForm;
	vec3 wFace = normalize(vFace);
	float wUp = smoothstep(0.7, 0.95, wFace.y), wWall = 1.0 - smoothstep(0.2, 0.5, abs(wFace.y));
	vec2 wAt = wWall > 0.5 ? vec2(vWorldAt.x + vWorldAt.z, vWorldAt.y) : vWorldAt.xz;
	vec2 wSpot = dot(fwidth(vFace), vec3(1.0)) > 1e-4 ? vWorldAt.xz + vWorldAt.y * vec2(0.9, -1.1) : wAt; // round a boiler there is no line where the side ends and the top begins
	float wBroad = wNoise(wSpot * 0.55 + wLayer * 7.0), wFine = wNoise(wSpot * 2.3 + 3.0);
	${
    high()
      ? /* glsl */ `{ // What has no pattern of its own must not get one from its tile. From patch to patch it is cut from another place, and the seams follow what is painted there.
		vec2 du = dFdx(vSurf), dv = dFdy(vSurf);
		if (wKind == 5.0 || wKind == 8.0 || wKind == 9.0 || wKind == 15.0 || wKind == 16.0) {
			float lot = wNoise(wSpot * 1.3 + 17.0) * 7.0, one = floor(lot);
			vec2 a = fract(sin(vec2(one * 12.99, one * 78.23) + 1.0) * 437.58), b = fract(sin(vec2((one + 1.0) * 12.99, (one + 1.0) * 78.23) + 1.0) * 437.58);
			vec4 ca = textureGrad(wColor, vec3(vSurf + a, wLayer), du, dv), cb = textureGrad(wColor, vec3(vSurf + b, wLayer), du, dv);
			float k = smoothstep(0.3, 0.7, lot - one + 0.8 * (ca.g - cb.g));
			wTexel = mix(ca, cb, k); wForm = mix(textureGrad(wShape, vec3(vSurf + a, wLayer), du, dv), textureGrad(wShape, vec3(vSurf + b, wLayer), du, dv), k);
		} else { wTexel = textureGrad(wColor, vec3(vSurf, wLayer), du, dv); wForm = textureGrad(wShape, vec3(vSurf, wLayer), du, dv); } }`
      : 'wTexel = texture(wColor, vec3(vSurf, wLayer)); wForm = texture(wShape, vec3(vSurf, wLayer));'
  }
	vec3 wCoat = vTint.rgb * 2.0; float wDull = 0.0, wBare = 0.0;
	if (wKind == 16.0) { wBare = max(wForm.a, smoothstep(0.1, 0.28, wTexel.r - wTexel.b)); wCoat = mix(wCoat, vec3(0.34), wBare); } // where the enamel is off there is steel, or rust
	diffuseColor.rgb = wTexel.rgb * wCoat * mix(0.72, 1.2, wBroad);
	if (wKind == 3.0) diffuseColor.rgb = mix(vec3(wLum(diffuseColor.rgb)), diffuseColor.rgb, 0.5) * vec3(0.74, 0.77, 0.79); // the tiles of the floor are grey under their dirt: the brown comes from the lamps
	if (wWall > 0.0 && (wKind == 16.0 || wKind == 9.0)) { // Rust runs down from each seam: every plate is as high as a sheet was wide.
		float sheet = vWorldAt.y / 1.05, up = fract(sheet), row = floor(sheet) * 9.0, own = wNoise(vWorldAt.xz * 23.0 + row + 5.0) * 0.6 + wNoise(vWorldAt.xz * 61.0 + row + 25.0) * 0.4;
		float runs = smoothstep(0.5, 0.78, own) * smoothstep(1.0 - 1.5 * own * wFine, 1.0, up) * wWall * smoothstep(0.3, 0.6, wBroad);
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.043, 0.016) * (0.5 + wFine), runs * 0.85); wDull = runs;
	}
	if (wKind == 11.0) { // Tread plate: rust in the hollows, bare where the boots go.
		float eaten = smoothstep(0.42, 0.7, wBroad * 0.55 + wFine * 0.3 + wNoise(wAt * 11.0) * 0.25 - 0.9 * (wLum(wTexel.rgb) - 0.03));
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.036, 0.015) * (0.6 + 0.8 * wFine), eaten * 0.8); wDull = eaten;
	}
	// Dirt climbs up from the floor and runs down from above.
	float wDirt = wWall * (1.0 - smoothstep(0.0, 0.55 + 0.5 * wFine, vWorldAt.y)) * step(-0.5, vWorldAt.y);
	if (wWall > 0.0) wDirt = max(wDirt, wWall * smoothstep(0.62, 0.95, wNoise(vec2(wAt.x * 3.1, wAt.y * 0.35))) * 0.7);
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.38, 0.33), wDirt);
	// The tables, trays and legs of the packing hall are steel (STEEL in cannery.py, told by how smooth it is): bright where they were wiped, with fine scratches, dull where the filth sits.
	float wSteel = wKind == 5.0 && abs(vTint.a * 2.0 - 0.45) < 0.012 && vData.z == 0.0 ? 1.0 : 0.0, wScratch = wSteel > 0.0 ? wNoise(vec2(vSurf.x * 9.0 + vSurf.y * 260.0, vSurf.x * 3.0)) : 0.0;
	wSteel *= smoothstep(0.02, 0.12, wLum(wTexel.rgb) - 0.06 * wFine) * (1.0 - 0.7 * smoothstep(0.55, 0.8, wBroad)) * (1.0 - wDirt);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.45, 0.45) * mix(0.8, 1.1, wScratch), wSteel);
	// In 1961 the sea stood in here, as high in every room. It left its mud below, and a hem of salt where it stopped and where it rested on its way out.
	vec2 wIn = step(vec2(-22.2, -17.2), vWorldAt.xz) * step(vWorldAt.xz, vec2(22.6, 17.6));
	float wSea = wWall * wIn.x * wIn.y * step(vLa.a, 0.5) * step(0.995, max(abs(wFace.x), abs(wFace.z))) * step(dot(fwidth(vFace), vec3(1.0)), 1e-4); // the last: flat, and not a strip of a round tank
	if (wSea > 0.0 && vWorldAt.y < 1.45) {
	float wLine = 1.4 - vWorldAt.y + (wFine - 0.5) * 0.02 + (wNoise(vec2(wAt.x * 19.0, 5.0)) - 0.5) * 0.02 + (wNoise(vec2(wAt.x * 71.0, 9.0)) - 0.5) * 0.008;
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.64, 0.52), wSea * (1.0 - vData.z) * smoothstep(-0.004, 0.012, wLine) * (0.75 + 0.5 * wNoise(wAt * vec2(7.0, 1.3)))); // frost has covered it in the cold store, where a coat is as brown
	vec3 wSalt = wLine - vec3(0.0, 0.17, 0.41); wSalt = smoothstep(vec3(-0.004), vec3(0.004), wSalt) * exp(-max(wSalt, 0.0) / vec3(0.045, 0.02, 0.028)) * vec3(0.6, 0.22, 0.32);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.45, 0.4), wSea * (wSalt.x + wSalt.y + wSalt.z) * smoothstep(0.25, 0.75, wNoise(wAt * vec2(1.7, 3.0)) * 0.6 + wNoise(wAt * vec2(29.0, 13.0)) * 0.5));
	}
	// Water: everything damp is darker and smoother, and in the hollows of a floor it stands.
	// Each tide leaves more of it: the hollows run into each other, first on the side of the sea, and the foot of the walls soaks it up.
	float wIndoors = wIn.x * wIn.y, wFlood = wAge * wIndoors * wUp * step(abs(vWorldAt.y), 0.1) * mix(1.0, 0.85, smoothstep(2.0, 9.0, vWorldAt.z));
	float wDamp = wAge * wIndoors * wWall * step(-0.05, vWorldAt.y); if (wDamp > 0.0) wDamp *= vWorldAt.y > 0.7 ? 0.0 : (1.0 - smoothstep(-0.1, 0.06, vWorldAt.y - 0.35 * wAge * (0.3 + 0.8 * wNoise(vec2(wAt.x * 1.9, 31.0)) + 0.5 * wNoise(wAt * vec2(9.0, 14.0)))));
	float wWet = max(min(1.0, vData.y + 0.4 * wFlood), 0.45 * wDamp), wDeep = wBroad * 0.65 + wFine * 0.2 + (1.0 - wTexel.g) * 0.2 - 0.77 + 0.21 * wWet + 0.4 * wFlood, wHold = wUp * smoothstep(0.2, 0.55, wWet + (wBroad - 0.5) * 0.7 + (wFine - 0.5) * 0.3) * step(0.02, wWet) * step(wForm.a, 0.5), wPool = wHold * smoothstep(0.0, 0.04, wDeep), wSoak = wHold * smoothstep(-0.17, 0.02, wDeep), // it runs off a grating
		wSheet = wHold <= 0.0 || wWet <= 0.08 ? 0.0 : wHold * smoothstep(0.36, 0.52, wNoise(wAt * 0.31 + 17.0) * 0.55 + wBroad * 0.3 + wFine * 0.15 + 0.12 * wWet) * smoothstep(0.08, 0.3, wWet); // and between the puddles lies a film in which one still knows a window and a lamp
	diffuseColor.rgb *= mix(1.0, 0.76, wWet) * mix(1.0, 0.5, max(max(wWet * wSoak, 0.8 * wSheet), wDamp));
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.58, 0.52) * mix(0.8, 1.15, wFine), wAge * wIndoors * wUp * (1.0 - smoothstep(-0.3, -0.03, vWorldAt.y))); // and on the slip the sea leaves its silt
	// The storm finds its way in: here and there water runs down the walls, a dark film with threads in it that wander a little, and drops that slide down them.
	float wRun = 0.0, wFilm = 0.0, wLean = 0.0, wTip = 0.0;
	if (wWall * wIn.x * wIn.y * step(vLa.a, 0.5) > 0.5 && vData.z == 0.0 && vWorldAt.z < 8.5) { // it comes from the sea: the boilers and the wall opposite the fires are dry
		wFilm = 0.17 * wAge + wNoise(vec2(wAt.x * 0.55, 21.0)) * 0.7 + wNoise(vec2(wAt.x * 1.7, 55.0)) * 0.34 - 0.6 * smoothstep(5.5, 8.5, vWorldAt.z);
		// Its edge moves by 0.21 at most, so most of the walls need no look at it.
		wFilm = wFilm > 0.39 ? smoothstep(0.6, 0.68, wFilm + (wNoise(vec2(wAt.x * 2.3, vWorldAt.y * 0.5 + 40.0)) - 0.5) * 0.3 + (wNoise(vec2(wAt.x * 9.0, vWorldAt.y * 1.1 + 80.0)) - 0.5) * 0.12) : 0.0;
		if (wFilm > 0.0) for (float k = 0.0; k < 2.0; k++) {
			float row = wAt.x * (3.7 + k * 3.1) + k * 0.37, cell = floor(row); vec4 own = texture(wGrain, (vec2(cell * 5.0, 11.0 + k * 7.0) + 0.5) / 512.0);
			float wide = mix(0.05, 0.13, own.z), off = (fract(row) - 0.5 - (own.x - 0.5) * 0.4 - (wNoise(vec2(cell * 3.7, vWorldAt.y * 1.6)) - 0.5) * 0.4) / wide;
			float drop = fract(vWorldAt.y * 0.8 + wTime * mix(0.12, 0.4, own.y) + own.w * 7.0), bead = exp(-drop * 14.0) + 0.35 * exp(-fract(drop + 0.43) * 9.0);
			float thread = wFilm * exp(-off * off) * (0.5 + 0.5 * bead);
			if (thread > wRun) { wRun = thread; wLean = -off * (0.7 + 1.3 * bead); }
		}
		wTip = (wNoise(vec2(wAt.x * 8.0, vWorldAt.y * 1.7 + wTime * 0.7)) * 0.7 + wNoise(vec2(wAt.x * 23.0, vWorldAt.y * 6.0 + wTime * 1.9)) * 0.3 - 0.45) * 0.8 * wFilm; // small waves run down it, and in them the lamps above are to be seen
		diffuseColor.rgb *= 1.0 - 0.42 * wFilm;
	}
	float wIce = 0.0;
	if (vData.z > 0.0) { // Frost grows from the corners, in fine needles, and thickest where the surface is rough.
		float needles = wNoise(wAt * vec2(38.0, 41.0)) * 0.5 + wNoise(wAt * 97.0) * 0.5, grown = wBroad * 0.34 + wFine * 0.2 + wNoise(wAt * 7.0) * 0.14 + needles * 0.2 + (0.4 - wLum(wTexel.rgb)) * 0.35;
		grown += wWall * (smoothstep(2.1, 3.3, vWorldAt.y) + (1.0 - smoothstep(0.0, 0.8, vWorldAt.y))) * 0.26;
		wIce = smoothstep(0.0, 0.3, grown - 0.86 + vData.z * 0.55);
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.7, 0.76) * (0.55 + 0.6 * needles), wIce * 0.8);
	}
`,
      t,
    )
    t = swap(
      '#include <roughnessmap_fragment>',
      `float roughnessFactor = mix(clamp(wForm.b * vTint.a * 2.0, 0.05, 1.0), 0.8, wDull);
	// Glaze and paint: smooth where hands and water have been, dull where it is dirty, and gone where the rust came through.
	float wGloss = (wKind == 9.0 ? 1.0 - smoothstep(0.02, 0.12, wTexel.r - wTexel.g) : wKind == 0.0 ? smoothstep(0.16, 0.34, wTexel.g) : wKind == 16.0 ? 0.8 * (1.0 - wBare) : 0.0) * (1.0 - max(max(wDirt, wIce), wDull));
	roughnessFactor = mix(roughnessFactor, 0.16 + 0.14 * wScratch + 0.2 * wFine * wBroad, wSteel);
	roughnessFactor = mix(roughnessFactor, min(roughnessFactor, mix(0.16, 0.4, smoothstep(0.3, 0.75, wBroad * 0.6 + wFine * 0.4))), wGloss); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.34), wWet * 0.85); roughnessFactor = mix(mix(roughnessFactor, 0.06, max(max(wPool, max(wSoak * 0.8, wSheet * 0.86)), smoothstep(0.1, 0.5, wRun))), 0.6, wIce); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.3), wFilm * (1.0 - smoothstep(0.1, 0.5, wRun)));`,
      t,
    )
    t = swap(
      '#include <metalnessmap_fragment>',
      'float metalnessFactor = max(wForm.a * 0.55, 0.85 * wSteel) * (1.0 - wIce) * (1.0 - wDirt) * (1.0 - wDull);',
      t,
    )
    t = swap(
      '#include <normal_fragment_maps>',
      /* glsl */ `
	vec3 wFlat = normal;
	{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vSurf), du2 = dFdy(vSurf);
	vec3 a = cross(dp2, normal), b = cross(normal, dp1), T = a * du1.x + b * du2.x, B = a * du1.y + b * du2.y;
	float k = max(dot(T, T), dot(B, B)); vec2 n = (wForm.rg * 2.0 - 1.0) * (1.0 - max(0.92 * wPool, 0.75 * wSheet)) * (1.0 - 0.5 * wIce) * (1.0 - 0.85 * wSteel);
	if (k > 0.0) { k = inversesqrt(k); normal = normalize(T * k * n.x * faceDirection + B * k * n.y * faceDirection + normal * sqrt(max(0.05, 1.0 - dot(n, n)))); } }
	${
    high()
      ? /* glsl */ `if (wPool > 0.0) { // The roof leaks. Under one place in four a drop falls now and then, and its ring runs out over the water.
		vec2 cell = floor(vWorldAt.xz / 1.4); vec4 own = texture(wGrain, (cell * 8.0 + 0.5) / 512.0); float beat = wTime * 0.4 + own.x * 9.0, age = fract(beat);
		vec2 away = (fract(vWorldAt.xz / 1.4) - 0.5) * 1.4 - (texture(wGrain, ((cell + floor(beat) * vec2(17.0, 29.0)) * 8.0 + 0.5) / 512.0).yz - 0.5) * 0.4;
		float far = length(away), off = far - age * 0.45, wave = step(0.5, own.w) * (1.0 - age) * (1.0 - age) * exp(-off * off * 900.0) * sin(off * 90.0);
		normal = normalize(normal + (viewMatrix * vec4(away.x, 0.0, away.y, 0.0)).xyz * (wave * 0.35 * wPool / max(far, 0.01))); }`
      : ''
  }
	// Bend both highlights and the image below with the same normal. About a
	// quarter metre per wave. Fade before the eye can no longer resolve it.
	if (wWaveCount > 0) {
		vec2 pixel = fwidth(vWorldAt.xz);
		float depth = max(wPool, 0.38 * wSheet) * (1.0 - smoothstep(0.025, 0.075, max(pixel.x, pixel.y)));
		if (depth > 0.0 && abs(vWorldAt.y) < 0.04 && vData.z == 0.0) {
			vec2 slope = wSlope(vWorldAt.xz) * depth;
			normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);
		}
	}
	// The film fills the joints between the bricks. With their edges in it, it glitters, and jumps from edge to edge with every kick of a gun.
	if (wFilm > 0.0) normal = normalize(mix(normal, wFlat, max(min(1.0, wRun * 1.5), 0.8 * wFilm)) + (viewMatrix * vec4(abs(wFace.z) * wLean * wRun, wTip, abs(wFace.x) * wLean * wRun, 0.0)).xyz);
	// Relief that is finer than a pixel becomes roughness, or it would glitter.
	{ vec3 d = max(abs(dFdx(normal)), abs(dFdy(normal))); float g = max(max(d.x, d.y), d.z); roughnessFactor = min(1.0, sqrt(roughnessFactor * roughnessFactor + min(0.5, g * g))); }
`,
      t,
    )
    t = swap('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vTint.rgb * 2.0 * vData.w * wGlow * wLamp;', t)
    t = swap(
      '#include <lights_fragment_begin>',
      /* glsl */ `
	// The light at the corners is stored as bytes, 0 to 1. On a sliver that the floor of the mirror cuts it was measured at 48, and the cube of that burns streaks into the puddles.
	vec3 wA = vLa.a > 0.5 ? clamp(vLa.rgb, 0.0, 1.0) : texture(wMapA, vLm).rgb, wB = vLb.a > 0.5 ? clamp(vLb.rgb, 0.0, 1.0) : texture(wMapB, vLm).rgb;
	wA = wA * wA * wA * wReachA * PI * (1.0 + wFlash * 5.0); wB = wB * wB * wB * wReachB * PI * wLamp;
	vec3 wN = inverseTransformDirection(normal, viewMatrix);
	${
    high()
      ? /* glsl */ `{ // Which way the light comes from, so that the relief shows in it.
		Baked k = wProbe(vWorldAt + wFace * 0.35);
		wA *= clamp((1.0 + dot(k.aSlope, wN)) / max(0.25, 1.0 + dot(k.aSlope, wFace)), 0.25, 2.2); wB *= clamp((1.0 + dot(k.bSlope, wN)) / max(0.25, 1.0 + dot(k.bSlope, wFace)), 0.25, 2.2); }`
      : /* glsl */ `
	{ float relief = clamp(1.0 + dot(normal - wFlat, normalize(vec3(0.3, 0.8, 0.4))) * 0.9, 0.4, 1.7); wA *= relief; wB *= relief; }`
  }
	float wBakedA = wLum(wA), wBakedB = wLum(wB);
	vec3 wIrr = (wA + wB) * wTexel.a, wTaken = vec3(0.0);
	// The lamps that move: how much of each gets here is baked, and wLive says how much of it goes this way right now.
	vec3 wC = vLa.a > 0.5 ? clamp(vLc.rgb, 0.0, 1.0) : texture(wMapC, vLm).rgb; wC = wC * wC * wC * wReachC * PI * wLive(vWorldAt + wFace * 0.02);
	for (int i = 0; i < 3; i++) if (wC[i] > 1e-4) { vec4 to = wToLamp(i, vWorldAt); wIrr += wHue(i) * wC[i] * wTexel.a * clamp((0.35 + max(0.0, dot(to.xyz, wN))) / (0.35 + max(0.0, dot(to.xyz, wFace))), 0.25, 2.0); }
	// A wall that is turned away from a lamp gets nothing from it, even where the ridges of its relief just look around the corner: they would glitter.
	#define W_NEEDS(BAKED) (BAKED > 1e-6 && dot(geometryNormal, directLight.direction) > 0.0 && dot(wFlat, directLight.direction) > 0.0)
	#define W_OWN(BAKED) { float nl = saturate(dot(geometryNormal, directLight.direction)), full = wLum(wBefore) * nl, seen = full > 1e-5 ? clamp(BAKED / full, 0.0, 1.0) * smoothstep(0.0, 0.12, dot(wFlat, directLight.direction)) : 0.0; \\
		wTaken += (wBefore - directLight.color) * nl * seen; vec3 keep = reflectedLight.directDiffuse; directLight.color *= seen; \\
		if (directLight.color != vec3(0.0)) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); reflectedLight.directDiffuse = keep; }
` +
        lights(/* glsl */ `{ // Water that runs down a wall is a thousand small mirrors. With every shot they light up, and with every kick each of them is in another place: more flashes than anybody should get.
			vec3 dry = reflectedLight.directSpecular; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); reflectedLight.directSpecular = mix(reflectedLight.directSpecular, dry, wFilm * 0.85); }`) +
        /* glsl */ `
	for (int i = 0; i < 3; i++) if (wC[i] > 1e-4) { // their light in what is wet or smooth
		vec4 to = wToLamp(i, vWorldAt); float nl = dot(to.xyz, wFace); if (nl < 0.02) continue;
		IncidentLight one; one.visible = true; one.direction = (viewMatrix * vec4(to.xyz, 0.0)).xyz; one.color = wHue(i) * min(wC[i] / max(nl, 0.06), to.w * 1.2) * wTexel.a;
		vec3 keep = reflectedLight.directDiffuse; RE_Direct( one, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); reflectedLight.directDiffuse = keep;
	}
`,
      t,
    )
    t = swap(
      '#include <lights_fragment_maps>',
      /* glsl */ `
	irradiance = max(wIrr - wTaken, wIrr * 0.18); iblIrradiance = vec3(0.0);
	#ifdef RE_IndirectSpecular
	if (material.roughness < 0.72) {
		vec3 shine = wShine(vWorldAt, wFace * 0.2, wGlance(geometryViewDir, geometryNormal, material.roughness), material.roughness) * wTexel.a * mix(clamp(wLum(irradiance) * 3.0 + 0.45, 0.0, 1.0), 1.0, max(max(wPool, wSheet) * 0.7, max(wFilm * 0.7, wSteel * 0.6))); // in a dark corner less of the room is to be seen
		shine *= 1.0 + 3.5 * wGloss; // only the room, not the lights that are live: a shot must not flash more for it
		// A thin film mirrors the open fires, and they are many times brighter than the wall under it: it looked like brass, with no brick behind it. The threads keep their shine.
		shine /= 1.0 + wFilm * mix(9.0, 0.8, smoothstep(0.1, 0.5, wRun)) * wLum(shine);
		${
      high()
        ? /* glsl */ `float low = wMirrorOn * wUp * smoothstep(0.02, 0.3, wWet) * (1.0 - smoothstep(0.02, 0.06, abs(vWorldAt.y)));
		if (low > 0.0) { // The floor shows what stands on it: sharp where water stands, soft where it is only damp.
			vec4 at = wMirrorAt * vec4(vWorldAt, 1.0); vec2 bent = (wN.xz - wFace.xz) * vec2(0.12, 0.2) / (1.0 + 0.3 * at.w);
			vec2 uv = at.xy / at.w, edge = min(uv, 1.0 - uv);
			bent *= smoothstep(0.0, 0.04, min(edge.x, edge.y));
			shine = mix(shine, textureLod(wMirror, uv + bent, material.roughness * 9.0).rgb, low); }`
        : ''
    }
		shine *= 1.0 + 1.6 * wWet * wUp * (1.0 - wPool); // a film of water on all of the floor, too thin to be a puddle
		radiance += shine;
	}
	#endif
`,
      t,
    )
    t = swap(
      '#include <opaque_fragment>',
      `
	#ifdef DOUBLE_SIDED
	if (!gl_FrontFacing) outgoingLight = vec3(0.0); // the back of the outer walls, seen through a hairline
	#endif
	#include <opaque_fragment>`,
      t,
    )
    s.fragmentShader = t
  }
  m.customProgramCacheKey = () => 'cannery-building' + high()
  return m
}
