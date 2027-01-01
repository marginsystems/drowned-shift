// Coloured lamps: the red lamp of the tide, the amber bulb in the cold, the fires, the harbour lights. What they do to the building is baked, those that
// turn or swing as a set of their own (shade.ts). Here they light what moves, the gun, the hands and the drowned, with an edge, a highlight and a shadow.
//
// What stands between a lamp and a point comes from a picture of distances all round the lamp, six squares in a row of one sheet. It is drawn
// when the map is there, and those that can see a door again when it has opened or shut, a square with each picture, so a lamp costs no shadow map while the game runs.
import * as THREE from 'three'
import type { Glow } from '../contract.ts'
import type { Shared } from './shade.ts'
import { covers, distance, type Box, type Part } from './sight.ts'

/** How many there can be. The shader looks at each of them for each point, and most are too far away after one line. */
export const GLOWS = 8
/** Points along the side of a square, and how near to a lamp something can stand and still count: less than that is its own cage. */
const SIDE = 128,
  NEAR = 0.22
/** How far from the place its squares were drawn from a lamp may be, in metres: a lantern swings. */
export const SWING = 0.8

export const GLOW = /* glsl */ `
uniform vec4 gAt[${GLOWS}], gLight[${GLOWS}], gWay[${GLOWS}]; uniform vec3 gFrom[${GLOWS}]; uniform highp sampler2D gFar;
/** How much of lamp i gets to a point that is v away from it, past the building. 0..1, soft over about two points of the sheet.
 * A lantern swings, but its squares were drawn from one place: gFrom. */
float gFree(int i, vec3 v) {
	v += gAt[i].xyz - gFrom[i];
	vec3 a = abs(v), s = vec3(greaterThanEqual(v, vec3(0.0))) * 2.0 - 1.0; vec2 uv; float side;
	if (a.x >= a.y && a.x >= a.z) { uv = vec2(s.x * v.z, v.y) / a.x; side = s.x > 0.0 ? 0.0 : 1.0; }
	else if (a.y >= a.z) { uv = vec2(s.y * v.x, v.z) / a.y; side = s.y > 0.0 ? 2.0 : 3.0; }
	else { uv = vec2(-s.z * v.x, v.y) / a.z; side = s.z > 0.0 ? 4.0 : 5.0; }
	float far = length(v), least = far - 0.05 - 0.02 * far;
	vec2 p = clamp((uv * 0.5 + 0.5) * ${SIDE}.0 - 0.5, 0.0, ${SIDE - 1}.0), f = fract(p); ivec2 c = ivec2(p) + ivec2(int(side), i) * ${SIDE}, one = ivec2(lessThan(p, vec2(${SIDE - 1}.0)));
	vec4 d = vec4(texelFetch(gFar, c, 0).r, texelFetch(gFar, c + ivec2(one.x, 0), 0).r, texelFetch(gFar, c + ivec2(0, one.y), 0).r, texelFetch(gFar, c + one, 0).r);
	d = step(vec4(least), d);
	return mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y);
}
/** The light of lamp i at p, without what stands between: it ends softly at its reach and at the sides of its beam. to: the way to the lamp. */
vec3 gShine(int i, vec3 p, out vec3 to) {
	vec3 v = gAt[i].xyz - p; float r2 = dot(v, v), k = r2 / (gAt[i].w * gAt[i].w); to = v;
	if (k >= 1.0) return vec3(0.0);
	k = 1.0 - k * k; to = v * inversesqrt(r2);
	return gLight[i].rgb * (k * k / max(r2, 0.04) * smoothstep(gWay[i].w, gLight[i].w, -dot(to, gWay[i].xyz)));
}
`
/** Goes behind the live lights of three.js, for what moves. What the room throws back of these lamps is in the probes. */
export const glowLights = /* glsl */ `
for (int i = 0; i < ${GLOWS}; i++) {
	vec3 to, gives = gShine(i, vWorldAt, to); float most = max(gives.r, max(gives.g, gives.b));
	if (most < 0.0006) continue;
	vec3 there = (viewMatrix * vec4(to, 0.0)).xyz;
	if (dot(geometryNormal, there) <= 0.0) continue;
	directLight.color = gives * gFree(i, vWorldAt - gAt[i].xyz); directLight.direction = there; directLight.visible = true;
	if (directLight.color == vec3(0.0)) continue;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
`

export const SIDES: [THREE.Vector3, THREE.Vector3][] = (
  [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ] as const
).map(f => [new THREE.Vector3(...f), f[1] ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)])

export interface Glowing {
  /** Hands the lamps to the shaders. Before each picture. */
  frame(): void
  /** Draws up to n squares that are old. `show` puts up what this camera can see from its lamp, and gives back what takes it away again. Its far plane is where the light ends, all round. */
  draw(
    renderer: THREE.WebGLRenderer,
    n: number,
    show: (camera: THREE.PerspectiveCamera) => { what: THREE.Object3D; done(): void },
  ): void
  /** Something has moved in this box, or anywhere: every square that can have it in it is old. Says how many are old now. */
  renew(box?: Box): number
}
export function createGlows(list: readonly Glow[], shared: Shared): Glowing {
  if (list.length > GLOWS) throw new Error(`more than ${GLOWS} coloured lamps`)
  if (list.some(g => !g.baked)) throw new Error('a lamp without its light in the bake would leave the building dark')
  const sheet = new THREE.WebGLRenderTarget(SIDE * 6, SIDE * GLOWS, {
    type: THREE.HalfFloatType,
    format: THREE.RedFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  })
  const at = Array.from({ length: GLOWS }, () => new THREE.Vector4(0, -1e4, 0, 1)),
    light = at.map(() => new THREE.Vector4()),
    way = at.map(() => new THREE.Vector4(0, -1, 0, -2)),
    from = at.map((_, i) => list[i]?.position.clone() ?? new THREE.Vector3())
  shared.gAt = { value: at }
  shared.gLight = { value: light }
  shared.gWay = { value: way }
  shared.gFrom = { value: from }
  shared.gFar = { value: sheet.texture }
  const eye = new THREE.PerspectiveCamera(90, 1, NEAR, 60),
    look = new THREE.Vector3(),
    old: number[] = []
  const all: Part = [-1, -1, 1, 1],
    part: Part = [0, 0, 0, 0],
    sees = new THREE.Matrix4()
  /** Looks from lamp i to its side k. Beyond its reach a lamp gives no light, so nobody asks what stands there. */
  const turn = (i: number, k: number) => {
    const [f, up] = SIDES[k]!,
      p = from[i]!
    eye.position.copy(p)
    eye.up.copy(up)
    eye.lookAt(look.copy(p).add(f))
    eye.far = list[i]!.reach + SWING
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld(true)
  }
  const far = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { from: { value: new THREE.Vector3() } },
    vertexShader:
      'varying vec3 at;void main(){vec4 w=modelMatrix*vec4(position,1.);at=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform vec3 from;varying vec3 at;void main(){gl_FragColor=vec4(distance(at,from),0.,0.,1.);}',
  })
  const scene = new THREE.Scene(),
    clear = new THREE.Color(),
    none = new THREE.Color(1e4, 0, 0)
  scene.overrideMaterial = far
  scene.matrixWorldAutoUpdate = false
  const self: Glowing = {
    frame() {
      list.forEach((g, i) => {
        at[i]!.set(g.position.x, g.position.y, g.position.z, g.reach)
        const b = g.beam
        light[i]!.set(g.color.r * g.power, g.color.g * g.power, g.color.b * g.power, b ? Math.cos(b.inner) : -1)
        if (b) way[i]!.set(b.dir.x, b.dir.y, b.dir.z, Math.cos(b.outer))
        else way[i]!.w = -2
      })
    },
    renew(box) {
      list.forEach((g, i) => {
        if (box && distance(box, from[i]!) > g.reach + SWING) return
        for (let k = 0; k < 6; k++) {
          if (old.includes(i * 6 + k)) continue
          if (box) {
            turn(i, k)
            if (!covers(sees.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).elements, box, all, part))
              continue
          }
          old.push(i * 6 + k)
        }
      })
      return old.length
    },
    draw(renderer, n, show) {
      if (!old.length) return
      const into = renderer.getRenderTarget(),
        face = renderer.getActiveCubeFace(),
        level = renderer.getActiveMipmapLevel(),
        alpha = renderer.getClearAlpha(),
        auto = renderer.autoClear,
        tone = renderer.toneMapping,
        shadows = renderer.shadowMap.enabled
      renderer.getClearColor(clear)
      renderer.toneMapping = THREE.NoToneMapping
      renderer.autoClear = false
      while (n-- > 0 && old.length) {
        const job = old.shift()!,
          i = Math.floor(job / 6),
          k = job % 6
        turn(i, k)
        const s = show(eye)
        ;(far.uniforms.from!.value as THREE.Vector3).copy(from[i]!)
        sheet.viewport.set(k * SIDE, i * SIDE, SIDE, SIDE)
        sheet.scissor.copy(sheet.viewport)
        sheet.scissorTest = true
        renderer.setRenderTarget(sheet)
        renderer.setClearColor(none, 1)
        renderer.clear(true, true, false)
        const parent = s.what.parent
        scene.children = [s.what]
        renderer.render(scene, eye)
        scene.children = []
        s.what.parent = parent
        s.done()
      }
      renderer.setClearColor(clear, alpha)
      renderer.autoClear = auto
      renderer.toneMapping = tone
      renderer.shadowMap.enabled = shadows
      renderer.setRenderTarget(into, face, level)
    },
  }
  self.renew()
  self.frame()
  return self
}
