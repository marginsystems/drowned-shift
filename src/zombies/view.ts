// Draws every body with one call for each body and level of detail. The bones come from a texture that the CPU fills once
// a frame: two texels a bone, (turn) and (place, size), after them where the body was hit, in the bind pose, what each piece of its clothes
// looks like, and where the eyes look. A bone of size 0 pulls its flesh into the joint: that is how a
// head or a leg goes.
import * as THREE from 'three'
import { B, BONES, nlerp, type Rig, long } from './motion.ts'
import { PIECE, PIECES, worn } from './outfits.ts'
import { WOUNDS } from './tuning.ts'

export interface Shown {
  /** Which body, or -1 for an empty slot. */
  body: number
  wq: Float32Array; wp: Float32Array; pq: Float32Array; pp: Float32Array
  size: number; gone: Float32Array
  /** WOUNDS times a place on the body in the bind pose, and how wide it is. 0: none. */
  wounds: Float32Array
  /** 0 there .. 1 dissolved. */
  fade: number; seed: number; wet: number; moon: number
  /** Which of the outfits of its body. */
  outfit: number
  /** Where its eyes look, seen from the head: to its left and up, in radians. */
  gaze?: Float32Array
}
const WORN = BONES * 2 + WOUNDS, EYES = WORN + PIECES, WIDE = EYES + 1, SUNK = 0.07 // metres
const VERTEX = /* glsl */`
uniform highp sampler2D boneMap; attribute vec4 boneAt; attribute vec4 boneBy; attribute vec4 one; attribute vec4 piece; varying vec4 vOne; varying vec3 vBind; varying float vStump; varying vec3 vTone; varying vec3 vFace; varying vec4 vWorn; varying float vBare;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void pose(inout vec3 p, inout vec3 n) {
  vec3 sp = vec3(0.0), sn = vec3(0.0); vStump = 0.0; int row = int(one.x + 0.5);
  for (int i = 0; i < 4; i++) { float w = boneBy[i]; if (w <= 0.0) continue; int c = int(boneAt[i] + 0.5) * 2; vec4 q = texelFetch(boneMap, ivec2(c, row), 0), t = texelFetch(boneMap, ivec2(c + 1, row), 0); sp += w * (spin(q, p * t.w) + t.xyz); sn += w * spin(q, n); if (t.w < 0.01) vStump += w; }
  vWorn = texelFetch(boneMap, ivec2(${WORN} + int(piece.w + 0.5), row), 0); if (vWorn.a < 0.0) sp = texelFetch(boneMap, ivec2(1, row), 0).xyz; // a piece the sea has taken: all of it in one point, and nothing of a point is drawn
  p = sp; n = dot(sn, sn) > 1e-6 ? sn : vec3(0.0, 1.0, 0.0); // one without a length is not a number once it is normalized, and the wet floor spreads that
}`
// Under a hat or an apron no light was baked in. Where it is gone, light comes in again.
const BARE = /* glsl */`{ int row = int(one.x + 0.5); float mouth = texelFetch(boneMap, ivec2(${EYES}, row), 0).w; vBare = 0.0;
  if (texelFetch(boneMap, ivec2(${WORN + PIECE.head}, row), 0).a < 0.0) vBare = 0.75 * smoothstep(0.03, 0.06, position.y - mouth);
  if (texelFetch(boneMap, ivec2(${WORN + PIECE.loose}, row), 0).a < 0.0) vBare = max(vBare, 0.7 * smoothstep(0.03, 0.07, mouth - position.y)); }`
/** three's line that reads the occlusion. */
export const COVERED = 'texture2D( aoMap, vAoMapUv ).r'
const OPEN = THREE.ShaderChunk.aomap_fragment.replace(COVERED, `max( ${COVERED}, vBare )`)
const patchVertex = (s: string, lit: boolean) => s.replace('#include <common>', '#include <common>\n' + VERTEX)
  
  .replace('#include <beginnormal_vertex>', !lit ? '' : 'vec3 posed = position, posedN = normal; pose(posed, posedN);\nvec3 objectNormal = posedN;')
  .replace('#include <begin_vertex>', (lit ? '' : 'vec3 posed = position, posedN = vec3(0.0, 1.0, 0.0); pose(posed, posedN);\n') + 'vec3 transformed = posed; vOne = vec4(one.xyz, fract(one.w) / 0.99); vBind = position; float own = floor(one.w) / 255.0; vFace = ' + (lit ? 'normal' : 'vec3(0.0)') + '; vTone = mix(vec3(1.14, 1.04, 0.9), vec3(0.88, 1.03, 1.12), fract(own * 7.0)) * mix(0.82, 1.14, fract(own * 13.0)); if (piece.w < 0.5) { vTone *= vWorn.rgb; vWorn.a = 0.0; }\n' + BARE)
const NOISE = /* glsl */`
varying vec4 vOne; varying vec3 vBind; varying float vStump; varying vec3 vTone; varying vec3 vFace; varying vec4 vWorn; varying float vBare;
float grain(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grain(i), grain(i + vec3(1,0,0)), f.x), mix(grain(i + vec3(0,1,0)), grain(i + vec3(1,1,0)), f.x), f.y), mix(mix(grain(i + vec3(0,0,1)), grain(i + vec3(1,0,1)), f.x), mix(grain(i + vec3(0,1,1)), grain(i + vec3(1,1,1)), f.x), f.y), f.z); }`
// Holes with a wet rim, and what runs down from them. raw: how much of it is open flesh here.
const HURT = /* glsl */`
uniform highp sampler2D boneMap;
vec2 hurt() {
  float raw = smoothstep(0.02, 0.35, vStump), stain = smoothstep(0.0, 0.05, vStump); int row = int(vOne.x + 0.5);
  float rough = lump(vBind * 60.0) - 0.5, thin = lump(vec3(vBind.x * 55.0, vBind.y * 7.0, vBind.z * 55.0));
  for (int i = 0; i < ${WOUNDS}; i++) {
    vec4 w = texelFetch(boneMap, ivec2(${BONES * 2} + i, row), 0); if (w.w <= 0.0) continue; vec3 d = vBind - w.xyz; float l = length(d) + rough * w.w * 0.9;
    raw = max(raw, 1.0 - smoothstep(w.w * 0.55, w.w * 0.95, l)); stain = max(stain, 0.85 * (1.0 - smoothstep(w.w * 0.9, w.w * 2.6, l)));
    float side = length(d.xz), under = -d.y; stain = max(stain, step(0.0, under) * smoothstep(0.42, 0.6, thin) * (1.0 - smoothstep(w.w * 0.5, w.w * 1.5, side)) * (1.0 - smoothstep(0.1, 0.42, under)));
  }
  // What it brought with it: from the mouth down the front, wide below, and long dry.
  vec4 seen = texelFetch(boneMap, ivec2(${EYES}, row), 0); if (seen.z > 0.0 && vBind.z > 0.0) {
    float under = seen.w - vBind.y, wide = 0.035 + 0.17 * smoothstep(0.0, 0.42, under) + rough * 0.09;
    stain = max(stain, seen.z * smoothstep(-0.015, 0.03, under + rough * 0.03) * (1.0 - smoothstep(wide * 0.7, wide, abs(vBind.x))) * (1.0 - smoothstep(0.22, 0.62, under + (0.5 - thin) * 0.3)));
  }
  return vec2(raw, stain);
}`
// Light creeps round wet flesh, and a little round soaked cloth. Only the diffuse part: what shines keeps its edge.
const LAMBERT = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );'
const CREEP = THREE.ShaderChunk.lights_physical_pars_fragment.replace(LAMBERT, 'reflectedLight.directDiffuse += saturate((dot(geometryNormal, directLight.direction) + creep) / (1.0 + creep)) * directLight.color * BRDF_Lambert(material.diffuseColor);')
// Between corners whose normals are opposite, as on thin cloth, the normal runs through 0, and 0 normalized is not a number. The mirror of
// the wet floor spreads one such pixel over a whole patch. There it takes the direction to the eye.
export const PLAIN = 'normalize( vNormal )'
const SURE = THREE.ShaderChunk.normal_fragment_begin.replace(PLAIN, '( dot( vNormal, vNormal ) > 1e-8 ? normalize( vNormal ) : normalize( vViewPosition ) )')
/** From `far` on the eyes only glint; at `near` that much of the glint is left, and one sees the eye itself. In metres. */
export const EYE = { near: 0.6, far: 4, low: 0.06 }
export const eyeFade = (d: number) => { const t = Math.min(1, Math.max(0, (d - EYE.near) / (EYE.far - EYE.near))); return EYE.low + (1 - EYE.low) * t * t * (3 - 2 * t) }
const DISSOLVE = 'if (vOne.y > 0.0 && lump(vBind * 34.0) * 0.8 + lump(vBind * 9.0) * 0.2 < vOne.y * 1.05) discard;'

const MOUTH = B.jaw * 3 + 1
/** After so many pictures without a shadow there is no light that throws one. */
const LATEST = 30

export class View {
  group = new THREE.Group()
  private data: Float32Array; private map: THREE.DataTexture; private meshes: THREE.Mesh[][] = []; private inst: THREE.InstancedBufferAttribute[][] = []
  private join = new Uint8Array(BONES); private rows: number; private centre = new THREE.Vector3(); private lods: number
  readonly mats: THREE.MeshStandardMaterial[] = []
  /** For each mesh: in how many pictures it was, and whether it has thrown a shadow. */
  private drawn: Uint8Array; private shaded: Uint8Array
  constructor(private rig: Rig, bodies: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[][], slots: number) {
    this.rows = slots; this.lods = bodies[0]?.length ?? 1; this.data = new Float32Array(WIDE * 4 * (slots + 1)); this.drawn = new Uint8Array(bodies.length * this.lods); this.shaded = new Uint8Array(bodies.length * this.lods) // The last row stays empty: whoever is drawn with it is a point.
    this.map = new THREE.DataTexture(this.data, WIDE, slots + 1, THREE.RGBAFormat, THREE.FloatType); this.map.minFilter = this.map.magFilter = THREE.NearestFilter; this.map.needsUpdate = true
    const bones = { value: this.map }; this.group.name = 'drowned'
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), far = new THREE.MeshDistanceMaterial()
    for (const m of [depth, far]) { m.onBeforeCompile = s => { s.uniforms.boneMap = bones; s.vertexShader = patchVertex(s.vertexShader, false); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <clipping_planes_fragment>', DISSOLVE + '\n#include <clipping_planes_fragment>') }; m.customProgramCacheKey = () => 'drowned-shadow' }
    bodies.forEach((levels, b) => {
      this.meshes.push([]); this.inst.push([]); const mat = levels[0].material; this.mats.push(mat)
      mat.onBeforeCompile = s => {
        s.uniforms.boneMap = bones; s.vertexShader = patchVertex(s.vertexShader, true)
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nfloat creep = 0.15;\n' + NOISE + HURT).replace('#include <lights_physical_pars_fragment>', CREEP).replace('#include <normal_fragment_begin>', SURE).replace('#include <aomap_fragment>', OPEN).replace('#include <clipping_planes_fragment>', DISSOLVE + '\n#include <clipping_planes_fragment>')
          // Water runs down them: streaks that slide, darker cloth where it is soaked. The blue channel of the map marks the eyes.
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            #ifdef USE_ROUGHNESSMAP
              float eye = texelRoughness.b;
            #else
              float eye = 0.0;
            #endif
            float run = lump(vec3(vBind.x * 46.0, vBind.y * 5.0 + vOne.z * 0.55, vBind.z * 46.0)); float soak = vOne.w * smoothstep(0.42, 0.7, run);
            diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vWorn.rgb, clamp(vWorn.a, 0.0, 1.0));
            // Cloth drinks the water and goes dark, pale skin only shines.
            float pale = smoothstep(0.1, 0.34, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))); roughnessFactor = mix(max(roughnessFactor, mix(0.4, 0.5, pale)), 0.16, soak * mix(0.8, 0.6, pale)); diffuseColor.rgb *= vTone * (1.0 - (0.22 * vOne.w + 0.12 * soak) * (1.0 - 0.8 * pale)); creep = mix(0.18, 0.6, pale);
            // Under the cloud there is still an iris, and a pupil that has shrunk to a point: a circle where the ball of the eye faces forward.
            float iris = 0.0, pupil = 0.0;
            if (eye > 0.05) {
              // In the space of the bind pose. Without a length it is 0: no iris there, and no dot of a pupil.
              vec2 gaze = texelFetch(boneMap, ivec2(${EYES}, int(vOne.x + 0.5)), 0).xy; float ahead = dot(vFace, vec3(sin(gaze.x) * cos(gaze.y), sin(gaze.y), cos(gaze.x) * cos(gaze.y))) / max(length(vFace), 1e-4); iris = eye * smoothstep(0.80, 0.86, ahead); pupil = eye * smoothstep(0.965, 0.98, ahead);
              diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.34, 0.20, 0.15), vec3(0.62, 0.58, 0.50), smoothstep(0.35, 0.85, ahead)) * (0.75 + 0.5 * lump(vBind * 900.0)), eye);
              diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.16, 0.21, 0.21), iris * 0.75), vec3(0.01), pupil * 0.92);
            }
            vec2 open = hurt(); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.006, 0.005), open.y * 0.85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.008, 0.006) * (0.4 + lump(vBind * 90.0)), open.x); roughnessFactor = mix(roughnessFactor, 0.22, max(open.x, open.y * 0.7)); eye *= 1.0 - open.x;`)
          // Clouded eyes give light back towards where it came from.
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float glint = pow(max(dot(normalize(vViewPosition), normal), 0.0), 3.0); totalEmissiveRadiance += eye * glint * vec3(0.50, 0.60, 0.54) * (1.0 - smoothstep(2.0, 16.0, length(vViewPosition))) * mix((1.0 - 0.6 * iris) * (1.0 - pupil) * ${EYE.low.toFixed(2)}, 1.0, smoothstep(${EYE.near.toFixed(1)}, ${EYE.far.toFixed(1)}, length(vViewPosition)));
            // The storm lies on every wet edge: outside, where it is behind them, and a little in the hall, or one on the floor is lost in the dark.
            { float storm = vOne.y < 0.0 ? max(0.45, -vOne.y) : 0.45 * (1.0 - vOne.y); float edge = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0), over = 0.55 + 0.45 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); totalEmissiveRadiance += storm * mix(vec3(0.40, 0.44, 0.47), vec3(0.30, 0.47, 0.60), clamp(-vOne.y, 0.0, 1.0)) * (edge * edge * edge * edge * over * over * (0.10 + 0.55 * smoothstep(0.35, 0.75, run))); }`)
      }
      mat.customProgramCacheKey = () => 'drowned'
      levels.forEach((l, i) => {
        const g = new THREE.InstancedBufferGeometry(); g.index = l.geometry.index; const at = l.geometry.attributes
        g.setAttribute('position', at.position); g.setAttribute('normal', at.normal); g.setAttribute('uv', at.uv); g.setAttribute('boneAt', at.skinIndex); g.setAttribute('boneBy', at.skinWeight)
        g.setAttribute('piece', at._part ?? new THREE.BufferAttribute(new Uint8Array(at.position.count * 4), 4)) // bodies without clothes of their own: all of it skin
        const one = new THREE.InstancedBufferAttribute(new Float32Array(slots * 4), 4); one.setUsage(THREE.DynamicDrawUsage); g.setAttribute('one', one); g.instanceCount = 0
        const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = depth; m.customDistanceMaterial = far; m.name = `drowned-${b}-${i}`; m.visible = false
        const k = b * this.lods + i; m.onAfterRender = () => { if (this.drawn[k] < LATEST) this.drawn[k]++ }; m.onAfterShadow = () => { this.shaded[k] = 1 }
        this.group.add(m); this.meshes[b].push(m); this.inst[b].push(one)
      })
    })
    this.show()
  }
  /** Shaders, maps and meshes go to the graphics card when a thing is drawn for the first time, and that takes longer than a picture may.
   *  So all of them are in the first pictures, behind the loading screen, as a point, and the first of the drowned comes without a jolt. */
  warm() { this.drawn.fill(0); this.shaded.fill(0) }
  private show() {
    for (let b = 0; b < this.meshes.length; b++) for (let i = 0; i < this.meshes[b].length; i++) {
      const m = this.meshes[b][i], g = m.geometry as THREE.InstancedBufferGeometry, a = this.inst[b][i], k = b * this.lods + i
      if (!g.instanceCount && (!this.drawn[k] || (!this.shaded[k] && this.drawn[k] < LATEST))) { g.instanceCount = 1; const one = a.array as Float32Array; one[0] = this.rows; one[1] = one[2] = one[3] = 0 }
      const n = g.instanceCount; m.visible = n > 0; if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
    }
  }
  /** alpha: how far between the last two steps. near: distance in metres to which the best level is used. */
  frame(list: readonly Shown[], alpha: number, camera: THREE.Camera, near: number, now: number, gore = true) {
    const d = this.data, bodies = this.rig.bodies, par = this.rig.parent, join = this.join; for (const m of this.meshes) for (const l of m) (l.geometry as THREE.InstancedBufferGeometry).instanceCount = 0
    const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], fx = -e[8], fy = -e[9], fz = -e[10]; let used = 0
    for (let s = 0; s < list.length && s < this.rows; s++) {
      const z = list[s]; if (z.body < 0) continue
      const rest = bodies[z.body].rest, row = s * WIDE * 4, sz = z.size, wear = worn(z.body, z.outfit), build = wear.build; used = s + 1
      for (let b = 0; b < BONES; b++) {
        const o = row + b * 8, q = b * 4, v = b * 3; nlerp(z.pq, q, z.wq, q, alpha, d, o)
        const g = (gore ? sz * (1 - z.gone[b]) : sz) * build[b], qx = d[o], qy = d[o + 1], qz = d[o + 2], qw = d[o + 3], x = rest[v] * g, y = rest[v + 1] * g, w = rest[v + 2] * g, tx = 2 * (qy * w - qz * y), ty = 2 * (qz * x - qx * w), tz = 2 * (qx * y - qy * x)
        // All that is lost goes to one joint, the one where it came off, and a little into what is left, so that the edge turns in and no point stands out.
        const up = par[b], j = (join[b] = g === 0 && up >= 0 && z.gone[up] ? join[up] : b) * 3; let X = z.pp[j] + (z.wp[j] - z.pp[j]) * alpha, Y = z.pp[j + 1] + (z.wp[j + 1] - z.pp[j + 1]) * alpha, Z = z.pp[j + 2] + (z.wp[j + 2] - z.pp[j + 2]) * alpha
        if (g === 0 && par[j / 3] >= 0) { const k = par[j / 3] * 3, dx = z.pp[k] + (z.wp[k] - z.pp[k]) * alpha - X, dy = z.pp[k + 1] + (z.wp[k + 1] - z.pp[k + 1]) * alpha - Y, dz = z.pp[k + 2] + (z.wp[k + 2] - z.pp[k + 2]) * alpha - Z, f = Math.min(0.9, SUNK * sz / (long(dx, dy, dz) || 1)); X += dx * f; Y += dy * f; Z += dz * f }
        d[o + 4] = X - (x + qw * tx + qy * tz - qz * ty); d[o + 5] = Y - (y + qw * ty + qz * tx - qx * tz); d[o + 6] = Z - (w + qw * tz + qx * ty - qy * tx); d[o + 7] = g
      }
      const at = row + BONES * 8; if (gore) d.set(z.wounds, at); else d.fill(0, at, at + WOUNDS * 4)
      const eyes = row + EYES * 4; d.set(wear.texels, row + WORN * 4); d[eyes] = z.gaze ? z.gaze[0] : 0; d[eyes + 1] = z.gaze ? z.gaze[1] : 0; d[eyes + 2] = gore ? wear.stain : 0; d[eyes + 3] = rest[MOUTH]
      const px = z.wp[0] - cx, py = z.wp[1] - cy, pz = z.wp[2] - cz, dist = long(px, py, pz), front = px * fx + py * fy + pz * fz
      const level = Math.min(this.lods - 1, front < -1.2 ? 2 : dist < near ? 0 : dist < near * 2.4 ? 1 : 2), m = this.meshes[z.body][level], g = m.geometry as THREE.InstancedBufferGeometry, i = g.instanceCount++, one = this.inst[z.body][level].array as Float32Array
      one[i * 4] = s; one[i * 4 + 1] = z.fade > 0 ? z.fade : -z.moon; one[i * 4 + 2] = now + z.seed * 17; one[i * 4 + 3] = Math.floor(z.seed * 255) + Math.min(1, z.wet) * 0.99 // its own shade of colour, and how wet it is
    }
    if (used) this.map.needsUpdate = true
    this.show()
    void this.centre
  }
}
