// What moves in the cannery when nobody does: hooks on chains in the draught, drops from the roof, the lines the tides leave on the
// slip, and now and then somebody in oilskins who goes past a window. None of it can be touched and none of it changes the game.
//
// Everything hangs on ctx.now and on where the eye is, never on chance, so that a run looks the same twice.
import * as THREE from 'three'
import type { Ctx, ZoneId } from '../contract.ts'
import { DECK, PROPS, SLIP, STAIRS, WATER, WINDOWS, slipFloor, type WindowPlace } from './layout.ts'
import { PROBES, lightMaterial, type Shared } from './shade.ts'

export interface Life {
  group: THREE.Group
  /** By how much the sea stands higher than its lowest, in metres. It rests a little higher after each tide. Only to look at: no more than the way to the chain on the slip. */
  readonly creep: number
  /** How hard the draught blows right now, see gust(). */
  readonly gust: number
  /** Who goes past which window, for the tests. */
  readonly passing: { window: WindowPlace; at: THREE.Vector3 } | null
  step(dt: number, tide: number): void
  frame(alpha: number, zone: string): void
  /** Right before a picture: only what hangs in a room that is in it. */
  show(seen: (zone: string) => boolean, zone?: string): void
  reset(): void
}
const dice = (n: number) => {
  const s = Math.sin(n * 91.7 + 47.3) * 43758.5453
  return s - Math.floor(s)
}
const LOW = WATER.calm - 0.08 // no line yet: under the water at its lowest
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

// ---------------------------------------------------------------- the draught
/** How much more than ever things swing: 0 in still air. A gust goes through the house every 17 seconds or so, and a hard one when a tide starts. */
export function gust(now: number, tide: number, start: number): number {
  const slot = Math.floor(now / 17),
    k = (now - slot * 17 - dice(slot) * 9) / 7,
    blow = k > 0 && k < 1 ? Math.sin(k * Math.PI) ** 2 * (0.5 + 0.9 * dice(slot + 0.5)) : 0
  const since = start < 0 || now < start ? 1e9 : now - start
  return Math.min(2.6, 0.5 * tide + blow * (1 + 0.4 * tide) + 2 * Math.exp(-since / 5) * (1 - Math.exp(-since * 2.5)))
}

/** Chains with hooks: zone, x, where they are made fast, z, length. They hang from what is there, and end over everybody's head. */
export const CHAINS: readonly (readonly [ZoneId, number, number, number, number])[] = [
  ['cold', -19.4, 3.24, 9.5, 0.85],
  ['cold', -15, 3.24, 9.1, 0.7],
  ['cold', -15, 3.24, 10.2, 0.95],
  ['cold', -11.2, 3.24, 9.3, 0.8],
  ['cold', -7.4, 3.24, 9.9, 0.9],
  ['packing', -14.75, 4.95, -7.1, 2.35],
  ['packing', -8.6, 4.95, -5.4, 2.55],
  ['packing', -8.6, 4.95, -10.6, 2.2],
  ['packing', -1.2, 4.95, -8.2, 2.5],
  ['packing', -20.6, 4.95, -10.2, 2.4],
  ['slipway', 8.1, 6.85, -14.6, 3.5],
  ['slipway', 12.2, 6.85, -14.6, 4.1],
  ['slipway', 9.4, 6.85, -6.6, 4.3],
  ['slipway', 19.9, 6.85, -6.6, 4],
  ['slipway', 4.6, 6.85, -6.6, 4.4],
  ['boiler', 10.65, 6.75, 15.3, 4.3],
  ['boiler', 14.25, 6.75, 15.8, 3.9],
  ['boiler', 4.8, 6.75, 14.6, 4.2],
  ['boiler', 19, 6.75, 15.2, 4.1],
]
const HOOK: [number, number][] = [
  [0, 0.02],
  [0.004, -0.05],
  [0.03, -0.095],
  [0.062, -0.13],
  [0.068, -0.175],
  [0.04, -0.21],
  [-0.005, -0.215],
  [-0.04, -0.19],
  [-0.055, -0.145],
] // x, y under the last link

/** A chain is two crossed ribbons that the shader cuts into links, a hook is a bent rod. One mesh: `only` puts together the triangles of the rooms that are in the picture, and nothing of the others. */
function chains(
  shared: Shared,
  wGust: THREE.IUniform<number>,
): { mesh: THREE.Mesh; only(seen: (zone: string) => boolean): void } {
  const at: number[] = [],
    normal: number[] = [],
    hang: number[] = [],
    link: number[] = [],
    tri: number[] = [],
    parts = new Map<string, [number, number]>()
  const put = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    h: readonly number[],
    u: number,
    v: number,
    kind: number,
  ) => {
    at.push(x, y, z)
    normal.push(nx, ny, nz)
    hang.push(...h)
    link.push(u, v, kind)
    return at.length / 3 - 1
  }
  const n = new THREE.Vector3(),
    t = new THREE.Vector3(),
    side = new THREE.Vector3(),
    p = new THREE.Vector3()
  for (const [zone, x, y, z, long] of CHAINS) {
    const first = tri.length,
      h = [x, y, z, long],
      turn = dice(x * 3 + z) * Math.PI,
      body = long - 0.22,
      rows = Math.ceil(body / 0.7)
    for (const [k, a] of [turn, turn + Math.PI / 2].entries()) {
      const c = Math.cos(a),
        s = Math.sin(a),
        w = 0.03
      for (let i = 0; i <= rows; i++) {
        const d = (body * i) / rows,
          l = put(x - c * w, y - d, z - s * w, -s, 0, c, h, -1, d / 0.05, k),
          r = put(x + c * w, y - d, z + s * w, -s, 0, c, h, 1, d / 0.05, k)
        if (i) tri.push(l - 2, l, r - 2, r - 2, l, r)
      }
    }
    const c = Math.cos(turn),
      s = Math.sin(turn),
      sides = 5
    HOOK.forEach(([hx, hy], i) => {
      const a = HOOK[Math.max(0, i - 1)]!,
        b = HOOK[Math.min(HOOK.length - 1, i + 1)]!
      t.set((b[0] - a[0]) * c, b[1] - a[1], (b[0] - a[0]) * s).normalize()
      side.set(-s, 0, c)
      p.crossVectors(t, side)
      const r = i === HOOK.length - 1 ? 0.002 : 0.0095
      for (let j = 0; j < sides; j++) {
        const f = (j / sides) * 2 * Math.PI
        n.copy(side).multiplyScalar(Math.cos(f)).addScaledVector(p, Math.sin(f))
        const o = put(x + hx * c + n.x * r, y - body + hy + n.y * r, z + hx * s + n.z * r, n.x, n.y, n.z, h, 0, 0, 2)
        if (i) {
          const q = o - sides,
            next = ((j + 1) % sides) - j
          tri.push(q, o, q + next, q + next, o, o + next)
        }
      }
    })
    const had = parts.get(zone)
    if (had) had[1] = tri.length
    else parts.set(zone, [first, tri.length])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('hang', new THREE.Float32BufferAttribute(hang, 4))
  g.setAttribute('link', new THREE.Float32BufferAttribute(link, 3))
  g.setIndex(tri)
  // Each swings in its own time, the long ones slowly, and the lower end a little behind the upper.
  const SWING = /* glsl */ `
	{ float d = hang.y - transformed.y, w = sqrt(9.8 / hang.w), own = hang.x * 3.7 + hang.z * 5.3, t = wTime * w - 0.35 * d / hang.w;
	vec2 a = (0.016 + 0.034 * wGust) * vec2(sin(t + own) + 0.4 * sin(t * 1.13 + own * 2.0), 0.6 * sin(t * 0.97 + own * 3.0) + 0.3 * sin(t * 1.21 + own));
	transformed.xz += a * d; transformed.y += 0.5 * dot(a, a) * d; }`
  // An oval ring one way and an edge the other, in turns down the chain. Far away it thickens to a line, for a line that is thinner than a point would flicker.
  const LINK = /* glsl */ `
	if (vLink.z < 1.5) { float y = mod(vLink.y + vLink.z, 2.0) - 1.0, wide = fwidth(vLink.x) * 0.7;
		float ring = abs(length(vec2(vLink.x, max(0.0, abs(y) - 0.22) * 1.65)) - 0.72) - 0.24, edge = max(abs(vLink.x) - 0.22, abs(1.0 - abs(y)) - 0.68);
		if (mix(min(ring, edge), abs(vLink.x) - 0.45, smoothstep(0.5, 1.4, wide)) > wide * 0.5) discard; }`
  const own = { wTime: shared.wTime!, wGust },
    vertex = (s: string) =>
      'attribute vec4 hang; attribute vec3 link; varying vec3 vLink; uniform float wTime, wGust;\n' +
      s.replace('#include <begin_vertex>', '#include <begin_vertex>\n	vLink = link;' + SWING)
  const m = new THREE.MeshStandardMaterial({ color: 0x4d3d33, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own)
    s.vertexShader = vertex(s.vertexShader)
    s.fragmentShader = 'varying vec3 vLink;\n' + s.fragmentShader.replace('#include <map_fragment>', LINK)
  }
  m.customProgramCacheKey = () => 'cannery-chains'
  lightMaterial(m, shared)
  const dark = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  dark.onBeforeCompile = s => {
    Object.assign(s.uniforms, own)
    s.vertexShader = vertex(s.vertexShader)
    s.fragmentShader = 'varying vec3 vLink;\n' + s.fragmentShader.replace('#include <map_fragment>', LINK)
  }
  dark.customProgramCacheKey = () => 'cannery-chains-shadow'
  const mesh = new THREE.Mesh(g, m)
  mesh.name = 'chains'
  mesh.customDepthMaterial = dark
  mesh.castShadow = true
  mesh.receiveShadow = false
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  const every = new Uint16Array(tri),
    index = g.index!,
    rooms = [...parts].map(([zone, [from, to]]) => ({ zone, piece: every.subarray(from, to) }))
  index.setUsage(THREE.DynamicDrawUsage)
  let had = -1
  return {
    mesh,
    only(seen) {
      let now = 0
      for (let i = 0; i < rooms.length; i++) if (seen(rooms[i]!.zone)) now |= 1 << i
      if (now === had) return
      had = now
      let n = 0
      for (let i = 0; i < rooms.length; i++)
        if (now & (1 << i)) {
          const { piece } = rooms[i]!
          ;(index.array as Uint16Array).set(piece, n)
          n += piece.length
        }
      index.needsUpdate = true
      g.setDrawRange(0, n)
      mesh.visible = n > 0
    },
  }
}

// ---------------------------------------------------------------- drops
const CELL = 1.4,
  BEAT = 0.4 // the rings in the puddles of shade.ts keep to these, so a drop lands where and when its ring begins
export interface Drip {
  zone: ZoneId
  x: number
  z: number
  phase: number
  top: number
  floor: number
  cell: [number, number] | null
}
/** Where it drips. In a room that is every hollow of the floor with a ring of its own, thinned out; at the mouth of the slip it runs off the lintel. */
export function drips(noise: { data: ArrayLike<number>; width: number }): Drip[] {
  const { data, width: n } = noise,
    texel = (x: number, y: number, c: number) => data[((((y % n) + n) % n) * n + (((x % n) + n) % n)) * 4 + c]! / 255
  const look = (x: number, y: number) => {
    const u = (x / 64) * n - 0.5,
      v = (y / 64) * n - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j
    return (
      (texel(i, j, 0) * (1 - f) + texel(i + 1, j, 0) * f) * (1 - g) +
      (texel(i, j + 1, 0) * (1 - f) + texel(i + 1, j + 1, 0) * f) * g
    )
  }
  const out: Drip[] = []
  const under = (x: number, z: number) =>
    PROPS.some(p => x > p.x0 - 0.3 && x < p.x1 + 0.3 && z > p.z0 - 0.3 && z < p.z1 + 0.3) ||
    Object.values(STAIRS).some(s => x > s.x0 - 0.3 && x < s.x1 + 0.3 && z > s.z0 - 0.3 && z < s.z1 + 0.3)
  // layer: which scan lies on the floor, wet: how wet the map says it is. Both belong to the formula of the puddles in shade.ts.
  for (const [zone, x0, x1, z0, z1, top, layer, wet, most] of [
    ['packing', -21.5, 1.6, -16.6, 0.6, 5.5, 3, 0.85, 26],
    ['cold', -21.5, -4.4, 1.9, 16.9, 3.3, 5, 0.5, 10],
    ['boiler', -3.2, 22, 10.4, 17, 7.4, 4, 0.55, 16],
    ['slipway', 2.8, 22, -4.6, 4.6, 7.4, 4, 0.8, 22],
  ] as const) {
    const found: [number, Drip][] = []
    for (let i = Math.floor(x0 / CELL); i <= x1 / CELL; i++)
      for (let j = Math.floor(z0 / CELL); j <= z1 / CELL; j++) {
        const x = (i + 0.5) * CELL,
          z = (j + 0.5) * CELL
        if (texel(i * 8, j * 8, 3) < 0.5 || x < x0 || x > x1 || z < z0 || z > z1 || under(x, z)) continue
        const deep =
          look(x * 0.55 + layer * 7, z * 0.55 + layer * 7) * 0.65 + look(x * 2.3 + 3, z * 2.3 + 3) * 0.2 + 0.21 * wet
        found.push([
          deep,
          {
            zone,
            x,
            z,
            phase: texel(i * 8, j * 8, 0) * 9,
            top: zone === 'slipway' && x < 6.2 && z > 3.2 ? DECK - 0.1 : top,
            floor: 0,
            cell: [i, j],
          },
        ])
      }
    found.sort((a, b) => b[0] - a[0])
    for (const [, d] of found.slice(0, most)) out.push(d)
    if (zone === 'slipway')
      for (let k = 0; k < 14; k++)
        out.push({
          zone,
          x: SLIP.x0 + 0.35 + k * 0.485 + dice(k) * 0.2,
          z: -17.2 + dice(k + 0.3) * 0.25,
          phase: dice(k + 0.7) * 9,
          top: SLIP.mouth - 0.1 - dice(k + 0.1) * 0.5,
          floor: slipFloor(-17.2),
          cell: null,
        })
  }
  return out
}
function drops(shared: Shared, wSea: THREE.IUniform<number>, wFog: THREE.IUniform<number>): Map<string, THREE.Mesh> {
  const all = drips((shared.wGrain!.value as THREE.DataTexture).image as { data: Uint8Array; width: number }),
    out = new Map<string, THREE.Mesh>()
  const position = new THREE.Float32BufferAttribute(
    [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1],
    3,
  )
  const m = new THREE.ShaderMaterial({
    uniforms: { ...shared, wSea, wFog },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, // water only ever catches light: a drop is never darker than what is behind it
    vertexShader:
      PROBES +
      /* glsl */ `
attribute vec4 drip; attribute vec3 cell; attribute float land; centroid varying vec2 vOn; varying vec4 vTone; varying float vRing; uniform float wTime, wSea, wFog; uniform sampler2D wGrain;
void main() {
	float beat = wTime * ${BEAT.toFixed(1)} + drip.z, age = fract(beat), n = floor(beat), y = land < -0.01 ? max(land, wSea) : land; vec3 p; float a;
	vRing = position.z; vOn = position.xy;
	// The drop that is on its way belongs to the next beat, the ring to the one that has just been.
	vec2 off = cell.z * (textureLod(wGrain, ((cell.xy + (n + 1.0 - position.z) * vec2(17.0, 29.0)) * 8.0 + 0.5) / 512.0, 0.0).yz - 0.5) * 0.4;
	vec3 to = vec3(drip.x + off.x, y, drip.y + off.y); float d = distance(cameraPosition, to);
	if (vRing > 0.5) { float s = age / ${BEAT.toFixed(1)}; p = to + vec3(position.x, 0.0, position.y) * (0.015 + 0.3 * s) * step(s, 0.35) + vec3(0.0, 0.012, 0.0); a = 0.5 * (1.0 - s / 0.35) * (1.0 - smoothstep(5.0, 11.0, d)); }
	else { float t = sqrt(2.0 * (drip.w - y) / 9.8) - (1.0 - age) / ${BEAT.toFixed(1)}, fall = 4.9 * t * t, streak = 0.02 + min(fall, 9.8 * t * 0.022);
		vec3 way = to - cameraPosition, side = normalize(vec3(-way.z, 0.0, way.x));
		// How near it comes is for the drop itself to say: the place where it lands is 1.65 m under the eye, however close the drop goes by.
		float near = distance(cameraPosition, vec3(to.x, drip.w - fall + 0.5 * streak, to.z)); a = step(0.0, t) * 0.75 * (1.0 - smoothstep(9.0, 17.0, d)) * smoothstep(0.5, 1.6, near);
		p = vec3(to.x, drip.w - fall + streak * position.y, to.z) + side * position.x * max(0.0028, d * 0.0007); }
	Baked k = wProbe(vec3(to.x, max(0.6, min(p.y, 3.0)), to.z)); a *= exp(-wFog * wFog * d * d); vTone = vec4(wAll(k) * 1.5 + 0.004, a);
	gl_Position = a > 0.004 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
    fragmentShader: /* glsl */ `
centroid varying vec2 vOn; varying vec4 vTone; varying float vRing;
void main() {
	// A streak is thinner than a pixel: without the bounds its edge runs far past 1 and turns the drop inside out.
	float r = length(vOn), a = vRing > 0.5 ? smoothstep(0.72, 0.88, r) * (1.0 - smoothstep(0.88, 1.0, r)) : max(0.0, 1.0 - vOn.x * vOn.x) * (1.0 - 0.7 * clamp(vOn.y, 0.0, 1.0));
	gl_FragColor = vec4(vTone.rgb, vTone.a * a);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
  })
  for (const zone of new Set(all.map(d => d.zone))) {
    const list = all.filter(d => d.zone === zone),
      g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', position)
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    g.setAttribute(
      'drip',
      new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(d => [d.x, d.z, d.phase, d.top])), 4),
    )
    g.setAttribute(
      'cell',
      new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(d => (d.cell ? [...d.cell, 1] : [0, 0, 0]))), 3),
    )
    g.setAttribute('land', new THREE.InstancedBufferAttribute(new Float32Array(list.map(d => d.floor)), 1))
    g.instanceCount = list.length
    const mesh = new THREE.Mesh(g, m)
    mesh.name = 'drops ' + zone
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 2.7
    mesh.visible = false
    out.set(zone, mesh)
  }
  return out
}

// ---------------------------------------------------------------- what the tides leave
/** The slip under the highest water so far is black and slick, and at each of the last four tides' heights lies a line of weed and froth. */
function strand(shared: Shared, wMarks: THREE.IUniform<THREE.Vector4>, wFog: THREE.IUniform<number>): THREE.Mesh {
  const at: number[] = [],
    tri: number[] = [],
    from = SLIP.top,
    to = -17.1,
    rows = 14
  const sheet = (point: (i: number, j: number) => [number, number, number], cols: number) => {
    const first = at.length / 3
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        at.push(...point(i / cols, j / rows))
        if (i && j) {
          const d = first + j * (cols + 1) + i,
            a = d - cols - 2
          tri.push(a, a + 1, d, a, d, d - 1)
        }
      }
  }
  sheet((i, j) => {
    const z = from + (to - from) * j
    return [SLIP.x0 + 0.02 + (SLIP.x1 - SLIP.x0 - 0.04) * i, slipFloor(z) + 0.012, z]
  }, 6)
  for (const [x, s] of [
    [SLIP.x0, 1],
    [SLIP.x1, -1],
  ] as const)
    sheet((i, j) => {
      const z = from + (to - from) * j
      return [x + s * 0.012, slipFloor(z) * (1 - i) - 0.19 * i * Math.min(1, -slipFloor(z) / 0.2), z]
    }, 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(tri)
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, wMarks, wFog },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      vertexShader:
        PROBES +
        /* glsl */ `
varying vec3 vAt, vLit;
void main() { vAt = position; Baked k = wProbe(position + vec3(0.0, 0.4, 0.0)); vLit = wAll(k); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
varying vec3 vAt, vLit; uniform vec4 wMarks; uniform float wFog; uniform sampler2D wGrain;
float n(vec2 p) { return texture(wGrain, p / 64.0).g; }
void main() {
	vec2 p = vec2(vAt.x + vAt.y * 2.0, vAt.z); float wave = (n(p * 0.8) - 0.5) * 0.09 + (n(p * 3.1 + 7.0) - 0.5) * 0.035, high = max(max(wMarks.x, wMarks.y), max(wMarks.z, wMarks.w));
	float up = vAt.y + wave, film = 1.0 - smoothstep(high - 0.05, high + 0.004, up);
	// Weed lies along the line in dark ribbons, and a little froth dries at its upper edge. The older the line, the less there is of it.
	float weed = 0.0, froth = 0.0, patch_ = n(p * 0.9 + 3.0), curl = n(p * 6.0) * 2.6, near = 1.0 - smoothstep(0.004, 0.02, fwidth(p.x));
	float ribbon = 1.0 - smoothstep(0.03, 0.11, min(abs(n(vec2(p.x * 4.0 + curl, p.y * 17.0 + curl)) - 0.5), abs(n(vec2(p.x * 7.0 - curl, p.y * 11.0 + 5.0)) - 0.47)));
	float lace = (1.0 - smoothstep(0.02, 0.08, abs(n(p * 34.0) - 0.5))) * smoothstep(0.45, 0.62, n(p * 4.3 + 9.0)); lace = mix(0.18, lace, near); ribbon = mix(0.5, ribbon, near);
	for (int i = 0; i < 4; i++) { float d = up - wMarks[i], keep = 1.0 - 0.22 * float(i);
		weed = max(weed, smoothstep(-0.055, -0.02, d) * (1.0 - smoothstep(0.004, 0.014, d)) * smoothstep(0.3, 0.55, patch_) * keep);
		froth = max(froth, smoothstep(-0.008, 0.002, d) * (1.0 - smoothstep(0.006, 0.016, d)) * keep); }
	weed *= ribbon; froth *= lace;
	vec3 c = mix(vec3(0.012, 0.018, 0.014), mix(vec3(0.004, 0.005, 0.002), vec3(0.034, 0.027, 0.011), smoothstep(0.35, 0.7, n(p * 31.0))), weed); float a = max(film * 0.4, weed * 0.94); c = mix(c, vec3(0.2, 0.21, 0.18), froth); a = max(a, froth * 0.4);
	float far = distance(cameraPosition, vAt) * wFog; gl_FragColor = vec4(c * vLit * 3.0, a * exp(-far * far));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
    }),
  )
  m.name = 'strand'
  m.matrixAutoUpdate = false
  m.renderOrder = 0.5
  return m
}

// ---------------------------------------------------------------- somebody outside
/** From the inner face of the wall to where he goes, in metres. The boards hang at 0, the wall ends at 0.4 and the mist that he shows against begins at 2.6. */
export const OUTSIDE = 2
const PASS = { every: 40, spread: 30, first: 22, long: 9, half: 2.4, near: 2.2, far: 17, free: 9.5 }
/** How far along his way he is, 0 to 1, after `t` seconds. One leg is stiff: he lurches and waits, and in the middle he stands still and looks in. */
export function gait(t: number): { way: number; step: number; look: number } {
  const STOP = 3.6,
    stand = 1.7,
    walk = t < STOP ? t : Math.max(STOP, t - stand),
    steps = walk / 1.15,
    i = Math.floor(steps),
    f = steps - i
  const way = (i + 0.2 * f + 0.8 * smooth(0.25, 0.8, f)) / ((PASS.long - stand) / 1.15)
  return {
    way: Math.min(1, way),
    step: steps,
    look: smooth(STOP, STOP + 0.45, t) * (1 - smooth(STOP + stand - 0.3, STOP + stand + 0.1, t)),
  }
}
/** A flat shape that turns to the eye, black against the mist: a sou'wester, a long oilskin, arms that hang too low and a boathook that drags behind. */
function somebody(
  shared: Shared,
  wFog: THREE.IUniform<number>,
): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry()
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1.5, -0.1, 0, 1.2, -0.1, 0, 1.2, 2.3, 0, -1.5, 2.3, 0], 3),
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: {
        wFog,
        wFlash: shared.wFlash!,
        wAt: { value: new THREE.Vector3() },
        wGait: { value: new THREE.Vector4() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
uniform vec3 wAt; uniform vec4 wGait; varying vec2 vP;
void main() { vP = position.xy; vec3 way = wAt - cameraPosition, side = normalize(vec3(-way.z, 0.0, way.x)) * wGait.z; gl_Position = projectionMatrix * viewMatrix * vec4(wAt + side * position.x + vec3(0.0, position.y, 0.0), 1.0); }`,
      fragmentShader: /* glsl */ `
uniform vec4 wGait; uniform vec3 wAt; uniform float wFlash, wFog; varying vec2 vP; // the step, the look, which way, how much of him there is
float rod(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 d = b - a; float k = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * k) - mix(r0, r1, k); }
float blend(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
void main() {
	float phase = wGait.x * 3.14159265, lurch = sin(phase * 2.0 - 0.7), sway = sin(phase), look = wGait.y; vec2 p = vP;
	vec2 hip = vec2(0.02 * lurch, 0.93 + 0.035 * lurch), chest = hip + vec2(0.2 + 0.04 * lurch - 0.1 * look, 0.44 + 0.03 * look), head = chest + vec2(0.17 - 0.14 * look, 0.2 + 0.02 * lurch + 0.06 * look);
	// Legs: the near one swings, the far one is stiff and is pulled after.
	float d = rod(p, hip, vec2(0.26 * sway, 0.02 + 0.07 * max(0.0, cos(phase))), 0.1, 0.06); d = min(d, rod(p, hip, vec2(-0.05 - 0.24 * sway, 0.0), 0.1, 0.065));
	// The coat: shoulders, back, and a hem that swings.
	float coat = rod(p, chest + vec2(-0.02, 0.02), hip + vec2(-0.04, -0.1), 0.2, 0.2); coat = blend(coat, rod(p, hip, hip + vec2(-0.05 - 0.06 * lurch, -0.42), 0.19, 0.25), 0.12); d = blend(d, coat, 0.05);
	// Arms that reach below the knee; the back one drags the boathook.
	vec2 hand = chest + vec2(0.13 + 0.1 * sway, -0.93), back = chest + vec2(-0.3 - 0.05 * lurch, -0.72);
	d = blend(d, rod(p, chest + vec2(0.06, -0.02), chest + vec2(0.17 + 0.03 * sway, -0.46), 0.085, 0.06), 0.05); d = min(d, rod(p, chest + vec2(0.17 + 0.03 * sway, -0.46), hand, 0.058, 0.035));
	d = min(d, rod(p, chest + vec2(-0.1, -0.02), back, 0.085, 0.045)); d = min(d, rod(p, back + vec2(0.18, 0.3), vec2(-1.38, 0.03), 0.017, 0.015)); d = min(d, rod(p, vec2(-1.3, 0.09), vec2(-1.36, 0.2), 0.014, 0.004));
	// The head hangs, and the hat has a brim that is long at the back. When he looks in it is even on both sides, and he straightens up.
	d = blend(d, rod(p, chest + vec2(0.04, 0.04), head, 0.08, 0.065), 0.04); d = min(d, length((p - head + vec2(0.0, 0.03)) * vec2(1.12, 0.88)) - 0.105);
	vec2 h = p - head - vec2(-0.015, 0.03); float tilt = -0.2 * (1.0 - look); h = vec2(h.x * cos(tilt) - h.y * sin(tilt), h.x * sin(tilt) + h.y * cos(tilt));
	d = min(d, max(length(h * vec2(0.95, 1.0)) - 0.13, -h.y - 0.02)); d = blend(d, rod(h, vec2(-0.06, 0.012), vec2(mix(-0.31, -0.185, look), mix(-0.075, -0.028, look)), 0.034, 0.016), 0.02); d = blend(d, rod(h, vec2(0.06, 0.012), vec2(mix(0.155, 0.185, look), mix(-0.03, -0.028, look)), 0.034, 0.016), 0.02);
	float a = (1.0 - smoothstep(-0.012, 0.014 + fwidth(d), d)) * wGait.w * smoothstep(0.0, 0.5, p.y + 0.1), far = distance(cameraPosition, wAt) * wFog; a *= exp(-far * far); if (a < 0.004) discard;
	gl_FragColor = vec4(vec3(0.004, 0.006, 0.008) + vec3(0.03, 0.04, 0.05) * smoothstep(-0.03, 0.0, d) * (1.0 + 4.0 * wFlash), a);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,
    }),
  )
  m.name = 'somebody'
  m.frustumCulled = false
  m.renderOrder = 2.6
  m.visible = false
  m.matrixAutoUpdate = false
  return m
}

export function createLife(ctx: Ctx, shared: Shared): Life {
  const group = new THREE.Group()
  group.name = 'life'
  const wGust = { value: 0 },
    wFog = { value: 0 },
    wSea = { value: WATER.calm as number },
    marks = new THREE.Vector4()
  shared.wGust = wGust // the fish in the cold store hang in the same draught, see shade.ts
  const chain = chains(shared, wGust),
    drop = drops(shared, wSea, wFog),
    weed = strand(shared, { value: marks }, wFog),
    man = somebody(shared, wFog)
  group.add(chain.mesh, weed, man, ...drop.values())
  const { wAt, wGait } = man.material.uniforms as {
    wAt: THREE.IUniform<THREE.Vector3>
    wGait: THREE.IUniform<THREE.Vector4>
  }
  let start = -1,
    tides = 0,
    creep = 0,
    level = 0,
    blow = 0,
    wait = 0,
    times = 0,
    since = 0,
    side = 1,
    here = '',
    shown = 0,
    middle = 0
  const pass: { window: WindowPlace; at: THREE.Vector3 } = { window: WINDOWS[0]!, at: wAt.value }
  let on = false
  ctx.bus?.on('tide:start', () => {
    start = ctx.now
    tides++
    marks.set(LOW, marks.x, marks.y, marks.z)
  }) // x belongs to the tide that comes now and grows with it, however high the ones before stood

  /** Whether one of the drowned is near this window, on either side of it: then nobody else goes past. */
  const taken = (w: WindowPlace) => {
    for (const z of ctx.zombies?.list ?? []) {
      const p = z.position
      if (Math.hypot(p.x - w.at[0], p.z - w.at[2]) < PASS.free) return true
    }
    return false
  }
  /** The window that the eye looks at, if it is one of this room, near enough and free. */
  function choose(): WindowPlace | null {
    const e = ctx.camera.matrixWorld.elements,
      x = e[12]!,
      z = e[14]!,
      long = Math.hypot(e[8]!, e[10]!) || 1
    let best: WindowPlace | null = null,
      most = 0.72
    for (const w of WINDOWS) {
      if (w.open || w.zone !== here) continue
      const dx = w.at[0] - x,
        dz = w.at[2] - z,
        d = Math.hypot(dx, dz),
        out = Math.abs(Math.sin(w.yaw)) > 0.5 ? Math.abs(dx) : Math.abs(dz),
        cos = (-dx * e[8]! - dz * e[10]!) / (d * long)
      if (d > PASS.near && d < PASS.far && out > d * 0.45 && cos > most && !taken(w)) {
        most = cos
        best = w
      }
    }
    return best
  }
  function reset() {
    start = -1
    tides = creep = level = blow = since = shown = 0
    on = man.visible = false
    times = 0
    wait = PASS.first + dice(0.5) * PASS.spread
    marks.setScalar(LOW)
    wGust.value = 0
    wSea.value = WATER.calm
  }
  reset()
  return {
    group,
    get creep() {
      return creep * (1 - level)
    },
    get gust() {
      return blow
    },
    get passing() {
      return on ? pass : null
    },
    step(dt, tide) {
      level = tide
      blow = gust(ctx.now, tide, start)
      creep += (Math.min(0.17, 0.03 * Math.max(0, tides - 1)) - creep) * Math.min(1, dt / 5)
      marks.x = Math.max(marks.x, WATER.calm + (WATER.high - WATER.calm) * tide - 0.06 * dice(tides + 0.4)) // late tides all rise as high: each leaves its line a few centimetres elsewhere
      if (on) {
        since += dt
        shown = Math.max(0, Math.min(1, shown + (taken(pass.window) || pass.window.zone !== here ? -dt * 3 : dt * 2)))
        if (since > PASS.long || (shown === 0 && since > 0.2)) {
          on = false
          wait = PASS.every + dice(++times + 0.5) * PASS.spread
        }
      } else if ((wait -= dt) <= 0) {
        const w = choose()
        if (!w) return
        const e = ctx.camera.matrixWorld.elements,
          along = Math.abs(Math.sin(w.yaw)) > 0.5 ? 2 : 0,
          wall = 2 - along,
          off = Math.abs(e[12 + wall]! - w.at[wall]!)
        pass.window = w
        since = shown = 0
        on = true
        side = dice(times + 0.2) < 0.5 ? -1 : 1
        middle = Math.max(-0.9, Math.min(0.9, ((w.at[along]! - e[12 + along]!) * OUTSIDE) / Math.max(1.5, off))) // where the look through the middle of the window meets his way
      }
    },
    show(seen, zone = here) {
      here = zone
      chain.only(seen)
      weed.visible = seen('slipway')
      for (const [z, m] of drop) m.visible = z === here && !(on && weed.visible) // while somebody goes past and the slip is in view too, four draw calls are enough
    },
    frame(alpha, zone) {
      here = zone
      wGust.value = blow
      if (ctx.scene.fog instanceof THREE.FogExp2) wFog.value = ctx.scene.fog.density
      wSea.value = WATER.calm + (WATER.high - WATER.calm) * level + creep * (1 - level)
      man.visible = on
      if (!on) return
      const w = pass.window,
        t = Math.min(PASS.long, since + alpha / 60),
        g = gait(t),
        k = middle + side * PASS.half * (2 * g.way - 1),
        out = Math.sin(w.yaw) * OUTSIDE,
        back = Math.cos(w.yaw) * OUTSIDE,
        x = Math.abs(back) > 1 // yaw looks into the room, so this leads out of it
      wAt.value.set(w.at[0] + (x ? k : out), 0, w.at[2] + (x ? back : k))
      const e = ctx.camera.matrixWorld.elements,
        rx = -(wAt.value.z - e[14]!),
        rz = wAt.value.x - e[12]!
      wGait.value.set(
        g.step,
        g.look,
        Math.sign((x ? rx : rz) * side) || 1,
        shown * smooth(0, 0.5, t) * (1 - smooth(PASS.long - 0.5, PASS.long, t)),
      )
    },
    reset,
  }
}
