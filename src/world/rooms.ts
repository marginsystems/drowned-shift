// What shines shows the room it stands in. tools/world/rooms.ts has stood at each of VIEWS (layout.ts) and taken a picture all round, first
// sharp and then five times blurred for rougher and rougher surfaces. Here they become one texture, and a formula that finds the right place in it.
//
// A picture is an octahedron laid flat: up is in the middle, down in the four corners, x to the right and z down. It goes on over its edge
// for half a texel of the smallest level, so that the card can blend across it. The light is stored as its fourth root, 1 being REACH.
import * as THREE from 'three'
import type { Assets } from '../contract.ts'
import { FIRES, VIEWS, VIEW_BOXES } from './layout.ts'
import type { Shared } from './shade.ts'

export const LEVELS = 6,
  WIDE = 1024,
  REACH = 48
/** How much of the width is the octahedron itself. */
export const INNER = 1 - 1 / (WIDE >> (LEVELS - 1))
/** How rough a surface is for which a level was made. */
export const roughAt = (level: number) => 0.85 * (level / (LEVELS - 1)) ** 1.5
/** Where the levels from the second on lie beside each other in rooms-soft.webp, in columns with one picture under the other. */
export const COLUMNS = Array.from({ length: LEVELS - 1 }, (_, i) => ({ w: WIDE >> (i + 1), x: WIDE - (WIDE >> i) }))

export const ROOMS = /* glsl */ `
uniform mediump sampler2DArray wRooms; uniform float wRoomBias; uniform vec3 wViews[${VIEWS.length}], wViewLow[${VIEW_BOXES.length}], wViewHigh[${VIEW_BOXES.length}];
vec2 wFold(vec3 d) {
	float s = abs(d.x) + abs(d.y) + abs(d.z), x = d.x / s, z = d.z / s;
	return d.y < 0.0 ? vec2((1.0 - abs(z)) * (x < 0.0 ? -1.0 : 1.0), (1.0 - abs(x)) * (z < 0.0 ? -1.0 : 1.0)) : vec2(x, z);
}
/** How far it is from p along r to the side of the box it goes to. Who stands outside of it, on a gantry or in a doorway, makes it larger. */
float wEdge(float p, float r, float low, float high) { return abs(r) < 1e-4 ? 1e4 : max((max(high, p + 0.3) - p) / r, (min(low, p - 0.3) - p) / r); }
/** Whoever stands before the boilers has their fires for a wall, as wide and as high as the boilers are. x, y: where the look goes past there. */
float wFires(float z, float x, float y) { return mix(5.2, ${FIRES}, smoothstep(12.4, 13.6, z) * (1.0 - smoothstep(2.8, 3.2, y)) * (1.0 - smoothstep(1.4, 1.7, min(abs(x - 7.9), abs(x - 13.4))))); }
/** The third picture of the boiler house was taken behind the boilers and knows nothing of the fires. */
float wBehind(float z) { return 1.0 - smoothstep(12.4, 13.6, z); }
vec3 wPicture(int i, int box, vec3 p, vec3 r, float rough) {
	vec3 low = wViewLow[box], high = wViewHigh[box]; if (box == 2) { vec3 past = p + r * max(0.0, p.z - ${FIRES}) / max(1e-3, -r.z); low.z = wFires(p.z, past.x, past.y); }
	float far = min(min(wEdge(p.x, r.x, low.x, high.x), wEdge(p.y, r.y, low.y, high.y)), wEdge(p.z, r.z, low.z, high.z));
	vec3 to = p + r * far - wViews[i];
	rough *= sqrt(clamp(far / length(to), 0.02, 2.0)); // what is close to the surface is sharp in it
	vec3 c = textureLod(wRooms, vec3(wFold(to) * ${(INNER / 2).toFixed(6)} + 0.5, float(i)), max(0.0, ${(LEVELS - 1).toFixed(1)} * pow(min(1.0, rough / 0.85), 0.6667) - 1.0 - wRoomBias)).rgb; // roughAt counts from a level of 1024 that nobody keeps
	c *= c; return c * c * ${REACH.toFixed(1)};
}
/** What a surface at p shows of the room, looking along r. off is where to stand to be in the room and not in its wall. */
vec3 wShine(vec3 p, vec3 off, vec3 r, float rough) {
	vec3 q = p + off;
	if (wOutside(q) > 0.5) return wPicture(${VIEWS.length - 1}, ${VIEW_BOXES.length - 1}, p, r, rough);
	int z = wZone(q); if (z == 2 && q.x < 2.2 && q.z < 5.2) return wPicture(${VIEWS.length - 2}, ${VIEW_BOXES.length - 2}, p, r, rough);
	// The nearest counts the most and the farthest nothing, so that none comes or goes at once.
	vec3 far = vec3(distance(q, wViews[z * 3]), distance(q, wViews[z * 3 + 1]), distance(q, wViews[z * 3 + 2])), w = max(far.x, max(far.y, far.z)) - far; w *= w;
	if (z == 2) w.z *= wBehind(q.z);
	// Where all three are equally far there is nothing to share out, and the first one is as good as the others.
	float all = w.x + w.y + w.z; w = all > 1e-5 ? smoothstep(0.15, 0.85, w / all) : vec3(1.0, 0.0, 0.0); w /= w.x + w.y + w.z;
	vec3 c = vec3(0.0); for (int i = 0; i < 3; i++) if (w[i] > 0.0) c += w[i] * wPicture(z * 3 + i, z, p, r, rough);
	return c;
}
`

/** The file as one texture, and how to fill it again when the graphics card was lost. It begins with the second level (or third on phones) and takes a quarter of what it would with the first. */
export async function createRooms(assets: Assets, shared: Shared, phone = false) {
  const n = VIEWS.length,
    cols = phone ? COLUMNS.slice(1) : COLUMNS,
    levels = cols.map(({ w }) => ({ data: null as unknown as Uint8Array, width: w, height: w }))
  // Nothing in it is compressed. This is the one array texture that takes levels made by hand: a DataArrayTexture uploads the first alone (WebGLTextures.js in
  // three 0.180), and with RGBA this one goes the plain way, through texSubImage3D.
  const t = new THREE.CompressedArrayTexture(
    levels,
    levels[0]!.width,
    levels[0]!.height,
    n,
    THREE.RGBAFormat as unknown as THREE.CompressedPixelFormat,
    THREE.UnsignedByteType,
  )
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = false
  async function fill() {
    const soft = await assets.pixels('world/rooms-soft.webp')
    try {
      const read = (x: number, w: number) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = w * n
        const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!
        g.drawImage(soft, -x, 0)
        const data = new Uint8Array(g.getImageData(0, 0, w, w * n).data.buffer)
        canvas.width = canvas.height = 0
        return data
      }
      cols.forEach(({ x, w }, i) => {
        levels[i]!.data = read(x, w)
      })
      t.needsUpdate = true
    } finally {
      soft.close()
    }
  }
  await fill()
  const v = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
  Object.assign(shared, {
    wRooms: { value: t },
    wRoomBias: { value: phone ? 1 : 0 },
    wViews: { value: VIEWS.map(v) },
    wViewLow: { value: VIEW_BOXES.map(b => v(b[0])) },
    wViewHigh: { value: VIEW_BOXES.map(b => v(b[1])) },
  } satisfies Shared)
  const plainLod = phone ? '0.0' : '1.0'
  return {
    texture: t,
    fill,
    /** For a material that nobody has given to world.light: the picture of each zone, small and in the form three.js wants. */
    plain(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget[] {
      const make = new THREE.PMREMGenerator(renderer),
        scene = new THREE.Scene(),
        layer = { value: 0 },
        tone = renderer.toneMapping
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(5, 32, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { wRooms: { value: t }, layer },
          vertexShader:
            'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader:
            ROOMS.slice(ROOMS.indexOf('vec2 wFold'), ROOMS.indexOf('/** How far it is')) +
            `uniform mediump sampler2DArray wRooms; uniform float layer; varying vec3 way; void main() { vec3 c = textureLod(wRooms, vec3(wFold(way) * ${(INNER / 2).toFixed(6)} + 0.5, layer), ${plainLod}).rgb; c *= c; gl_FragColor = vec4(c * c * ${REACH.toFixed(1)}, 1.0); }`,
        }),
      )
      scene.add(ball)
      renderer.toneMapping = THREE.NoToneMapping
      const out = [1, 4, 7, 10].map(i => {
        layer.value = i
        return make.fromScene(scene, 0, 0.1, 20, { size: 64 })
      })
      renderer.toneMapping = tone
      make.dispose()
      ball.geometry.dispose()
      ;(ball.material as THREE.Material).dispose()
      return out
    },
  }
}
