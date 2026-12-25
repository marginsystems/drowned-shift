// The air in the cannery: moonlight and lamp light that shows in the damp, and mist that lies on the floor and thickens with the tide.
import * as THREE from 'three'
import { MAX_BOARDS, type Ctx, type WindowId, type ZombieView } from '../contract.ts'
import { BUILDING, HIGH, LAMPS, MOON, WALL, WINDOW, WINDOWS, ZONES, type V3 } from './layout.ts'
import { PROBES, type Shared } from './shade.ts'

const zone = (id: string) => ZONES.findIndex(z => z.id === id)

/** The cones under the lamps, in one mesh. A side seen flat on is bright and one seen along its edge is not, which makes the whole look round and soft. */
function cones(shared: Shared): THREE.Mesh {
  const at: number[] = [], normal: number[] = [], color: number[] = [], data: number[] = [], tri: number[] = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3()
  /** A tube from one ring of points to another. */
  const tube = (from: THREE.Vector3[], to: THREE.Vector3[], c: V3, strong: number, z: number, fade: number) => {
    const k = from.length, first = at.length / 3, end = to.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(k)
    const put = (p: THREE.Vector3, long: number) => { at.push(...p.toArray()); normal.push(...n.toArray()); color.push(...c); data.push(long, strong, z, fade) }
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k, o = first + i * 4
      for (const [p, q] of [[from[i]!, to[i]!], [from[j]!, to[j]!]] as const) { a.copy(q).sub(end); b.copy(q).sub(p).normalize(); n.copy(a).addScaledVector(b, -a.dot(b)).normalize(); put(p, 0); put(q, p.distanceTo(q)) }
      tri.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
    }
  }
  for (const l of LAMPS) {
    if (l.kind === 'wall' || l.kind === 'red' || l.kind === 'tube') continue
    const d = new THREE.Vector3(...l.dir).normalize(), side = new THREE.Vector3(1, 0, 0); if (Math.abs(d.x) > 0.9) side.set(0, 0, 1)
    side.addScaledVector(d, -side.dot(d)).normalize(); const up = new THREE.Vector3().crossVectors(d, side), fire = l.kind === 'fire'
    const wide = Math.tan(fire ? 0.6 : Math.min(l.cone / 2, 0.85) * 0.8), long = fire ? 2.6 : l.at[1] / Math.max(0.35, -d.y), ring = (r: number, k: number) => Array.from({ length: 20 }, (_, i) => new THREE.Vector3(...l.at).addScaledVector(d, k).addScaledVector(side, Math.cos((i / 20) * 2 * Math.PI) * r).addScaledVector(up, Math.sin((i / 20) * 2 * Math.PI) * r))
    tube(ring(fire ? 0.2 : 0.14, 0.02), ring(long * wide, long), l.color, fire ? 0.1 : l.kind === 'flood' ? 0.085 : 0.075, zone(l.zone), fire ? 0.9 : 1.7)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('data', new THREE.Float32BufferAttribute(data, 4)); g.setIndex(tri)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec3 tone; attribute vec4 data; varying vec3 vAt, vFace, vTone; varying vec4 vData; uniform float wPower[4];
void main() { vAt = position; vFace = normal; vTone = tone * wPower[int(data.z + 0.5)]; vData = data; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
varying vec3 vAt, vFace, vTone; varying vec4 vData; uniform float wTime;
uniform sampler2D wGrain;
float n(vec3 p) { return 0.5 * (texture(wGrain, p.xy / 64.0).r + texture(wGrain, p.zy / 64.0).g); }
void main() {
	vec3 eye = cameraPosition - vAt; float d = length(eye), flat_ = abs(dot(normalize(vFace), eye / d));
	float dust = 0.55 + 0.9 * n(vAt * 0.9 + vec3(wTime * 0.08, -wTime * 0.05, wTime * 0.06)) * n(vAt * 2.7 - vec3(wTime * 0.1, 0.0, 0.0));
	float s = vData.y * flat_ * flat_ * dust / (1.0 + pow(vData.x / vData.w, 2.0)) * smoothstep(0.0, 1.1, vAt.y) * smoothstep(0.3, 2.0, d);
	gl_FragColor = vec4(vTone * s, 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
  }))
  m.frustumCulled = false; m.renderOrder = 3; m.name = 'cones'
  return m
}

/** How far from the middle of the wall the light in the air begins. The wall ends at 0.2 m, and the planks on a window lie on it. */
const CLEAR = 0.26
/** Planks go on from the edges to the middle: the order is SLOT in src/stations/boards.ts, which this part may not read. Each covers this much of its sixth of the window. */
const SLOTS = [0, 5, 1, 4, 2, 3], COVERS = 0.82, nobody: readonly ZombieView[] = []
/** How strong the light in the gaps is, for each part of them. An eye gets used to the dark: the fewer gaps, the more it sees in each. But every plank takes
 *  light away from the whole: with none it is 3.2, with all six 1.8, and in between it goes straight from one to the other. */
const inGaps = (planks: number) => (3.2 - 1.4 * planks / MAX_BOARDS) / (1 - COVERS * planks / MAX_BOARDS), LOW = 0.007, PANE = 0.012
interface Low { id: WindowId; k: number; x: boolean; wall: number; a: number; w: number; out: number; along: number; planks: number }
/** Moonlight through each window: a slanted box from the opening down to the floor. What is added is the way the look goes through it, so it has no edges.
 *  At the low windows it comes in between the planks, and whoever stands outside takes his part of it away. */
function shafts(shared: Shared): { mesh: THREE.Mesh; frame(dt: number, ctx: Ctx): void } {
  const way = new THREE.Vector3(...MOON).normalize(), from: number[] = [], wide: number[] = [], high: number[] = [], strong: number[] = [], gaps: number[] = [], low: Low[] = []
  const add = (axis: 'x' | 'z', wall: number, x: number, w: number, y0: number, y1: number, k: number, id?: WindowId) => {
    const inward = (axis === 'x' ? way.z : way.x) * -Math.sign(wall)
    if (inward < 0.2) return // the moon does not get in here
    // It begins before the planks. For an eye in the light the far face draws, and where that face lies in the wall the planks would hide all the haze before them.
    const s = CLEAR / inward
    const [fx, fy, fz] = axis === 'x' ? [x - w / 2, y0, wall] : [wall, y0, x - w / 2]
    from.push(fx + way.x * s, fy + way.y * s, fz + way.z * s); wide.push(...(axis === 'x' ? [w, 0, 0] : [0, 0, w])); high.push(0, y1 - y0, 0); strong.push(k, y1 / -way.y - s)
    // A low window is measured on the inner face of the wall, where the planks hang. The light has come down through the wall by then: the lintel keeps the uppermost part dark.
    gaps.push(id ? (-way.y * WALL / inward) / (y1 - y0) : 0, 0, 0.5, 0)
    if (id) low.push({ id, k: gaps.length / 4 - 1, x: axis === 'x', wall, a: x - w / 2, w, out: Math.sign(wall), along: (axis === 'x' ? way.x : way.z) / inward, planks: 0 })
  }
  for (const w of WINDOWS) if (!w.open) { const x = Math.abs(Math.sin(w.yaw)) < 0.5; add(x ? 'x' : 'z', w.at[x ? 2 : 0], w.at[x ? 0 : 2], w.width, WINDOW.sill, WINDOW.top, LOW * inGaps(0), w.id as WindowId) }
  for (const h of HIGH) add(h.axis, h.wall, h.at, h.w, h.y0, h.y1, PANE)
  const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)
  g.index = box.index; g.setAttribute('position', box.getAttribute('position'))
  for (const [k, v, n] of [['origin', from, 3], ['wide', wide, 3], ['high', high, 3]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), n))
  g.instanceCount = strong.length / 2
  const power = new THREE.InstancedBufferAttribute(new Float32Array(strong), 2); power.setUsage(THREE.DynamicDrawUsage); g.setAttribute('strong', power)
  /** For each shaft: how much of it the lintel keeps dark (0: no low window), how many planks there are, and where somebody stands in the light, and how much of it is his. */
  const gap = new THREE.InstancedBufferAttribute(new Float32Array(gaps), 4); gap.setUsage(THREE.DynamicDrawUsage); g.setAttribute('gaps', gap)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared, way: { value: way } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec3 origin, wide, high; attribute vec2 strong; attribute vec4 gaps; uniform vec3 way; varying vec3 vAt; flat varying vec3 vEye, vRow0, vRow1, vRow2; flat varying vec2 vStrong; flat varying vec4 vGaps;
void main() {
	vGaps = gaps;
	vAt = origin + wide * position.x + high * position.y + way * strong.y * position.z; vStrong = strong;
	mat3 box = transpose(inverse(mat3(wide, high, way * strong.y))); vRow0 = box[0]; vRow1 = box[1]; vRow2 = box[2];
	vEye = vec3(dot(vRow0, cameraPosition - origin), dot(vRow1, cameraPosition - origin), dot(vRow2, cameraPosition - origin));
	gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`,
    fragmentShader: /* glsl */`
varying vec3 vAt; flat varying vec3 vEye, vRow0, vRow1, vRow2; flat varying vec2 vStrong; flat varying vec4 vGaps; uniform float wTime, wFlash;
uniform sampler2D wGrain;
float n(vec3 p) { return 0.5 * (texture(wGrain, p.xy / 64.0).r + texture(wGrain, p.zy / 64.0).g); }
const float SLOT[${MAX_BOARDS}] = float[${MAX_BOARDS}](${SLOTS.map(v => v.toFixed(1)).join(', ')});
/** How much light there is between the lower edge of the window and this height. Between two heights it is the difference: exact, and so without noise or steps. */
float lit(float y, float x) {
	y = min(y, 1.0 - vGaps.x); float open = y;
	for (int i = 0; i < ${MAX_BOARDS}; i++) {
		float there = clamp(vGaps.y - float(i), 0.0, 1.0), lean = (fract(sin(float(i) * 12.9 + vGaps.x * 7.3) * 4375.5) - 0.5) * 0.09;
		open -= there * clamp(y - (SLOT[i] + ${((1 - COVERS) / 2).toFixed(2)}) / ${MAX_BOARDS.toFixed(1)} - lean * (x - 0.5), 0.0, ${(COVERS / MAX_BOARDS).toFixed(4)});
	}
	return open;
}
void main() {
	bool within = all(greaterThan(vEye, vec3(0.0))) && all(lessThan(vEye, vec3(1.0)));
	vec3 ray = normalize(vAt - cameraPosition), r = vec3(dot(vRow0, ray), dot(vRow1, ray), dot(vRow2, ray)), a = -vEye / r, b = (1.0 - vEye) / r, near = min(a, b), far = max(a, b);
	float t0 = max(0.0, max(near.x, max(near.y, near.z))), t1 = min(far.x, min(far.y, far.z)), here = length(vAt - cameraPosition);
	// Of the two sides that the look goes through, one draws: the first, or the last one when the eye is inside.
	if (t1 <= t0 || (!within && here > 0.5 * (t0 + t1))) discard;
	vec3 middle = cameraPosition + ray * 0.5 * (t0 + t1); float along = clamp(vEye.z + r.z * 0.5 * (t0 + t1), 0.0, 1.0);
	float dust = 0.45 + 1.1 * n(middle * 0.8 + vec3(wTime * 0.08, -wTime * 0.05, wTime * 0.06)) * (0.5 + n(middle * 2.3 - vec3(wTime * 0.1, 0.0, 0.0)));
	// The dust gets thin towards the sides, or a shaft would end in a line: the mean of 1.25 (1 - x⁴) along the look, across and up.
	// With the 1.25 a shaft holds as much dust as an even one. A look from side to side keeps its brightness, one along the middle gets up to 1.56 times as much.
	vec4 e = 2.0 * vec4(vEye.xy + r.xy * t0, vEye.xy + r.xy * t1) - 1.0; vec2 p = e.xy, q = e.zw, thin = 1.25 - 0.25 * (p * p * p * p + p * p * p * q + p * p * q * q + p * q * q * q + q * q * q * q);
	float s = vStrong.x * min(t1 - t0, 5.0) * thin.x * thin.y * dust * (1.0 - 0.75 * along) * smoothstep(0.0, 0.4, vAt.y + 0.25);
	if (vGaps.x != 0.0) {
		vec2 m = vEye.xy + r.xy * 0.5 * (t0 + t1); float y0 = vEye.y + r.y * t0, y1 = vEye.y + r.y * t1, half_ = 0.5 * max(abs(y1 - y0), 0.012);
		float share = (lit(m.y + half_, m.x) - lit(m.y - half_, m.x)) / (2.0 * half_);
		s *= max(share, 0.0) * (1.0 - vGaps.w * (1.0 - smoothstep(0.14, 0.26, abs(m.x - vGaps.z))));
	}
	gl_FragColor = vec4(vec3(0.5, 0.72, 1.0) * s * (1.0 + 4.0 * wFlash), 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
  }))
  m.frustumCulled = false; m.renderOrder = 3; m.name = 'shafts'
  const now = gap.array as Float32Array; let moved = false
  const set = (i: number, v: number) => { v = Math.fround(v); if (now[i] !== v) { now[i] = v; moved = true } }
  return {
    mesh: m,
    frame(dt, ctx) {
      moved = false
      for (const w of low) {
        const planks = Math.min(MAX_BOARDS, ctx.rules?.boards.get(w.id) ?? MAX_BOARDS), i = w.k * 4, step = dt * 7
        if (planks !== w.planks) { w.planks += Math.max(-step, Math.min(step, planks - w.planks)); set(i + 1, w.planks); power.array[w.k * 2] = LOW * inGaps(w.planks); power.needsUpdate = true }
        // Who stands before the window: the nearer, the more of the light is behind him. Two metres away he is too low to be in it.
        let much = 0, where = now[i + 2]!
        for (const z of ctx.zombies?.list ?? nobody) {
          if (z.state !== 'outside' && z.state !== 'window') continue
          const far = ((w.x ? z.position.z : z.position.x) - w.wall) * w.out; if (far < -0.4 || far > 1.6) continue
          const at = ((w.x ? z.position.x : z.position.z) + Math.max(0, far) * w.along - w.a) / w.w, k = Math.min(1, (1.6 - far) / 0.8); if (at < -0.2 || at > 1.2 || k <= much) continue
          much = k; where = at
        }
        const k = Math.min(1, dt * 9); set(i + 2, now[i + 3]! < 0.02 ? where : now[i + 2]! + (where - now[i + 2]!) * k); const next = now[i + 3]! + (much - now[i + 3]!) * k; set(i + 3, next < 0.002 ? 0 : next)
      }
      if (moved) gap.needsUpdate = true
    },
  }
}

/** Soft puffs that always face the eye, lit by the probes. Each keeps to its own bit of floor. */
function mist(shared: Shared, tide: THREE.IUniform<number>): THREE.Mesh {
  const at: number[] = [], how: number[] = []
  let seed = 77
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // Behind each window hangs a bright bank of it, so that whoever comes up to the boards stands out black against it.
  for (const w of WINDOWS) for (const far of w.open ? [] : [2.6, 5.5]) {
    const x = Math.sign(w.outside[0] - w.at[0]) * Number(Math.abs(w.outside[0] - w.at[0]) > 1), z = Math.sign(w.outside[2] - w.at[2]) * Number(Math.abs(w.outside[2] - w.at[2]) > 1)
    at.push(w.at[0] + x * far, 1.5 + far * 0.05, w.at[2] + z * far); how.push(-0.62, -0.8, 1.9 + far * 0.55, roll())
  }
  const lay = (x0: number, x1: number, z0: number, z1: number, count: number, calm: number, high: number) => { for (let i = 0; i < count; i++) { at.push(x0 + (x1 - x0) * roll(), 0.35 + roll() * 0.35, z0 + (z1 - z0) * roll()); how.push(calm, high, 2.2 + roll() * 2.2, roll()) } }
  lay(-21, -5, 2.5, 16.5, 16, 0.1, 0.17); lay(4, 21, -16, -1, 16, 0.05, 0.2); lay(6.5, 13.5, -24, -14, 8, 0.12, 0.26); lay(-21, 1, -16.5, -11, 12, 0.02, 0.17); lay(-2, 21, 13.5, 16.8, 8, 0.03, 0.12)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('how', new THREE.InstancedBufferAttribute(new Float32Array(how), 4)); g.instanceCount = how.length / 4
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared, wTide: tide }, transparent: true, depthWrite: false,
    vertexShader: PROBES + /* glsl */`
attribute vec3 place; attribute vec4 how; varying vec2 vUv2; varying vec4 vTone; varying float vY, vSeed; uniform float wTide, wTime;
void main() {
	float t = wTime * 0.05 + how.w * 6.28; bool bank = how.x < 0.0; vec3 c = place + vec3(sin(t), 0.0, cos(t * 0.8)) * (bank ? 0.25 : 1.2);
	vec3 way = c - cameraPosition; float d = length(way.xz); vec3 side = normalize(vec3(-way.z, 0.0, way.x) + 1e-5);
	vec3 p = c + side * position.x * how.z + vec3(0.0, position.y * (bank ? 1.9 : 0.95), 0.0);
	Baked k = wProbe(c + vec3(0.0, 0.5, 0.0));
	vTone = bank ? vec4(vec3(0.12, 0.165, 0.2) * (1.0 + 5.0 * wFlash), -mix(how.x, how.y, wTide)) : vec4((k.a + k.b) * 0.9, mix(how.x, how.y, wTide) * smoothstep(0.8, 3.5, d)); vUv2 = position.xy; vY = p.y; vSeed = how.w;
	// For an eye outside they are only blobs before the windows.
	vec2 past = max(vec2(${BUILDING.x0.toFixed(1)}, ${BUILDING.z0.toFixed(1)}) - cameraPosition.xz, cameraPosition.xz - vec2(${BUILDING.x1.toFixed(1)}, ${BUILDING.z1.toFixed(1)})); if (bank && max(past.x, past.y) > 0.0) vTone.a = 0.0;
	gl_Position = vTone.a > 0.004 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
    fragmentShader: /* glsl */`
varying vec2 vUv2; varying vec4 vTone; varying float vY, vSeed; uniform float wTime;
uniform sampler2D wGrain;
float n(vec2 p) { return texture(wGrain, p / 64.0).b; }
void main() {
	vec2 q = vUv2 * vec2(2.4, 1.6) + vSeed * 40.0;
	float s = (1.0 - smoothstep(0.1, 1.0, length(vUv2))) * (0.35 + 0.9 * n(q + vec2(wTime * 0.07, -wTime * 0.03)) * (0.5 + n(q * 2.3 - wTime * 0.05))) * smoothstep(0.0, 0.55, vY); // gone where it touches the floor, or the floor cuts it off in a line
	gl_FragColor = vec4(vTone.rgb, vTone.a * s);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
  }))
  m.frustumCulled = false; m.renderOrder = 2.5; m.name = 'mist'
  return m
}

export function createAir(shared: Shared, tide: THREE.IUniform<number>): { group: THREE.Group; frame(dt: number, ctx: Ctx): void } {
  const group = new THREE.Group(), moon = shafts(shared); group.name = 'air'
  group.add(cones(shared), moon.mesh, mist(shared, tide))
  return { group, frame: moon.frame }
}
