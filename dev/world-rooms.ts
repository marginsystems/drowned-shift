// Takes the pictures all round that src/world/rooms.ts shows in everything that shines. Opened by tools/world/rooms.ts, not by hand.
import * as THREE from 'three'
import type { Ctx } from '../src/contract.ts'
import { createBus } from '../src/core/bus.ts'
import { VIEWS, ZONES, zoneOf } from '../src/world/layout.ts'
import { createLook } from '../src/world/look.ts'
import { COLUMNS, INNER, LEVELS, REACH, WIDE, roughAt } from '../src/world/rooms.ts'

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>('#world')! }),
  files = new THREE.TextureLoader()
const url = (path: string) => new URL('../' + path, location.href).href,
  n = VIEWS.length
const get = async (path: string) => {
  const r = await fetch(url(path))
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r
}
let seed = 1961
const ctx = {
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(75, 1, 0.03, 200),
  renderer,
  bus: createBus(),
  quality: 'high',
  now: 0,
  random: () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  },
  assets: {
    texture: async (path: string, o?: { srgb?: boolean; repeat?: boolean }) => {
      const t = await files.loadAsync(url(path))
      if (o?.srgb) t.colorSpace = THREE.SRGBColorSpace
      if (o?.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
      return t
    },
    binary: async (path: string) => (await get(path)).arrayBuffer(),
    // The pictures that we are about to take are black until then: the first round is lit by the bake alone.
    pixels: async (path: string) =>
      path.startsWith('world/rooms')
        ? createImageBitmap(new ImageData(WIDE, WIDE * n))
        : createImageBitmap(await (await get(path)).blob()),
  },
} as unknown as Ctx
const shared: Record<string, THREE.IUniform> = {},
  look = await createLook(ctx, shared),
  keep = look.open()
for (const o of ctx.scene.children) o.visible = keep.includes(o)
renderer.toneMapping = THREE.NoToneMapping
renderer.outputColorSpace = THREE.LinearSRGBColorSpace
renderer.shadowMap.enabled = false
ctx.scene.fog = null
ctx.scene.background = null
ctx.scene.environment = null

// ---- from a cube to an octahedron, blurred as GGX would
const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        from: { value: null },
        wide: { value: 1 },
        rough: { value: 0 },
        face: { value: 1 },
        many: { value: 1 },
      },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform samplerCube from; uniform float wide, rough, face, many;
vec3 look(vec2 e) { // e: -1 to 1 is the octahedron, and what lies beyond is folded back
	if (abs(e.x) > 1.0) e = vec2(sign(e.x) * (2.0 - abs(e.x)), -e.y); if (abs(e.y) > 1.0) e = vec2(-e.x, sign(e.y) * (2.0 - abs(e.y)));
	vec3 d = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
	if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0);
	return normalize(d);
}
vec3 take(vec3 d, float level) { return min(textureLod(from, d, level).rgb, vec3(${REACH.toFixed(1)})); }
float back(uint i) { i = (i << 16u) | (i >> 16u); i = ((i & 0x55555555u) << 1u) | ((i & 0xAAAAAAAAu) >> 1u); i = ((i & 0x33333333u) << 2u) | ((i & 0xCCCCCCCCu) >> 2u); i = ((i & 0x0F0F0F0Fu) << 4u) | ((i & 0xF0F0F0F0u) >> 4u); i = ((i & 0x00FF00FFu) << 8u) | ((i & 0xFF00FF00u) >> 8u); return float(i) * 2.3283064365386963e-10; }
void main() {
	vec2 at = vec2(gl_FragCoord.x, gl_FragCoord.y); vec3 sum = vec3(0.0); float all = 0.0;
	if (rough == 0.0) for (int i = 0; i < 16; i++) { sum += take(look(((at + (vec2(i % 4, i / 4) - 1.5) / 4.0) / wide * 2.0 - 1.0) / ${INNER.toFixed(6)}), 0.0); all++; }
	else {
		vec3 n = look((at / wide * 2.0 - 1.0) / ${INNER.toFixed(6)}), t = normalize(cross(abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n)), b = cross(n, t); float a = rough * rough;
		for (uint i = 0u; i < uint(many); i++) {
			float u = (float(i) + 0.5) / many, v = 6.2831853 * back(i), c = sqrt((1.0 - u) / (1.0 + (a * a - 1.0) * u)), s = sqrt(1.0 - c * c);
			vec3 h = t * s * cos(v) + b * s * sin(v) + n * c, l = 2.0 * dot(n, h) * h - n; float nl = dot(n, l); if (nl <= 0.0) continue;
			float q = c * c * (a * a - 1.0) + 1.0, pdf = a * a / (3.14159265 * q * q) / 4.0, level = max(0.0, 0.5 * log2(6.0 * face * face / (many * pdf * 12.566371)) + 0.5);
			sum += take(l, level) * nl; all += nl;
		}
	}
	gl_FragColor = vec4(pow(sum / all / ${REACH.toFixed(1)}, vec3(0.25)), 1.0);
}`,
    }),
  ),
  flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  card = new THREE.Scene()
card.add(quad)
const u = quad.material.uniforms,
  pause = () => new Promise(r => setTimeout(r))

/** One round: every place, seen in the light of the bake and in what the last round has put into the texture. */
async function round(face: number, many: number, say: (s: string) => void): Promise<Uint8Array[]> {
  const cube = new THREE.WebGLCubeRenderTarget(face, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    }),
    camera = new THREE.CubeCamera(0.05, 150, cube)
  const out = COLUMNS.map(({ w }) => new Uint8Array(w ** 2 * 4 * n)) // the levels from 512 down, as the game takes them
  for (let i = 0; i < n; i++) {
    const [x, y, z] = VIEWS[i]!,
      home = zoneOf(x, z)
    for (const g of look.building.children)
      g.visible = home
        ? g.name === home ||
          g.name === 'outside' ||
          g.name === 'glass' ||
          g.name === 'signs' ||
          g.name.startsWith('door:')
        : true
    camera.position.set(x, y, z)
    camera.update(renderer, ctx.scene)
    for (let l = 1; l < LEVELS; l++) {
      const w = COLUMNS[l - 1]!.w,
        into = new THREE.WebGLRenderTarget(w, w, { depthBuffer: false }),
        part = w * w * 4
      u.from!.value = cube.texture
      u.wide!.value = w
      u.rough!.value = roughAt(l)
      u.face!.value = face
      u.many!.value = many
      renderer.setRenderTarget(into)
      renderer.render(card, flat)
      renderer.readRenderTargetPixels(into, 0, 0, w, w, out[l - 1]!.subarray(i * part, (i + 1) * part))
      into.dispose()
    }
    renderer.setRenderTarget(null)
    say(`place ${i + 1} of ${n}`)
    await pause()
  }
  cube.dispose()
  return out
}
async function pack(parts: { data: Uint8Array; w: number; x: number }[], quality: number): Promise<string> {
  const canvas = new OffscreenCanvas(Math.max(...parts.map(p => p.x + p.w)), Math.max(...parts.map(p => p.w * n))),
    g = canvas.getContext('2d')!
  g.fillRect(0, 0, canvas.width, canvas.height)
  for (const { data, w, x } of parts)
    g.putImageData(new ImageData(new Uint8ClampedArray(data.buffer as ArrayBuffer), w, w * n), x, 0)
  const b = new Uint8Array(
    await (
      await canvas.convertToBlob(quality > 1 ? { type: 'image/png' } : { type: 'image/webp', quality })
    ).arrayBuffer(),
  )
  let s = ''
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
  return btoa(s)
}
Object.assign(window, {
  zones: ZONES,
  async take(face: number, quality: number) {
    const say = (s: string) => console.log(s),
      rooms = shared.wRooms!.value as THREE.CompressedArrayTexture
    const first = await round(256, 64, s => say('first round, ' + s))
    first.forEach((data, l) => {
      ;(rooms.mipmaps[l] as { data: Uint8Array }).data = data
    })
    rooms.needsUpdate = true
    const last = await round(face, 256, s => say('second round, ' + s))
    return pack(
      COLUMNS.map(({ w, x }, i) => ({ data: last[i]!, w, x })),
      quality,
    )
  },
})
document.body.dataset.ready = '1'
