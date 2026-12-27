// What one sees of the surge: the wave itself and the water it throws up. At most three draw calls while it runs, and none otherwise. Where it stands comes from surge.ts, here it only gets its shape.
import * as THREE from 'three'
import { SLIP, SEABED, WATER } from './layout.ts'
import { ROOMS } from './rooms.ts'
import { PROBES, type Shared } from './shade.ts'
import { CRESTS, GATE, SIDE, SURGE, crest, force, front, surface, type Surge } from './surge.ts'

/** How much is thrown up: two of five where it breaks against the house, the rest by its foot all the way in. */
const DROPS = 1700, FROTH = 620, FIRST = SURGE.breaks - 0.05
const f = (n: number) => n.toFixed(4)

const HIGH = /* glsl */`
uniform float wFoot, wForce, wRest, wTime; uniform vec3 wEye;
float wCrest(float z) { ${CRESTS.slice(1).map(([z1, y1], i) => { const [z0, y0] = CRESTS[i]!; return `if (z < ${f(z1)}) return mix(${f(y0)}, ${f(y1)}, clamp((z - ${f(z0)}) / ${f(z1 - z0)}, 0.0, 1.0));` }).join(' ')} return 0.0; }
float wFloor(vec2 p) { return p.x > ${f(SLIP.x0)} && p.x < ${f(SLIP.x1)} && p.y < ${f(SLIP.top)} ? max(${f(SEABED)}, (p.y - ${f(SLIP.top)}) * ${f(-SEABED / (SLIP.top - SLIP.bottom))}) : p.y > ${f(GATE + 0.5)} ? 0.0 : ${f(SEABED)}; }
float wTorn(vec2 p) { return sin(p.x * 1.3 + wTime * 2.1) * 0.6 + sin(p.x * 2.9 - p.y * 1.1 - wTime * 3.1) * 0.3; }
/** Metres behind the foot of the wave. Its line is torn. */
float wBehind(vec2 p) { return wFoot - p.y + wTorn(p) * 0.55; }
float wHigh(vec2 p) {
	float d = wBehind(p), rise = smoothstep(0.0, 1.8, d) * wForce, over = max(0.0, max(${f(SLIP.x0)} - p.x, p.x - ${f(SLIP.x1)})), ground = wFloor(p);
	float chop = (sin(p.x * 1.3 + p.y * 2.1 + wTime * 6.0) + sin(p.x * 3.1 - p.y * 2.7 - wTime * 8.0) * 0.6 + sin(p.x * 5.1 + p.y * 4.3 + wTime * 9.0) * 0.2) * 0.075 * rise * smoothstep(1.0, 4.0, distance(p, wEye.xz)); // calm around the eye: a surface that bobs at its height is a flash each time
	if (p.y < ${f(GATE)}) { // the open sea: a hump with a long back
		float tall = (2.6 + 0.4 * wTorn(p * 0.21)) * exp(-max(0.0, d - 3.0) / 13.0); return mix(wRest, tall, rise) + chop * 2.0;
	}
	float top = wCrest(p.y) * (1.0 + 0.3 * wTorn(p * 0.8) * (1.0 - smoothstep(0.0, 4.0, d))); rise *= 1.0 + 0.35 * exp(-abs(d - 1.5) * 1.3); // it stands highest where it breaks
	float edge = min(p.x - ${f(SLIP.x0)}, ${f(SLIP.x1)} - p.x) + 0.35 * wTorn(p.yx * 0.9); // to both sides it falls over the edge of the ramp
	if (over <= 0.0 && p.y < ${f(SLIP.top)}) return max(wRest, ground + (top - ground) * min(1.35, rise) * mix(0.62, 1.0, smoothstep(-0.3, 1.5, edge))) + chop;
	float y = top * rise * (1.0 - smoothstep(0.0, ${f(SIDE)}, over + 0.5 * wTorn(p.yx * 0.7) * step(0.01, over))); return (p.y < ${f(SLIP.top)} ? max(min(0.32, y), top * rise * 0.6 * (1.0 - smoothstep(-0.1, 0.65, -edge))) : y) + chop * min(1.0, y * 3.0) - 0.02;
}
`

export interface Wave { group: THREE.Group; show(seen: boolean): void; frame(alpha: number, level: number): void }

export function createWave(camera: THREE.Camera, shared: Shared, surge: Surge): Wave {
  const group = new THREE.Group(); group.name = 'surge'; group.visible = false
  const u: Shared = { ...shared, wFoot: { value: -60 }, wForce: { value: 0 }, wRest: { value: WATER.calm }, wClock: { value: 0 }, wEye: { value: new THREE.Vector3(0, 99, 0) } }
  const uniforms = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u })

  // Fine where one stands beside it, coarse out at sea.
  const xs: number[] = [], zs: number[] = [], at: number[] = [], tri: number[] = []
  for (let x = -24; x < 2.4; x += 1.8) xs.push(x); for (let x = 2.4; x <= 17.6; x += 0.24) xs.push(x); for (let x = 19.4; x < 46; x += 1.8) xs.push(x)
  for (let z = -64; z < GATE - 0.4; z += 0.7) zs.push(z); for (let z = GATE - 0.2; z <= SURGE.reach + 0.8; z += 0.2) zs.push(z)
  for (const z of zs) for (const x of xs) at.push(x, 0, z)
  for (let j = 1; j < zs.length; j++) for (let i = 1; i < xs.length; i++) {
    if (zs[j]! > GATE + 0.3 && (xs[i]! < SLIP.x0 - SIDE - 0.8 || xs[i - 1]! > SLIP.x1 + SIDE + 0.8)) continue // behind the walls
    const a = (j - 1) * xs.length + i - 1, b = a + 1, c = a + xs.length, d = c + 1; tri.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(tri)
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: uniforms(), transparent: true, fog: true, side: THREE.DoubleSide,
    vertexShader: PROBES + HIGH + /* glsl */`
varying vec3 vAt, vNor, vLit, vFrom; varying vec2 vWay; varying float vDeep, vBehind, vOver;
#include <fog_pars_vertex>
void main() {
	vec2 p = position.xz; float y = wHigh(p), e = 0.12; vBehind = wBehind(p); vDeep = y - wFloor(p); vOver = y - wRest;
	vNor = normalize(vec3(y - wHigh(p + vec2(e, 0.0)), e, y - wHigh(p + vec2(0.0, e))));
	float fall = smoothstep(0.5, 1.6, vBehind) * exp(-max(0.0, vBehind - 1.6) * 0.9) * wForce; // the crest hangs over its own foot
	vAt = vec3(p.x, y, p.y + fall * 0.9 * clamp(y - max(wRest, wFloor(p)), 0.0, 1.5)); vWay = vec2(p.x + y * 0.35, p.y - wFoot * 0.85 - y * 0.9);
	Baked k = wProbe(vAt + vec3(0.0, 0.35, 0.0)); vec3 n = normalize(vNor + vec3(0.0, 0.5, 0.0));
	vLit = k.a * max(0.0, 1.0 + dot(k.aSlope, n)) + k.b * max(0.0, 1.0 + dot(k.bSlope, n)) + wHues(k.live * vec3(1.0, 1.0, 0.35)); // the beam of the lighthouse would make all of it glare
	vFrom = k.aSlope * wLum(k.a) + k.bSlope * wLum(k.b) + vec3(0.0, 0.004, 0.0); for (int i = 0; i < 2; i++) vFrom += wToLamp(i, vAt).xyz * wLum(wHue(i)) * k.live[i];
	vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`,
    fragmentShader: PROBES + ROOMS + /* glsl */`
varying vec3 vAt, vNor, vLit, vFrom; varying vec2 vWay; varying float vDeep, vBehind, vOver; uniform float wTime, wForce;
#include <common>
#include <fog_pars_fragment>
uniform sampler2D wGrain;
float n(vec2 p) { return texture(wGrain, p / 64.0).a; }
float bubbles(vec2 q) { return n(q * 1.7 + wTime * 0.15) * 0.3 + n(q * 5.0 - wTime * 0.25) * 0.26 + n(q * 13.0) * 0.22 + n(q * 37.0 + 5.0) * 0.22; }
float ripple(vec2 p) { return n(p * 0.45 + wTime * vec2(0.2, 0.35)) * 0.6 + n(p * 1.2 - wTime * vec2(0.4, 0.5)) * 0.28 + n(p * 3.1 + wTime * vec2(0.6, -0.5)) * 0.12; } // a unit has eight grains
void main() {
	if (vDeep < 0.012 || vOver < 0.03) discard; // below that it is the sea of sea.ts
	vec3 eye = cameraPosition - vAt; float d = length(eye); eye /= d;
	float e = 0.05, w = ripple(vWay); vec3 nor = normalize(normalize(vNor) + vec3(w - ripple(vWay + vec2(e, 0.0)), 0.0, w - ripple(vWay + vec2(0.0, e))) * 7.0);
	float up = clamp(dot(nor, eye), 0.0, 1.0), fresnel = 0.02 + 0.98 * pow(1.0 - up, 5.0); vec3 r = reflect(-eye, nor); r.y = abs(r.y);
	bool out_ = vAt.z < ${f(GATE)}; vec3 back = out_ ? wSkyColor * (0.5 + 0.8 * r.y) + wMoonColor * pow(max(0.0, dot(r, wMoonDir)), 24.0) * 2.0 : wShine(vAt, nor * 0.2, r, 0.16);
	vec3 c = vLit * vec3(0.03, 0.06, 0.06) + back * fresnel;
	// Foam: all of the foot, in ropes and holes behind it, and it thins out as the water runs off.
	float steep = 1.0 - smoothstep(0.35, 0.85, vNor.y), run = n(vec2(vAt.x * 1.6 + vWay.y * 0.08, vWay.y * 0.16)) * 0.55 + n(vec2(vAt.x * 4.7, vWay.y * 0.4 + wTime * 0.3)) * 0.45; // on its face the water tears into strings
	vec2 q = vWay * vec2(1.0, 0.55) + (vec2(n(vWay * 0.35), n(vWay * 0.35 + 31.0)) - 0.5) * 0.9; float fine = bubbles(q), foot = exp(-max(0.0, vBehind) * 0.8), lip = smoothstep(0.7, 1.4, vBehind) * exp(-max(0.0, vBehind - 1.6) * 0.7);
	float a = n(q * 0.42 + wTime * 0.02) - 0.5, b = n(q * 1.05 + 9.0) - 0.5, web = max(max(1.0 - abs(a) * 9.0, 0.95 - abs(b) * 8.0), 0.9 - abs(n(q * 2.7 + 21.0) - 0.5) * 7.0), torn = n(q * vec2(0.3, 0.12) + 17.0);
	float foam = smoothstep(0.42, 0.78, foot * 0.7 + lip * 0.55 * wForce + (torn - 0.5) * 0.9 + (fine - 0.5) * 2.0) + smoothstep(0.25, 0.8, web + (fine - 0.5) * 2.4) * (0.35 + 0.5 * wForce) + (1.0 - smoothstep(0.0, 0.1, vDeep)) * step(0.5, fine) + steep * wForce * smoothstep(0.46, 0.64, run + (fine - 0.5) * 0.7) * 1.2;
	foam = clamp(foam, 0.0, 1.0); foam = mix(0.42, foam, smoothstep(1.2, 5.0, d)); // close to the eye it is milk: white strings that rush by there would flicker
	c += vLit * vec3(0.02, 0.075, 0.065) * steep * (1.0 - foam); // light comes through where it is thin
	// Foam has a relief of its own, and the lamps show it.
	vec3 N = normalize(vNor), B = cross(vec3(1.0, 0.0, 0.0), N); float s = 0.035; vec3 lump = normalize(N + (vec3(1.0, 0.0, 0.0) * (fine - bubbles(q + vec2(s, 0.0))) + B * (fine - bubbles(q + vec2(0.0, s)))) * 5.0 + vec3(1.0, 0.0, 0.0) * (n(q * 0.8 + 3.0) - n(q * 0.8 + vec2(0.6, 0.0) + 3.0)) * 1.2);
	float shade = clamp(0.42 + 0.85 * dot(lump, normalize(vFrom)), 0.1, 1.35);
	c = mix(c, vLit * vec3(0.84, 0.9, 0.9) * (0.35 + 1.9 * fine * fine) * shade * mix(1.0, 0.75 + 0.5 * run, steep), foam);
	if (!gl_FrontFacing) { gl_FragColor = vec4(vLit * vec3(0.03, 0.07, 0.065) * (0.5 + 1.2 * w) * (1.0 - 0.6 * foam), 0.94); } else // from below: murk, and the foam lies dark on it
	gl_FragColor = vec4(c, max(foam, 1.0 - exp(-7.0 * vDeep / max(0.25, up))) * smoothstep(0.012, 0.05, vDeep));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,
  }))
  water.name = 'surge'; water.frustumCulled = false; water.renderOrder = 1.2; group.add(water)

  // What it throws up: drops that fly and fall, and among them veils of fine water that hang a little longer.
  let seed = 41; const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const from = new Float32Array(DROPS * 4), way = new Float32Array(DROPS * 4)
  for (let i = 0; i < DROPS; i++) {
    const gate = i % 5 < 2, veil = i % 13 === 0, when = gate ? FIRST + roll() * 0.4 : SURGE.breaks + 0.1 + roll() * 1.25, z = gate ? GATE + 0.4 + roll() : front(when) - 0.4 - roll(), much = gate ? 1 : 0.3 + 0.35 * crest(z)
    from.set([SLIP.x0 + 0.2 + roll() * (SLIP.x1 - SLIP.x0 - 0.4), z, when, veil ? 0.6 + roll() * 0.9 : 0.007 + roll() ** 4 * 0.034], i * 4)
    way.set([(roll() - 0.5) * (gate ? 5 : 2.4), (1.5 + roll() * 7) * much, gate ? 1 + roll() * 6 : 2 + roll() * 5 * much, veil ? 1 : 0], i * 4)
  }
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.instanceCount = DROPS
  quad.setAttribute('from', new THREE.InstancedBufferAttribute(from, 4)); quad.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4))
  const spray = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: uniforms(), transparent: true, depthWrite: false, fog: true,
    vertexShader: PROBES + /* glsl */`
attribute vec4 from, way; uniform float wClock; float wCrestAt(float z) { return clamp((${f(SURGE.reach)} - z) / ${f(SURGE.reach - GATE)}, 0.0, 1.0) * 2.0; } varying vec2 vOn; varying vec4 vTone; varying float vVeil, vOver;
#include <fog_pars_vertex>
void main() {
	float age = wClock - from.z, veil = way.w, lasts = mix(1.5, 2.6, veil); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vOn = position.xy; vTone = vec4(0.0); vVeil = veil; vOver = 1.0;
	if (age <= 0.0 || age >= lasts) return;
	vec3 p = vec3(from.x, 0.2 + 1.1 * wCrestAt(from.y), from.y), v = way.xyz; float slow = mix(age, (1.0 - exp(-age * 1.8)) / 1.8, veil); p += v * slow; p.y -= mix(4.9, 0.55, veil) * age * age; if (p.y < -0.6) return;
	vec3 rate = v; rate.y -= 9.8 * age; vec4 mvPosition = viewMatrix * vec4(p, 1.0); vec2 along = normalize((viewMatrix * vec4(rate, 0.0)).xy + 1e-4);
	float size = from.w * mix(1.0, 1.0 + age * 1.3, veil), pull = mix(1.4 + min(4.5, length(rate) * 0.55), 1.0, veil); // a drop is drawn out along its way
	mvPosition.xy += (along * position.y * pull + vec2(along.y, -along.x) * position.x) * size; gl_Position = projectionMatrix * mvPosition; vOver = (inverse(viewMatrix) * mvPosition).y;
	Baked k = wProbe(p + vec3(0.0, 0.2, 0.0)); vTone = vec4((k.a + k.b + wHues(k.live * vec3(1.0, 1.0, 0.25))) * mix(1.3, 0.7, veil), (1.0 - smoothstep(0.55, 1.0, age / lasts)) * smoothstep(0.0, 0.08, age) * mix(0.75 * smoothstep(1.4, 3.6, -mvPosition.z), 0.05, veil));
	#include <fog_vertex>
}`,
    fragmentShader: /* glsl */`
varying vec2 vOn; varying vec4 vTone; varying float vVeil, vOver; uniform sampler2D wGrain;
#include <common>
#include <fog_pars_fragment>
void main() {
	float r = dot(vOn, vOn); if (r > 1.0) discard;
	float grain = texture(wGrain, (vOn * 0.5 + vTone.a * 0.3) * 0.12 + vVeil * 0.31).a;
	gl_FragColor = vec4(vTone.rgb, vTone.a * (1.0 - r) * mix(1.0, (0.4 + 1.2 * grain) * smoothstep(0.0, 0.7, vOver), vVeil)); // where it meets the floor one sees no edge
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,
  }))
  spray.name = 'spray'; spray.frustumCulled = false; spray.renderOrder = 2.6; group.add(spray)
  // The white water that rolls before it and along its edge. Each clot goes up the face and falls over, again and again.
  const clot = new Float32Array(FROTH * 4); for (let i = 0; i < FROTH; i++) clot.set([SLIP.x0 - 0.5 * SIDE + roll() * (SLIP.x1 - SLIP.x0 + SIDE), roll(), roll(), 0.16 + roll() ** 2 * 0.42], i * 4)
  const rolls = new THREE.InstancedBufferGeometry(); rolls.setAttribute('position', quad.getAttribute('position')); rolls.setIndex([0, 1, 2, 0, 2, 3]); rolls.instanceCount = FROTH; rolls.setAttribute('clot', new THREE.InstancedBufferAttribute(clot, 4))
  const froth = new THREE.Mesh(rolls, new THREE.ShaderMaterial({
    uniforms: uniforms(), transparent: true, depthWrite: false, fog: true,
    vertexShader: PROBES + HIGH + /* glsl */`
attribute vec4 clot; varying vec2 vOn; varying vec4 vTone; varying float vSeed;
#include <fog_pars_vertex>
void main() {
	float life = fract(wTime * (0.7 + clot.y * 0.6) + clot.z), side = fract(clot.y * 7.3), d = mix(1.5, -0.35, life) + (side - 0.5) * 0.5; bool crest = clot.z > 0.55; if (crest) d = mix(1.9, 0.55, life) + side * 0.3; /* these ride on top and are thrown forward */ vOn = position.xy; vSeed = clot.y * 40.0 + floor(wTime * (0.7 + clot.y * 0.6) + clot.z) * 3.7; vTone = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
	vec2 p = vec2(clot.x, wFoot); p.y += wTorn(p) * 0.55 - d; if (wForce < 0.03) return;
	float ground = wFloor(p), y = wHigh(vec2(p.x, p.y - 0.25 * step(d, 0.4))), tall = max(0.0, y - max(ground, wRest)); y = max(ground, wRest) + tall * mix(0.35, 1.0, sin(life * 3.14159)) * (0.4 + 0.6 * side) + 0.05; if (crest) y = max(ground, wRest) + tall * (0.98 + 0.28 * sin(life * 3.14159) * side);
	if (y - ground < 0.06 && d > 0.3) return;
	float size = (p.y < ${f(GATE)} ? 0.6 : 1.0) * clot.w * (0.6 + 0.8 * life) * (0.45 + 0.55 * min(1.0, tall)); vec4 mvPosition = viewMatrix * vec4(p.x, y, p.y, 1.0); mvPosition.xy += position.xy * size * vec2(1.25, 0.9); gl_Position = projectionMatrix * mvPosition;
	Baked k = wProbe(vec3(p.x, y + 0.35, p.y)); vTone = vec4((k.a * max(0.0, 1.0 + 0.5 * k.aSlope.y) + k.b + wHues(k.live * vec3(1.0, 1.0, 0.35))) * vec3(0.95, 1.0, 1.0), smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.65, 1.0, life)) * smoothstep(0.03, 0.4, wForce) * smoothstep(1.2, 3.2, -mvPosition.z));
	#include <fog_vertex>
}`,
    fragmentShader: /* glsl */`
varying vec2 vOn; varying vec4 vTone; varying float vSeed; uniform sampler2D wGrain;
#include <common>
#include <fog_pars_fragment>
void main() {
	float r = dot(vOn, vOn); if (r > 1.0) discard; vec2 p = vOn * 0.5 + vSeed;
	float a = texture(wGrain, p * 0.75 / 64.0).a, b = texture(wGrain, p * 2.6 / 64.0).a, c = texture(wGrain, p * 7.0 / 64.0).a, body = a * 0.5 + b * 0.3 + c * 0.2, k = smoothstep(0.44, 0.64, body + 0.24 * (1.0 - 2.0 * r));
	gl_FragColor = vec4(vTone.rgb * (0.35 + 0.9 * body + 0.22 * vOn.y), vTone.a * k * 0.85 * (1.0 - r * r));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,
  }))
  froth.name = 'froth'; froth.frustumCulled = false; froth.renderOrder = 1.4; group.add(froth)
  // Whoever is under it sees black water with froth in it, for as long as it is over their eyes.
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...uniforms(), wUnder: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: PROBES + 'varying vec2 vOn; varying vec3 vLit; void main() { vOn = position.xy; Baked k = wProbe(cameraPosition + vec3(0.0, 0.5, 0.0)); vLit = k.a + k.b + wHues(k.live * vec3(1.0, 1.0, 0.35)); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vOn; varying vec3 vLit; uniform float wUnder, wTime; uniform sampler2D wGrain;
void main() {
	vec2 p = vOn * vec2(1.7, 1.0) * 0.09 + vec2(wTime * 0.012, -wTime * 0.03); float a = texture(wGrain, p).a, b = texture(wGrain, p * 3.1 + a * 0.05).a, froth = smoothstep(0.5, 0.95, a * 0.6 + b * 0.5);
	gl_FragColor = vec4(vLit * mix(vec3(0.02, 0.045, 0.042), vec3(0.045, 0.075, 0.07), froth), wUnder * mix(0.95, 0.99, froth));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
  }))
  under.name = 'under'; under.frustumCulled = false; under.renderOrder = 9; group.add(under); const wUnder = (under.material as THREE.ShaderMaterial).uniforms.wUnder!, eye = u.wEye!.value as THREE.Vector3; let was = 0, below = 0
  for (const m of [water, spray, froth, under]) { m.matrixAutoUpdate = false; const w = (m.material as THREE.ShaderMaterial).uniforms; for (const k in u) w[k] = u[k]! }
  return {
    group,
    show(seen) { group.visible = seen && surge.at >= SURGE.back },
    frame(alpha, level) { const t = surge.at < 0 ? 0 : surge.at + alpha / 60; u.wClock!.value = t; u.wFoot!.value = front(t); u.wForce!.value = force(t); u.wRest!.value = level; spray.visible = t > FIRST && t < SURGE.gone; 
      eye.setFromMatrixPosition(camera.matrixWorld); 
      // One goes under fast and comes up slowly, and does not bob in and out.
      const now = t < SURGE.breaks ? 0 : THREE.MathUtils.smoothstep(surface(eye.x, eye.z, t) - eye.y, -0.45, -0.1), dt = Math.max(0, t - was); was = t; below = t < SURGE.breaks ? 0 : Math.min(below + dt * 5, Math.max(now, below - dt * 0.7)); wUnder.value = below; under.visible = wUnder.value > 0; froth.visible = !under.visible && u.wForce!.value > 0.03 },
  }
}
