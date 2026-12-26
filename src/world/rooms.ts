// What shines shows the room it stands in. tools/world/rooms.mjs has stood at each of VIEWS (layout.ts) and taken a picture all round, first
// sharp and then five times blurred for rougher and rougher surfaces. Here they become one texture, and a formula that finds the right place in it.
//
// A picture is an octahedron laid flat: up is in the middle, down in the four corners, x to the right and z down. It goes on over its edge
// for half a texel of the smallest level, so that the card can blend across it. The light is stored as its fourth root, 1 being REACH.
import * as THREE from 'three'
import type { Assets } from '../contract.ts'
import { VIEWS, VIEW_BOXES } from './layout.ts'
import type { Shared } from './shade.ts'

export const LEVELS = 6, WIDE = 1024, REACH = 48
/** How much of the width is the octahedron itself. */
export const INNER = 1 - 1 / (WIDE >> (LEVELS - 1))
/** How rough a surface is for which a level was made. */
export const roughAt = (level: number) => 0.85 * (level / (LEVELS - 1)) ** 1.5
/** Where the levels from the second on lie beside each other in rooms-soft.webp, in columns with one picture under the other. */
export const COLUMNS = Array.from({ length: LEVELS - 1 }, (_, i) => ({ w: WIDE >> (i + 1), x: WIDE - (WIDE >> i) }))

export const ROOMS = /* glsl */`
uniform mediump sampler2DArray wRooms; uniform float wRoomsFrom; uniform vec3 wViews[${VIEWS.length}], wViewLow[${VIEW_BOXES.length}], wViewHigh[${VIEW_BOXES.length}];
vec2 wFold(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); return d.y < 0.0 ? (1.0 - abs(d.zx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0) : d.xz; }
/** The way from the place of a picture to what a look from p along r meets, and how far p is from that. */
vec4 wAcross(vec3 p, vec3 r, vec3 at, vec3 low, vec3 high) {
	r = mix(vec3(1e-4), r, step(1e-4, abs(r)));
	vec3 far = max((max(high, p + 0.3) - p) / r, (min(low, p - 0.3) - p) / r); float k = min(min(far.x, far.y), far.z);
	return vec4(p + r * k - at, k);
}
vec3 wPicture(int i, int box, vec3 p, vec3 r, float rough) {
	vec3 low = wViewLow[box]; if (box == 2) low.z = mix(low.z, 13.45, smoothstep(12.4, 13.6, p.z)); // whoever stands before the boilers has their fires for a wall
	vec4 to = wAcross(p, r, wViews[i], low, wViewHigh[box]);
	rough *= sqrt(clamp(to.w / length(to.xyz), 0.02, 2.0)); // what is close to the surface is sharp in it
	vec3 c = textureLod(wRooms, vec3(wFold(to.xyz) * ${(INNER / 2).toFixed(6)} + 0.5, float(i)), ${(LEVELS - 1).toFixed(1)} * pow(min(1.0, rough / 0.85), 0.6667) - wRoomsFrom).rgb;
	c *= c; return c * c * ${REACH.toFixed(1)};
}
/** What a surface at p shows of the room, looking along r. off is where to stand to be in the room and not in its wall. */
vec3 wShine(vec3 p, vec3 off, vec3 r, float rough) {
	vec3 q = p + off;
	if (wOutside(q) > 0.5) return wPicture(${VIEWS.length - 1}, ${VIEW_BOXES.length - 1}, p, r, rough);
	int z = wZone(q); if (z == 2 && q.x < 2.2 && q.z < 5.2) return wPicture(${VIEWS.length - 2}, ${VIEW_BOXES.length - 2}, p, r, rough);
	// The nearest counts the most and the farthest nothing, so that none comes or goes at once.
	vec3 far = vec3(distance(q, wViews[z * 3]), distance(q, wViews[z * 3 + 1]), distance(q, wViews[z * 3 + 2])), w = max(far.x, max(far.y, far.z)) - far; w *= w; w /= max(1e-4, w.x + w.y + w.z);
	w = smoothstep(0.15, 0.85, w); w /= w.x + w.y + w.z;
	vec3 c = vec3(0.0); for (int i = 0; i < 3; i++) if (w[i] > 0.0) c += w[i] * wPicture(z * 3 + i, z, p, r, rough);
	return c;
}
`

/** The files as one texture, and how to fill it again when the graphics card was lost. On low quality it begins with the second level and takes a quarter. */
export async function createRooms(assets: Assets, shared: Shared, high: boolean) {
  const first = high ? 0 : 1, n = VIEWS.length, levels = Array.from({ length: LEVELS - first }, (_, i) => ({ data: null as unknown as Uint8Array, width: WIDE >> (i + first), height: WIDE >> (i + first) }))
  const t = new THREE.CompressedArrayTexture(levels, levels[0]!.width, levels[0]!.height, n, THREE.RGBAFormat as unknown as THREE.CompressedPixelFormat, THREE.UnsignedByteType)
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false
  async function fill() {
    const [sharp, soft] = await Promise.all([high ? assets.pixels('world/rooms.webp') : null, assets.pixels('world/rooms-soft.webp')])
    try {
      const read = (im: ImageBitmap, x: number, w: number) => {
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = w * n
        const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!; g.drawImage(im, -x, 0)
        return new Uint8Array(g.getImageData(0, 0, w, w * n).data.buffer)
      }
      if (sharp) levels[0]!.data = read(sharp, 0, WIDE)
      COLUMNS.forEach(({ x, w }, i) => { levels[i + 1 - first]!.data = read(soft, x, w) })
      t.needsUpdate = true
    } finally { sharp?.close(); soft.close() }
  }
  await fill()
  const v = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
  Object.assign(shared, { wRooms: { value: t }, wRoomsFrom: { value: first }, wViews: { value: VIEWS.map(v) }, wViewLow: { value: VIEW_BOXES.map(b => v(b[0])) }, wViewHigh: { value: VIEW_BOXES.map(b => v(b[1])) } } satisfies Shared)
  return {
    texture: t, fill,
    /** For a material that nobody has given to world.light: the picture of each zone, small and in the form three.js wants. */
    plain(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget[] {
      const make = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene(), layer = { value: 0 }, tone = renderer.toneMapping
      const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide, uniforms: { wRooms: { value: t }, layer }, vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: ROOMS.slice(ROOMS.indexOf('vec2 wFold'), ROOMS.indexOf('/** The way')) + `uniform mediump sampler2DArray wRooms; uniform float layer; varying vec3 way; void main() { vec3 c = textureLod(wRooms, vec3(wFold(way) * ${(INNER / 2).toFixed(6)} + 0.5, layer), 2.0).rgb; c *= c; gl_FragColor = vec4(c * c * ${REACH.toFixed(1)}, 1.0); }`,
      }))
      scene.add(ball); renderer.toneMapping = THREE.NoToneMapping
      const out = [1, 4, 7, 10].map(i => { layer.value = i; return make.fromScene(scene, 0, 0.1, 20, { size: 64 }) })
      renderer.toneMapping = tone; make.dispose(); ball.geometry.dispose(); (ball.material as THREE.Material).dispose()
      return out
    },
  }
}
