// Draws every body with one call for each body and level of detail. The bones come from a texture that the CPU fills once
// a frame: two texels a bone, (turn) and (place, size), after them where the body was hit, in the bind pose, what each piece of its clothes
// looks like, and where the eyes look. A bone of size 0 pulls its flesh into the joint: that is how a
// head or a leg goes.
import * as THREE from 'three'
import { SHAPES } from './face.ts'
import { FINE, LAYERS, plainSheet } from './fine.ts'
import { B, BONES, nlerp, type Rig, long, rotate } from './motion.ts'
import { SWINGS } from './swing.ts'
import { PIECE, PIECES, STIFF, worn } from './outfits.ts'
import { WOUNDS } from './tuning.ts'
import { Tears } from './tears.ts'
import { RIMS, RIM_WIDTH, Skin, met } from './skin.ts'
import { part, sweep } from './hits.ts'
import type { Drowned } from './sim.ts'
import type { ZombieHit } from '../contract.ts'
import { EACH, GRID, hurtBy, type Wounds } from './wounds.ts'

export interface Shown {
  /** Which body, or -1 for an empty slot. */
  body: number
  wq: Float32Array; wp: Float32Array; pq: Float32Array; pp: Float32Array
  size: number; gone: Float32Array
  /** A cross-section on each shortened limb, or two ends of a loose piece. */
  stump?: Float32Array; cutBone?: number; cutFrom?: number
  /** See wounds.ts. */
  wounds: Wounds
  /** 0 there .. 1 dissolved. */
  fade: number; seed: number; wet: number; moon: number
  /** Which of the outfits of its body. */
  outfit: number
  /** Where its eyes look, seen from the head: to its left and up, in radians. */
  gaze?: Float32Array
  /** How much of each shape its face has, a step ago and now. */
  face?: { was: Float32Array; now: Float32Array }
  /** How what hangs on it is turned. */
  swings?: { pq: Float32Array; wq: Float32Array }
}
const ROOT = new Float32Array(6)
/** All that a corner can hang on: the bones, and behind them what swings. */
const JOINTS = BONES + SWINGS
const HURT = JOINTS * 2, WORN = HURT + WOUNDS * EACH + GRID, EYES = WORN + PIECES, CUT = EYES + 1, FACE = CUT + WOUNDS * 2, RIM = FACE + SHAPES.length / 4, WIDE = RIM + RIMS * 2, SUNK = 0.07 // metres
// Signed plane in bind space plus the interpolated world centre. The two
// pieces use opposite signs so the same ring of the original sleeve meets.
function rim(d: Float32Array, at: number, z: Shown, alpha: number, rest: Float32Array, bone: number, mix: number, sign: number) {
  const b = bone * 3, scale = sign / (long(rest[b+3] - rest[b], rest[b+4] - rest[b+1], rest[b+5] - rest[b+2]) || 1)
  d[at + 3] = 0; d[at + 7] = bone
  for (let k = 0; k < 3; k++) {
    const j = b + k, step = rest[j+3] - rest[j]
    d[at+k] = step * scale; d[at+3] -= d[at+k] * (rest[j] + step * mix)
    const old = z.pp[j] + (z.pp[j+3] - z.pp[j]) * mix, now = z.wp[j] + (z.wp[j+3] - z.wp[j]) * mix
    d[at+4+k] = old + (now - old) * alpha
  }
}
const limbBones = [B.armL, B.foreL, B.armR, B.foreR, B.thighL, B.calfL, B.footL, B.thighR, B.calfR, B.footR]
const VERTEX = /* glsl */`
uniform highp sampler2D boneMap; attribute vec4 boneAt; attribute vec4 boneBy; attribute vec4 one; attribute vec4 piece; varying vec4 vOne; varying vec3 vBind; varying float vStump; varying vec3 vTone; varying vec3 vFace; varying vec4 vWorn; varying float vBare; varying float vPiece;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void pose(inout vec3 p, inout vec3 n) {
  vec3 sp = vec3(0.0), sn = vec3(0.0); vStump = 0.0; int row = int(one.x + 0.5);
  for (int i = 0; i < 4; i++) { float w = boneBy[i]; if (w <= 0.0) continue; int c = int(boneAt[i] + 0.5) * 2; vec4 q = texelFetch(boneMap, ivec2(c, row), 0), t = texelFetch(boneMap, ivec2(c + 1, row), 0); sp += w * (spin(q, p * t.w) + t.xyz); sn += w * spin(q, n); if (t.w < 0.01) vStump += w; }
  // Only shortened limbs carry the extra bit in the instance colour.
  // Close the skin at the rim instead of stretching it back to a joint.
  if (one.w >= 256.0) for (int i = 0; i < ${RIMS}; ++i) {
    int m = ${RIM} + i * 2;
    vec4 centre = texelFetch(boneMap, ivec2(m+1, row), 0);
    if (centre.w == 0.0) break;
    if (dot(vec4(equal(boneAt, vec4(centre.w))), boneBy) <= 0.0) continue;
    vec4 plane = texelFetch(boneMap, ivec2(m, row), 0);
    float over = dot(plane, vec4(p, 1.0));
    if (over < 0.0) continue;
    vec3 outwards = spin(texelFetch(boneMap, ivec2(2 * int(centre.w), row), 0), plane.xyz);
    float cap = smoothstep(0.0, ${RIM_WIDTH}, over);
    sp = mix(sp - outwards * dot(sp - centre.xyz, outwards), centre.xyz, cap);
    sn = mix(sn, outwards, cap); vStump = max(vStump, 0.36 + 0.64 * cap);
  }
  vWorn = texelFetch(boneMap, ivec2(${WORN} + int(piece.w + 0.5), row), 0); if (vWorn.a < 0.0) sp = texelFetch(boneMap, ivec2(1, row), 0).xyz; // a piece the sea has taken: all of it in one point, and nothing of a point is drawn
  p = sp; n = dot(sn, sn) > 1e-6 ? sn : vec3(0.0, 1.0, 0.0); // one without a length is not a number once it is normalized, and the wet floor spreads that
}`
/** How the shapes of the face lie in their texture: ACROSS corners in a row of blocks, each block as high as there are shapes, and in it for each shape a change of place and one of the normal. */
export const ACROSS = 512
const LID = 0.0004 // metres a lid that moves stays above the eye
const SHAPED = /* glsl */`
#ifdef NEAR
uniform highp sampler2D faceMap; uniform int faceCount; uniform vec4 faceEyes[2];
void shape(inout vec3 p, inout vec3 n) {
  if (gl_VertexID >= faceCount) return;
  int row = int(one.x + 0.5); ivec2 at = ivec2((gl_VertexID % ${ACROSS}) * 2, (gl_VertexID / ${ACROSS}) * ${SHAPES.length});
  for (int k = 0; k < ${SHAPES.length}; k++) { float w = texelFetch(boneMap, ivec2(${FACE} + k / 4, row), 0)[k % 4]; if (w < 0.002) continue; p += w * texelFetch(faceMap, at + ivec2(0, k), 0).xyz; n += w * texelFetch(faceMap, at + ivec2(1, k), 0).xyz; }
  n = dot(n, n) > 1e-6 ? normalize(n) : normal;
  vec4 ball = position.x > 0.0 ? faceEyes[0] : faceEyes[1]; vec3 off = p - ball.xyz; float r = length(off), rest = distance(position, ball.xyz); // a lid slides over the eye: not through it, and not off it
  p += off / max(r, 1e-4) * (max(ball.w + ${LID}, mix(rest, r, smoothstep(1.1, 1.4, rest / max(ball.w, 1e-4)))) - r) * smoothstep(0.0, 0.0015, distance(p, position));
}
#endif`
// Under a hat or an apron no light was baked in. Where it is gone, light comes in again.
const BARE = /* glsl */`{ int row = int(one.x + 0.5); float mouth = texelFetch(boneMap, ivec2(${EYES}, row), 0).w; vBare = 0.0;
  if (texelFetch(boneMap, ivec2(${WORN + PIECE.head}, row), 0).a < 0.0) vBare = 0.75 * smoothstep(0.03, 0.06, position.y - mouth);
  if (texelFetch(boneMap, ivec2(${WORN + PIECE.loose}, row), 0).a < 0.0) vBare = max(vBare, 0.7 * smoothstep(0.03, 0.07, mouth - position.y)); }`
/** three's line that reads the occlusion. */
export const COVERED = 'texture2D( aoMap, vAoMapUv ).r'
const OPEN = THREE.ShaderChunk.aomap_fragment.replace(COVERED, `max( ${COVERED}, vBare )`), WIDER = OPEN.replace('vBare )', 'max( vBare, 0.85 * eye ) )') // under a lid the eye is black in the map, and a lid that goes up shows it
const patchVertex = (s: string, lit: boolean, near = false) => s.replace('#include <common>', (near ? '#define NEAR\n' : '') + '#include <common>\n' + VERTEX + (near ? SHAPED : ''))
  .replace('#include <beginnormal_vertex>', !lit ? '' : 'vec3 posed = position, posedN = normal;' + (near ? ' shape(posed, posedN);' : '') + ' pose(posed, posedN);\nvec3 objectNormal = posedN;')
  .replace('#include <begin_vertex>', (lit ? '' : 'vec3 posed = position, posedN = vec3(0.0, 1.0, 0.0); pose(posed, posedN);\n') + 'vec3 transformed = posed; vOne = vec4(one.xyz, fract(one.w) / 0.99); vBind = position; vPiece = piece.w; float own = mod(floor(one.w), 256.0) / 255.0; vFace = ' + (lit ? 'normal' : 'vec3(0.0)') + '; vTone = mix(vec3(1.14, 1.04, 0.9), vec3(0.88, 1.03, 1.12), fract(own * 7.0)) * mix(0.82, 1.14, fract(own * 13.0)); if (piece.w < 0.5) { vTone *= vWorn.rgb; vWorn.a = -1.0; }\n' + BARE)
const NOISE = /* glsl */`
varying vec4 vOne; varying vec3 vBind; varying float vStump; varying vec3 vTone; varying vec3 vFace; varying vec4 vWorn; varying float vBare; varying float vPiece;
float grain(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grain(i), grain(i + vec3(1,0,0)), f.x), mix(grain(i + vec3(0,1,0)), grain(i + vec3(1,1,0)), f.x), f.y), mix(mix(grain(i + vec3(0,0,1)), grain(i + vec3(1,0,1)), f.x), mix(grain(i + vec3(0,1,1)), grain(i + vec3(1,1,1)), f.x), f.y), f.z); }`
/** How wide a runnel is (metres), and from which size of a pixel on it thin ones are too fine to be drawn. */
export const FILM = { thin: 0.0022, wide: 0.0055, near: 2.4, far: 3.4 }
/** How much of it one has at a distance, 0 .. 1. Only the few that have the close version get any, and it is gone before that is exchanged for the ordinary one, so nobody sees it end. */
export const filmAt = (d: number) => { const t = Math.min(1, Math.max(0, (FILM.far - d) / (FILM.far - FILM.near))); return t * t * (3 - 2 * t) }
// Water on them. Where a noise that is drawn out along the body crosses its middle is a line that wanders and never ends: a runnel. It has a round back, so lamp and storm stand
// in it as one narrow streak, and beads slide down it. xyz: how the surface leans there, w: how much water. The noise comes with its own slope, for the price of one.
export const WATER = /* glsl */`
vec4 rise(vec3 p) { vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  float a = grain(i), b = grain(i + vec3(1,0,0)), c = grain(i + vec3(0,1,0)), e = grain(i + vec3(1,1,0)), g = grain(i + vec3(0,0,1)), h = grain(i + vec3(1,0,1)), k = grain(i + vec3(0,1,1)), l = grain(i + vec3(1,1,1));
  float kx = b - a, ky = c - a, kz = g - a, xy = a - b - c + e, yz = a - c - g + k, zx = a - b - g + h, all_ = -a + b + c - e + g - h - k + l;
  return vec4(d * vec3(kx + xy * u.y + zx * u.z + all_ * u.y * u.z, ky + yz * u.z + xy * u.x + all_ * u.z * u.x, kz + zx * u.x + yz * u.y + all_ * u.x * u.y), a + kx * u.x + ky * u.y + kz * u.z + xy * u.x * u.y + yz * u.y * u.z + zx * u.z * u.x + all_ * u.x * u.y * u.z); }
vec4 runnel(vec3 p, vec3 by, float t, float wide) {
  vec4 n = rise(p * by + vec3(0.0, t, 0.0)); vec3 up = n.xyz * by; float steep = max(length(up), 1e-3), at = (n.w - 0.5) / steep / wide, d = abs(at); if (d >= 1.0) return vec4(0.0);
  float back = 1.0 - d * d; return vec4(-up / steep * at * 2.0 * back, back * back * smoothstep(0.0, 0.45, (up.x + 0.4 * up.z) / steep)); // at: how far from the middle of the line, -1 .. 1. Only the one side of each hill, or the lines would close to rings
}
vec4 water(vec3 p, float t, float pixel) {
  float there = smoothstep(0.40, 0.62, lump(p * vec3(8.0, 1.6, 8.0) + 4.0)), bead = smoothstep(0.35, 0.75, lump(vec3(p.x * 30.0, p.y * 16.0 + t * 2.6, p.z * 30.0)));
  vec4 a = runnel(p, vec3(38.0, 2.6, 38.0), t * 0.24, max(${FILM.wide}, pixel * 1.5) * (0.35 + 0.65 * bead)) * there, b = runnel(p + 3.7, vec3(90.0, 5.5, 90.0), t * 0.4, ${FILM.thin} * (0.5 + 0.8 * bead)) * (0.35 + 0.65 * there) * (1.0 - smoothstep(0.0012, 0.0030, pixel));
  return a.w > b.w ? a : b;
}`
// Light creeps round wet flesh, and a little round soaked cloth. Only the diffuse part: what shines keeps its edge.
const LAMBERT = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );'
const CREEP = THREE.ShaderChunk.lights_physical_pars_fragment.replace(LAMBERT, 'reflectedLight.directDiffuse += saturate((dot(geometryNormal, directLight.direction) + creep) / (1.0 + creep)) * directLight.color * BRDF_Lambert(material.diffuseColor); reflectedLight.directDiffuse += thin * pow(saturate(dot(-geometryNormal, directLight.direction)), 1.5) * directLight.color * vec3(0.05, 0.014, 0.010) * BRDF_Lambert(vec3(1.0));')
// Between corners whose normals are opposite, as on thin cloth, the normal runs through 0, and 0 normalized is not a number. The mirror of
// the wet floor spreads one such pixel over a whole patch. There it takes the direction to the eye.
export const PLAIN = 'normalize( vNormal )'
const SURE = THREE.ShaderChunk.normal_fragment_begin.replace(PLAIN, '( dot( vNormal, vNormal ) > 1e-8 ? normalize( vNormal ) : normalize( vViewPosition ) )')
/** From `far` on the eyes only glint; at `near` that much of the glint is left, and one sees the eye itself. In metres. */
export const EYE = { near: 0.6, far: 4, low: 0.06 }
export const eyeFade = (d: number) => { const t = Math.min(1, Math.max(0, (d - EYE.near) / (EYE.far - EYE.near))); return EYE.low + (1 - EYE.low) * t * t * (3 - 2 * t) }
const DISSOLVE = 'if (vOne.y > 0.0 && lump(vBind * 34.0) * 0.8 + lump(vBind * 9.0) * 0.2 < vOne.y * 1.05) discard;'

const MOUTH = B.jaw * 3 + 1
const M = new THREE.Matrix4(), FROM = new THREE.Vector3(), TO = new THREE.Vector3()
/** After so many pictures without a shadow there is no light that throws one. */
const LATEST = 30
/** An eye from close by: grey white with blood in it, an iris of fibres with a dark ring round it, milk over all of it, and the shadow of the lid. From afar it is the
 *  larger, plain one: that is what one sees glint. */
const EYEBALL = /* glsl */`
void eyeball(inout vec3 c, float ahead, vec3 way, inout float iris, inout float pupil, float eye, float close) {
  float inner = eye * smoothstep(0.895, 0.915, ahead), hole = eye * smoothstep(0.984, 0.990, ahead), turn = atan(way.y, way.x), fibre = lump(vec3(turn * 9.0, ahead * 30.0, 3.0)) * 0.6 + lump(vec3(turn * 23.0, ahead * 12.0, 7.0)) * 0.4;
  float line = 1.0 - smoothstep(0.0, 0.055, abs(lump(vBind * vec3(300.0, 700.0, 300.0) + 2.0 * lump(vBind * 500.0)) - 0.5)), out_ = 1.0 - smoothstep(0.70, 0.93, ahead);
  vec3 white = c * mix(vec3(0.56, 0.52, 0.43), vec3(0.42, 0.25, 0.19), out_) * (0.85 + 0.3 * lump(vBind * 900.0)); white = mix(white, vec3(0.17, 0.018, 0.014), line * (0.25 + 0.65 * out_));
  vec3 ring = mix(vec3(0.09, 0.115, 0.11), vec3(0.25, 0.28, 0.25), fibre) * mix(0.22, 1.0, smoothstep(0.905, 0.945, ahead)) * mix(1.0, 0.75, smoothstep(0.965, 0.985, ahead));
  vec3 seen = mix(mix(white, ring, inner), vec3(0.012, 0.014, 0.014), hole * 0.95); seen = mix(seen, vec3(0.30, 0.33, 0.31), 0.06 * inner);
  seen *= (1.0 - 0.8 * smoothstep(0.0, 0.36, way.y)) * mix(1.25, 0.55, out_); c = mix(c, seen, eye * max(close, 0.001)); iris = mix(iris, inner, close); pupil = mix(pupil, hole, close);
}`
/** What is only seen from close by. Skin: creases, and the same again smaller for the pores. Hair and weed: threads. Metal: pits. All else is cloth: small folds, and the weave in them. */
const CLOSE = /* glsl */`
            close *= (1.0 - open.x) * (1.0 - torn.bare) * (1.0 - tooth); vec3 slope = vec3(0.0); vec4 film = vec4(0.0); float lean = 0.0; // how far the surface leans to the side, as one sees it
            if (close > 0.0 && eye < 0.5) {
              vec3 w = vFace * vFace; w *= w; w /= max(w.x + w.y + w.z, 1e-6); float high, deep;
              if (vPiece < 0.5) { vec4 a = fine(0.0, 0.085, w, acrossX, acrossY), b = fine(0.0, 0.028, w, acrossX, acrossY); slope = a.xyz * 2.0 + b.xyz * 1.5; high = a.w * 0.6 + b.w * 0.4; deep = 0.8; }
              else if (vPiece > 4.5 && vPiece < 6.5) { vec4 a = fine(3.0, 0.07, w, acrossX, acrossY); slope = a.xyz * 3.5; high = a.w; deep = 1.3; }
              else if (abs(vPiece - stiff) < 0.5) { vec4 a = fine(0.0, 0.16, w, acrossX, acrossY); slope = a.xyz * 1.4; high = a.w; deep = 0.6; }
              else { vec4 a = fine(2.0, 0.42, w, acrossX, acrossY), b = fine(1.0, 0.075, w, acrossX, acrossY); slope = a.xyz * 9.0 + b.xyz * 1.3; high = a.w * 0.55 + b.w * 0.45; deep = 0.9; }
              slope *= close; diffuseColor.rgb *= 1.0 + close * deep * (high - 0.55); roughnessFactor = clamp(roughnessFactor + close * (0.5 - high) * 0.35, 0.12, 1.0); // dirt in the depths, water on what stands out
              float wade = max(vOne.x - floor(vOne.x + 0.5), 0.0) * 2.5; // see put()
              if (wade > 0.0 && (vPiece < 4.5 || vPiece > 6.5)) { film = water(vBind, vOne.z, pixel) * (close * wade * min(1.0, 1.4 * vOne.w) * (1.0 - smoothstep(0.35, 0.75, abs(vFace.y) / max(length(vFace), 1e-4)))); /* it runs down what stands, and lies flat on the rest */ slope = mix(slope, film.xyz * 1.1, film.w); roughnessFactor = mix(roughnessFactor, 0.07 + min(0.2, pixel * 40.0), film.w); diffuseColor.rgb *= 1.0 - 0.3 * film.w; } // hair and weed have water of their own
            }
            if (close > 0.0) roughnessFactor = mix(roughnessFactor, 0.05, close * eye);
            #ifdef NEAR
            if (abs(vPiece - 6.0) < 0.5) roughnessFactor = max(roughnessFactor, 0.5); // blades as thin as these would glitter under a lamp
            #endif`
/** much, tint: how much of the colour of a warm lamp their skin does not take, and what a white light looks like on it instead: a little brighter, a little green.
 *  tame: how much a bright light of any colour is held back on skin. At 0.15 one of strength 1 loses 13 %, a dim one next to nothing. window: see below. */
export const PALE = { much: 0.6, tint: [1.04, 1.07, 0.88], tame: 0.15, window: 0.6 }
// The dead stay pale. Living skin turns brown under a warm lamp, theirs keeps the brightness and only a part of the colour. All light is added up by then, the baked
// lamps too, so it is read back from there. Clothes, blood, eyes and what shines keep their colour, and so does all in cold light. But skin right under a lamp, a cold
// one as well, is held back a little: the faces in the cold store were white.
export const WAN = `{ // Before a window it is the outline that one sees first, and the face when it is through: the light of the room is less there. What comes out of a barrel still lights them as it lights all.
  float before = clamp(-vOne.y, 0.0, 1.0); vec3 found = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(material.diffuseColor, vec3(1e-3)), lamp = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * (1.0 - ${PALE.window} * before * (1.0 - eye))) / max(material.diffuseColor, vec3(1e-3));
  float warm = smoothstep(0.0, 0.5, (lamp.r - lamp.b) / max(lamp.r, 1e-4));
  // One factor after the other on the light there is, never one part of it taken off after another: so it cannot fall below nothing.
  float much = dot(lamp, vec3(0.3, 0.6, 0.1)), skin = max(-vWorn.a, 0.0), wan = ${PALE.much.toFixed(2)} * warm * skin * smoothstep(0.04, 0.12, dot(material.diffuseColor, vec3(0.3, 0.6, 0.1))) * (1.0 - open.x) * (1.0 - eye);
  float calm = mix(1.0, 1.0 / (1.0 + ${PALE.tame} * much), skin); // right under a lamp, warm or cold, it stays skin and does not go white
  outgoingLight += material.diffuseColor * (mix(lamp, much * vec3(${PALE.tint.join(', ')}), wan) * calm - found);
  // The nearest lamp or window in a wet eye: a small sharp light, as bright as the light is where they stand.
  if (close * eye > 0.0) { vec3 back = reflect(-normalize(vViewPosition), normal); outgoingLight += close * eye * dot(lamp, vec3(0.3, 0.6, 0.1)) * (2.4 * smoothstep(0.988, 0.9985, dot(back, vec3(-0.41, 0.50, 0.763))) + 0.22 * pow(max(dot(back, vec3(0.42, 0.34, 0.841)), 0.0), 14.0)); }
  // They are wet through, and the lamps hang above them: what light there is lies on every ridge that turns up, and breaks on the fine surface.
  else if (close > 0.0) { vec3 half_ = normalize(normalize(vViewPosition) + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * 1.3 + vec3(-0.25, 0.0, 0.35)); float on = max(dot(normal, half_), 0.0), sheen = 1.0 - smoothstep(0.2, 0.75, roughnessFactor); outgoingLight += close * sheen * mix(lamp, vec3(dot(lamp, vec3(0.3, 0.6, 0.1))), 0.5) * (0.03 * pow(on, 12.0) + 0.34 * pow(on, 80.0)) * ambientOcclusion;
    // A runnel is a lens that stands upright: whatever is bright in the room, high or low, is one narrow line on its back, on the side where that is.
    // The one of the storm is as strong as the storm is on them, like the wet edge, and in a place without any light there is none.
    if (film.w > 0.0) { vec2 line = (vec2(lean) - vec2(-0.26, 0.32)) / vec2(0.15, 0.10); line = exp(-line * line); outgoingLight += film.w * ambientOcclusion * (line.x * 0.55 * mix(lamp, vec3(dot(lamp, vec3(0.3, 0.6, 0.1))), 0.4) + line.y * storm * min(1.0, 8.0 * dot(found, vec3(0.3, 0.6, 0.1))) * vec3(0.11, 0.165, 0.21)); } } }
#include <opaque_fragment>`
/** Who is drawn, and how fine. flesh: how far it reaches past its joints. wide: the field of view (degrees) for which the distances are meant. keep: how much
 *  further than its distance a version stays, so that nobody flickers between two. turn: what the eye may turn, as a sine, until a shadow map is drawn
 *  again. deep: how far below the feet of one its shadow may land. */
export const SEEN = { flesh: 0.35, wide: 78, second: 2.4, keep: 0.05, turn: 0.35, deep: 3 }
/** The close version: for how many at most, up to which distance in metres (at the field of view SEEN.wide: what counts is how large it is in the picture, so a narrower view has them from further off), and how much longer one keeps it that has it. Head and hands are a mesh of their own with
 *  a map of their own, the rest is another with the map of the body. */
export const CLOSEST = { most: 3, within: 3.6, keep: 0.1 }
/** faces: what each shape of the face does to the first `count` corners of near. */
export interface Close { near: THREE.BufferGeometry; far: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; faces?: { map: THREE.DataTexture; count: number; /** middle and radius of the left and the right eye */ eyes: THREE.Vector4[] } | undefined }
/** Behind a wall: how many rays a picture may ask, how far eye and body may move until it is asked again, how far to the side of the eye it looks from
 *  as well, and nearer than what nobody is hidden. */
export const WALL = { rays: 6, moved: 0.5, eye: 0.55, near: 2.5 }
/** From the eye to the body, each beside the straight line: share of WALL.eye, share of how wide it is and may move, head or hips. All of them must end in a wall. */
const LOOKS: [number, number, 0 | 1][] = [[0, 0, 0], [0, 0, 1], [1, 1, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0], [0, 0.5, 0], [0, -0.5, 0], [0, 0.5, 1], [0, -0.5, 1], [1, 1, 1], [-1, -1, 1]]

/** For how many of them a picture looks where new wounds meet the skin. After a blast the others wait for the next pictures. */
const SEARCH = 2

export class View {
  group = new THREE.Group()
  /** What a ray meets first in the building. Without it nobody is hidden. */
  ray: ((from: THREE.Vector3, dir: THREE.Vector3, max: number) => { surface: string } | null) | null = null
  private data: Float32Array; private map: THREE.DataTexture; private join = new Uint8Array(BONES); private rows: number; private lods: number; private rough: number
  /** First the versions of every body for the picture, then those for shadows and mirror: a coarser one does there, and other ones are in them. Each has its own list. */
  private meshes: THREE.Mesh[] = []; private inst: Float32Array[] = []; private fine: number
  readonly mats: THREE.MeshStandardMaterial[] = []; private faces: THREE.DataTexture[] = []
  /** What fine.ts reads, and 1 where it is used. */
  readonly sheet: { value: THREE.DataArrayTexture } = { value: plainSheet() }; readonly fineOn = { value: 0 }
  /** Whether the nearest get their close version, if it is here. Where its meshes begin, and who has it in this picture. */
  closeOn = false; private closest: number; private picked: Uint8Array; private bones: { value: THREE.DataTexture }; private depth: THREE.MeshDepthMaterial; private far: THREE.MeshDistanceMaterial
  /** For each mesh: in how many pictures it was, whether it has thrown a shadow, how many are in its list, and how many of these the mirror shows. */
  private drawn: Uint8Array; private shaded: Uint8Array; private count: Uint8Array; private below: Uint8Array
  /** For each slot: middle and radius, which version it was, whether the picture and the mirror show it. */
  private ball: Float32Array; private last: Uint8Array; private inView: Uint8Array; private inMirror: Uint8Array
  /** For each slot: who was asked about (its seed), whether a wall hides it, how many rays have met a wall, and where eye and body were then. */
  private who: Float64Array; private behind: Uint8Array; private asked: Uint8Array; private was: Float32Array; private next = 0
  /** To find where a shot meets each body. Made here and not at the first hit, as it takes longer than a picture may. */
  readonly tears: Tears
  private closeSkins: Skin[] = []
  private nearSkins: Skin[] = []
  private closeBodies = new Set<Shown>()
  private showCuts = true
  private skins: Skin[]
  private eye: THREE.Camera | null = null; private sees = new THREE.Frustum(); private lit = new THREE.Frustum(); private light: THREE.Camera | null = null; private at = new THREE.Vector3()
  private rig: Rig; private bodies: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[][]; private slots: number
  constructor(rig: Rig, bodies: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[][], slots: number) { this.rig = rig; this.bodies = bodies; this.slots = slots
    this.rows = slots; this.lods = bodies[0]?.length ?? 1; this.rough = Math.max(1, this.lods - 1); this.fine = bodies.length * this.lods; this.data = new Float32Array(WIDE * 4 * (slots + 1)) // The last row stays empty: whoever is drawn with it is a point.
    this.closest = this.fine + bodies.length * this.rough; this.picked = new Uint8Array(slots)
    const all = this.closest + bodies.length * 2; this.drawn = new Uint8Array(all); this.shaded = new Uint8Array(all); this.count = new Uint8Array(all); this.below = new Uint8Array(all)
    this.ball = new Float32Array(slots * 4); this.last = new Uint8Array(slots); this.inView = new Uint8Array(slots); this.inMirror = new Uint8Array(slots); this.who = new Float64Array(slots).fill(-1); this.behind = new Uint8Array(slots); this.asked = new Uint8Array(slots); this.was = new Float32Array(slots * 6)
    this.map = new THREE.DataTexture(this.data, WIDE, slots + 1, THREE.RGBAFormat, THREE.FloatType); this.map.minFilter = this.map.magFilter = THREE.NearestFilter; this.map.needsUpdate = true
    const bones = this.bones = { value: this.map }; this.group.name = 'drowned'
    const depth = this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), far = this.far = new THREE.MeshDistanceMaterial()
    for (const m of [depth, far]) { m.onBeforeCompile = s => { s.uniforms.boneMap = bones; s.vertexShader = patchVertex(s.vertexShader, false); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <clipping_planes_fragment>', DISSOLVE + '\n#include <clipping_planes_fragment>') }; m.customProgramCacheKey = () => 'drowned-shadow' }
    bodies.forEach((levels, b) => this.skin(levels[0].material, b, false))
    for (const own of [true, false]) bodies.forEach((levels, b) => levels.forEach((l, i) => { if (own || i >= this.lods - this.rough) this.add(l.geometry, levels[0].material, own, `drowned-${b}-${i}${own ? '' : '-rough'}`) }))
    this.tears = new Tears(slots)
    this.skins = bodies.map(levels => new Skin(levels[0].geometry, JOINTS)); this.show()
  }
  /** Takes the close versions in, one for each body. They come after all others, and nobody waits for them. The group is what still needs the light of the world. */
  refine(list: Close[]): THREE.Group {
    if (list.length !== this.bodies.length) throw new Error(`${list.length} close versions for ${this.bodies.length} bodies`)
    const all = new THREE.Group(); all.name = 'drowned-close'; for (const c of list) if (c.faces) this.faces.push(c.faces.map)
    this.closeSkins = list.map(c => new Skin(c.far, JOINTS))
    this.nearSkins = list.map(c => new Skin(c.near, JOINTS))
    list.forEach((c, b) => { this.skin(c.material, b, true, c.faces); this.add(c.near, c.material, true, `drowned-${b}-near`, all); this.add(c.far, this.bodies[b][0].material, true, `drowned-${b}-far`, all) }); this.group.add(all); this.show(); return all
  }
  private skin(mat: THREE.MeshStandardMaterial, b: number, near: boolean, faces?: Close['faces']) {
      this.mats.push(mat); if (near) mat.alphaToCoverage = true // so that hair has soft edges: how much of it is in a point goes into the samples of the picture
      mat.onBeforeCompile = s => {
        s.uniforms.boneMap = this.bones; s.uniforms.fineMap = this.sheet; s.uniforms.fineOn = this.fineOn; s.uniforms.stiff = { value: STIFF[b] ?? -1 }; s.vertexShader = patchVertex(s.vertexShader, true, near)
        if (near) { s.uniforms.faceMap = { value: faces?.map ?? this.map }; s.uniforms.faceCount = { value: faces?.count ?? 0 }; s.uniforms.faceEyes = { value: faces?.eyes ?? [new THREE.Vector4(), new THREE.Vector4()] } }
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${near ? '#define NEAR' : ''}\nfloat creep = 0.15, thin = 0.0;\n` + NOISE + LAYERS + WATER + hurtBy(HURT, EYES, WORN, CUT) + EYEBALL).replace('#include <lights_physical_pars_fragment>', CREEP).replace('#include <normal_fragment_begin>', SURE).replace('#include <aomap_fragment>', near ? WIDER : OPEN).replace('#include <clipping_planes_fragment>', DISSOLVE + '\n#include <clipping_planes_fragment>')
          // Water runs down them: streaks that slide, darker cloth where it is soaked. The blue channel of the map marks the eyes.
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            float tooth = 0.0, hollow = 1.0; // hollow: 0 in the mouth and behind the eyes, where no light from outside gets to, and little of it stays in thin hair
            #if defined(NEAR) && defined(USE_ROUGHNESSMAP)
              // Its blue says more: 1 an eye, 0.7 teeth and tongue, and up to 0.4 how thin the flesh is. In the red of a ribbon of hair or weed is where there is something of it.
              float thread = max(fwidth(texelRoughness.r), 0.02), eye = smoothstep(0.78, 0.95, texelRoughness.b); tooth = smoothstep(0.5, 0.6, texelRoughness.b) * (1.0 - eye); thin = texelRoughness.b < 0.5 ? saturate(texelRoughness.b * 3.4 - 0.36) : 0.0; // the file's own noise is up to 0.1
              if (abs(vPiece - 5.5) < 1.0) { diffuseColor.a = clamp((texelRoughness.r - 0.42) / thread + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard; hollow = vPiece > 5.5 ? 0.06 : 0.35; } else hollow = max(smoothstep(0.04, 0.4, texelRoughness.r), min(vBare * 1.4, 1.0));
            #elif defined(USE_ROUGHNESSMAP)
              float eye = smoothstep(0.5, 0.9, texelRoughness.b); // the file's own noise is up to 0.1, and an eye glows: without this all of them did, in patches
            #else
              float eye = 0.0;
            #endif
            float run = lump(vec3(vBind.x * 46.0, vBind.y * 5.0 + vOne.z * 0.55, vBind.z * 46.0)), flesh = 1.0 - step(0.5, vPiece);
            diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vWorn.rgb, clamp(vWorn.a, 0.0, 1.0));
            // Cloth drinks the water and goes dark, pale skin only shines.
            roughnessFactor = max(roughnessFactor, mix(0.30, 0.40, flesh)); diffuseColor.rgb *= vTone * (1.0 - 0.25 * vOne.w * (1.0 - 0.8 * flesh)); creep = mix(0.12, 0.3, flesh);
            // Under the cloud there is still an iris, and a pupil that has shrunk to a point: a circle where the ball of the eye faces forward.
            float iris = 0.0, pupil = 0.0, close = fineOn * (1.0 - smoothstep(${FINE.near.toFixed(1)}, ${FINE.far.toFixed(1)}, length(vViewPosition)));
            if (eye > 0.05) {
              // In the space of the bind pose. Without a length it is 0: no iris there, and no dot of a pupil.
              vec2 gaze = texelFetch(boneMap, ivec2(${EYES}, int(vOne.x + 0.5)), 0).xy; float ahead = dot(vFace, vec3(sin(gaze.x) * cos(gaze.y), sin(gaze.y), cos(gaze.x) * cos(gaze.y))) / max(length(vFace), 1e-4); iris = eye * smoothstep(0.80, 0.86, ahead); pupil = eye * smoothstep(0.965, 0.98, ahead);
              if (close > 0.0) eyeball(diffuseColor.rgb, ahead, vFace / max(length(vFace), 1e-4), iris, pupil, eye, close); else {
              diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.34, 0.20, 0.15), vec3(0.62, 0.58, 0.50), smoothstep(0.35, 0.85, ahead)) * (0.75 + 0.5 * lump(vBind * 900.0)), eye);
              diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.16, 0.21, 0.21), iris * 0.75), vec3(0.01), pupil * 0.92); }
            }
            vec3 acrossX = dFdx(vBind), acrossY = dFdy(vBind), seenX = dFdx(-vViewPosition), seenY = dFdy(-vViewPosition); // no branch may ask for these
            float pixel = max(length(acrossX), length(acrossY)); Torn torn = hurt(acrossX, acrossY, seenX, seenY, pixel, 1.0 - smoothstep(3.0, 5.0, length(vViewPosition)), run); vec2 open = vec2(torn.raw, torn.stain);
            bleed(diffuseColor.rgb, roughnessFactor, torn, pixel, run); eye *= 1.0 - open.x; hollow *= 1.0 - 0.95 * max(open.x, torn.bare); creep = mix(creep, 0.3, open.x);${CLOSE}`)
          // Ribbons have the normals of what they hang on, so that they are lit like that. From behind those point away, and weed that is seen along the body has them square to the eye: all of it would shine like tin.
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef NEAR\nif (abs(vPiece - 5.5) < 1.0) { vec3 to = normalize(vViewPosition); normal = normalize(normal + ((vPiece > 5.5 ? 0.9 : 0.2) + 2.0 * max(0.0, -dot(normal, to))) * to); }\n#endif\nif ((close > 0.0 || dot(torn.pit, torn.pit) > 1e-6) && eye < 0.5) { lean = normal.x; normal = tilt(normal, slope + torn.pit, acrossX, acrossY, seenX, seenY); lean = normal.x - lean; }')
          .replace('#include <opaque_fragment>', WAN)
          // Clouded eyes give light back towards where it came from.
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float glint = pow(max(dot(normalize(vViewPosition), normal), 0.0), 3.0); totalEmissiveRadiance += eye * glint * vec3(0.50, 0.60, 0.54) * (1.0 - smoothstep(2.0, 16.0, length(vViewPosition))) * mix((1.0 - 0.6 * iris) * (1.0 - pupil) * ${EYE.low.toFixed(2)} * (1.0 - 0.85 * close), 1.0, smoothstep(${EYE.near.toFixed(1)}, ${EYE.far.toFixed(1)}, length(vViewPosition)));
            // The storm lies on every wet edge: outside, where it is behind them, and a little in the hall, or one on the floor is lost in the dark.
            float storm = vOne.y < 0.0 ? max(0.45, -vOne.y) : 0.45 * (1.0 - vOne.y); // WAN reads it as well
            { float edge = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0), over = 0.55 + 0.45 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); totalEmissiveRadiance += storm * (1.0 - tooth) * hollow * mix(vec3(0.40, 0.44, 0.47), vec3(0.30, 0.47, 0.60), clamp(-vOne.y, 0.0, 1.0)) * (edge * edge * edge * edge * over * over * (0.30 + 0.45 * film.w)); }`)
      }
      mat.customProgramCacheKey = () => near ? 'drowned-near' : 'drowned'
  }
  /** own: for the picture itself. The others are for shadows and the mirror. */
  private add(from: THREE.BufferGeometry, material: THREE.Material, own: boolean, name: string, to = this.group) {
      const g = new THREE.InstancedBufferGeometry(); g.index = from.index; const at = from.attributes
      g.setAttribute('position', at.position); g.setAttribute('normal', at.normal); g.setAttribute('uv', at.uv); g.setAttribute('boneAt', at.skinIndex); g.setAttribute('boneBy', at.skinWeight)
      g.setAttribute('piece', at._part ?? new THREE.BufferAttribute(new Uint8Array(at.position.count * 4), 4)) // bodies without clothes of their own: all of it skin
      const list = new Float32Array(this.slots * 4), one = new THREE.InstancedBufferAttribute(list, 4); one.setUsage(THREE.DynamicDrawUsage); g.setAttribute('one', one); g.instanceCount = 0
      const m = new THREE.Mesh(g, material), k = this.meshes.length; m.frustumCulled = false; m.castShadow = !own; m.receiveShadow = true; m.customDepthMaterial = this.depth; m.customDistanceMaterial = this.far; m.name = name; m.visible = false
      // One list for all passes of a picture, and each pass draws as much of its beginning as it needs. None at all is no call.
      m.onBeforeRender = (_r, _s, camera) => { g.instanceCount = !this.count[k] ? 1 : own === (camera === this.eye) ? (own ? this.count[k] : this.below[k]) : 0 }
      m.onBeforeShadow = (_r, _o, _c, light) => { g.instanceCount = !this.count[k] ? 1 : this.throwing(k, light) }
      m.onAfterRender = () => { if (this.drawn[k] < LATEST) this.drawn[k]++ }; m.onAfterShadow = () => { this.shaded[k] = 1 }
      to.add(m); this.meshes.push(m); this.inst.push(list)
  }
  /** Shaders, maps and meshes go to the graphics card when a thing is drawn for the first time, and that takes longer than a picture may.
   *  So all of them are in the first pictures, behind the loading screen, as a point, and the first of the drowned comes without a jolt. */
  warm() { this.tears.warm(); this.drawn.fill(0); this.shaded.fill(0) }
  /** On low quality the maps of the close versions leave the graphics card. Should they be needed again, they go there again. */
  free() { for (const m of this.mats.slice(this.bodies.length)) for (const t of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) t?.dispose(); for (const f of this.faces) f.dispose() }
  private show() {
    for (let k = 0; k < this.meshes.length; k++) {
      const m = this.meshes[k], g = m.geometry as THREE.InstancedBufferGeometry, a = g.getAttribute('one') as THREE.InstancedBufferAttribute; let n = this.count[k]
      if (!n && (k < this.closest || this.closeOn) && (!this.drawn[k] || (m.castShadow && !this.shaded[k] && this.drawn[k] < LATEST))) { n = 1; const one = this.inst[k]; one[0] = this.rows; one[1] = one[2] = one[3] = 0 }
      g.instanceCount = n; m.visible = n > 0; if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
    }
  }
  /** film: how much of the water that runs one sees on this one, 0 .. 1. It goes along with the row, which is rounded where it is read. */
  private put(k: number, s: number, z: Shown, now: number, film = 0) {
    const i = this.count[k]++ * 4, one = this.inst[k]
    one[i] = s + film * 0.4; one[i + 1] = z.fade > 0 ? z.fade : -z.moon; one[i + 2] = now + z.seed * 17; one[i + 3] = Math.floor(z.seed * 255) + Math.min(1, z.wet) * 0.99 // its own shade of colour, and how wet it is
    if (this.data[(s * WIDE + RIM) * 4 + 7]) one[i+3] += 256
  }
  /** How much of a list this light needs: up to the last one that it shines on and whose shadow may fall into the picture. */
  private throwing(k: number, light: THREE.Camera) {
    if (this.light !== light) { this.light = light; this.lit.setFromProjectionMatrix(M.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse)) }
    const e = light.matrixWorld.elements, one = this.inst[k], flat = (light as THREE.OrthographicCamera).isOrthographicCamera
    for (let i = this.count[k] - 1; i >= 0; i--) {
      const o = one[i * 4] * 4, b = this.ball, x = b[o], y = b[o + 1], z = b[o + 2], r = b[o + 3]; let beyond = false
      for (const p of this.lit.planes) if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) { beyond = true; break }
      if (beyond) continue
      let dx = -e[8], dy = -e[9], dz = -e[10], off = 1; if (!flat) { dx = x - e[12]; dy = y - e[13]; dz = z - e[14]; off = Math.max(0.1, long(dx, dy, dz)); dx /= off; dy /= off; dz /= off }
      const l = dy < -0.05 ? Math.min(60, (r + SEEN.deep) / -dy) : 60, wide = flat ? r : r * (1 + l / off), X = x + dx * l, Y = y + dy * l, Z = z + dz * l, a = this.at, near = SEEN.turn * long(x - a.x, y - a.y, z - a.z), end = SEEN.turn * long(X - a.x, Y - a.y, Z - a.z)
      for (const p of this.sees.planes) { const n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -r - near && n.x * X + n.y * Y + n.z * Z + p.constant < -wide - end) { beyond = true; break } }
      if (!beyond) return i + 1
    }
    return 0
  }
  /** Asks a few rays a picture who is behind a wall. A verdict holds for as long as neither the eye nor the body has moved out of the place it was made for:
   *  so nobody comes round a corner before he is drawn. Water, glass, gratings and the net gate hide nobody. */
  private look(list: readonly Shown[], used: number) {
    const a = this.at, w = this.was; let rays = this.ray ? WALL.rays : 0
    for (let s = 0; s < used; s++) {
      const z = list[s], i = s * 6, b = s * 4
      if (z.body < 0 || this.who[s] !== z.seed || Math.abs(w[i] - a.x) + Math.abs(w[i + 1] - a.y) + Math.abs(w[i + 2] - a.z) > WALL.moved || Math.abs(w[i + 3] - this.ball[b]) + Math.abs(w[i + 4] - this.ball[b + 1]) + Math.abs(w[i + 5] - this.ball[b + 2]) > WALL.moved) { this.who[s] = -1; this.behind[s] = this.asked[s] = 0 }
    }
    for (let n = 0; n < used && rays > 0; n++) {
      const s = this.next = (this.next + 1) % used, z = list[s], i = s * 6, b = s * 4; if (z.body < 0 || !this.inView[s] || this.behind[s] || (this.who[s] === z.seed && !this.asked[s])) continue
      const x = this.ball[b] - a.x, d = this.ball[b + 2] - a.z, far = Math.hypot(x, d); if (far < WALL.near) continue
      if (this.who[s] !== z.seed) { this.who[s] = z.seed; w[i] = a.x; w[i + 1] = a.y; w[i + 2] = a.z; w[i + 3] = this.ball[b]; w[i + 4] = this.ball[b + 1]; w[i + 5] = this.ball[b + 2]; this.asked[s] = 0 }
      while (rays > 0) {
        const [e, side, low] = LOOKS[this.asked[s]], sx = -d / far, sz = x / far, j = low ? 0 : B.head * 3, r = this.ball[b + 3] + WALL.moved; rays--
        const at = z.gone[B.pelvis] ? 0 : j // A loose arm is nowhere near the head it left behind.
        FROM.set(a.x + sx * e * WALL.eye, a.y, a.z + sz * e * WALL.eye); TO.set(z.wp[at] + sx * side * r, z.wp[at + 1], z.wp[at + 2] + sz * side * r).sub(FROM); const l = TO.length(), hit = this.ray!(FROM, TO.multiplyScalar(1 / l), l)
        if (!hit || (hit.surface !== 'brick' && hit.surface !== 'concrete')) { this.asked[s] = 0; break } // seen, until one of the two has moved
        if (++this.asked[s] === LOOKS.length) { this.behind[s] = 1; break }
      }
      if (rays <= 0) this.next = (s + used - 1) % used // it goes on here
    }
  }
  /** The nearest that one sees get the close version, once it has been to the graphics card. */
  private pick(list: readonly Shown[], used: number, zoom: number) {
    const p = this.picked, ready = this.closeOn && this.meshes.length > this.closest, e = this.at
    for (let s = 0; s < this.slots; s++) p[s] = p[s] && s < used && list[s].body >= 0 ? 2 : 0 // 2: had it
    if (ready) for (let n = 0; n < CLOSEST.most; n++) {
      let best = -1, least = CLOSEST.within
      for (let s = 0; s < used; s++) {
        // Keep close detail on a detached head. A loose arm shares the normal lit and shadow batches.
        const z = list[s], k = this.closest + z.body * 2; if (z.body < 0 || (z.gone[B.pelvis] && z.gone[B.head]) || (p[s] & 1) || !this.inView[s] || this.behind[s] || !this.drawn[k] || !this.drawn[k + 1]) continue
        const d = long(this.ball[s * 4] - e.x, this.ball[s * 4 + 1] - e.y, this.ball[s * 4 + 2] - e.z) * zoom * (p[s] ? 1 - CLOSEST.keep : 1); if (d < least) { least = d; best = s }
      }
      if (best < 0) break
      p[best] = 1
    }
    this.closeBodies.clear()
    for (let s = 0; s < this.slots; s++) {
      p[s] &= 1
      if (p[s]) this.closeBodies.add(list[s])
    }
  }
  /** Shared by the GPU pose and exact contacts. The latter run before
   * the next simulation step, so sample the current pose at alpha = 1. */
  private palette(z: Shown, alpha: number, gore: boolean, d: Float32Array, row: number) {
    const bodies = this.rig.bodies, par = this.rig.parent, join = this.join
    const rest = bodies[z.body].rest, sz = z.size, build = worn(z.body, z.outfit).build
    let end = row + RIM * 4
    for (let i = 0; i < RIMS; i++) d[end + 8 * i + 7] = 0
    if (gore && z.stump) {
      if (z.cutFrom && z.cutBone) { rim(d, end, z, alpha, rest, z.cutBone, z.cutFrom, -1); end += 8 }
      for (const b of limbBones) if (z.stump[b]) { rim(d, end, z, alpha, rest, b, z.stump[b], 1); end += 8 }
    }
    const x0 = z.wp[0], y0 = z.wp[1], z0 = z.wp[2]
    let reach = 0
    for (let b = 0; b < BONES; b++) {
      const o = row + b * 8, q = b * 4, v = b * 3; nlerp(z.pq, q, z.wq, q, alpha, d, o)
      const g = (gore ? sz * (1 - z.gone[b]) : sz) * build[b], qx = d[o], qy = d[o + 1], qz = d[o + 2], qw = d[o + 3], x = rest[v] * g, y = rest[v + 1] * g, w = rest[v + 2] * g, tx = 2 * (qy * w - qz * y), ty = 2 * (qz * x - qx * w), tz = 2 * (qx * y - qy * x)
      // All that is lost goes to one joint, the one where it came off, and a little into what is left, so that the edge turns in and no point stands out.
      const up = par[b], j = (join[b] = g === 0 && up >= 0 && z.gone[up] ? join[up] : b) * 3; let X = z.pp[j] + (z.wp[j] - z.pp[j]) * alpha, Y = z.pp[j + 1] + (z.wp[j + 1] - z.pp[j + 1]) * alpha, Z = z.pp[j + 2] + (z.wp[j + 2] - z.pp[j + 2]) * alpha
      if (g === 0 && par[j / 3] >= 0) {
        const parent = par[j / 3], k = parent * 3, dx = z.pp[k] + (z.wp[k] - z.pp[k]) * alpha - X, dy = z.pp[k + 1] + (z.wp[k + 1] - z.pp[k + 1]) * alpha - Y, dz = z.pp[k + 2] + (z.wp[k + 2] - z.pp[k + 2]) * alpha - Z
        const f = z.stump?.[parent] ? 1 - z.stump[parent] : Math.min(0.9, SUNK * sz / (long(dx, dy, dz) || 1))
        X += dx * f; Y += dy * f; Z += dz * f
      }
      d[o + 4] = X - (x + qw * tx + qy * tz - qz * ty); d[o + 5] = Y - (y + qw * ty + qz * tx - qx * tz); d[o + 6] = Z - (w + qw * tz + qx * ty - qy * tx); d[o + 7] = g; reach = Math.max(reach, (X - x0) * (X - x0) + (Y - y0) * (Y - y0) + (Z - z0) * (Z - z0))
    }
    const hung = bodies[z.body].swings; if (z.swings) for (let k = 0; k < hung.length; k++) { // It begins where its bone holds it, as thick as that is and as far out.
      const h = hung[k], a = row + h.on * 8, o = row + (BONES + k) * 8, g = d[a + 7]; d[o + 7] = g; if (g === 0) { d[o + 3] = 1; d[o] = d[o + 1] = d[o + 2] = 0; for (let i = 4; i < 7; i++) d[o + i] = d[a + i]; continue }
      nlerp(z.swings.pq, k * 4, z.swings.wq, k * 4, alpha, d, o); const x = h.at[0] * g, y = h.at[1] * g, w = h.at[2] * g; rotate(d, a, x, y, w, ROOT, 0); rotate(d, o, x, y, w, ROOT, 3); for (let i = 0; i < 3; i++) d[o + 4 + i] = d[a + 4 + i] + ROOT[i] - ROOT[3 + i]
    }
    // Detached arms carry no hanging clothes. Fold the rope, hair and apron with their hidden parent.
    else if (z.gone[B.pelvis]) for (let k = 0; k < hung.length; k++) d.copyWithin(row + (BONES + k) * 8, row, row + 8)
    return reach
  }

  private contactPose = new Float32Array(WIDE * 4)
  private contactAt = -1
  private contactBody: Shown | undefined
  /** The capsule only selects candidates. A ray through air, hair or
   * discarded clothing must fail even when it crosses the head capsule. */
  private contact(z: Shown, tick: number, point: THREE.Vector3, dir: THREE.Vector3, limit: number) {
    const detail = this.closeBodies.has(z) ? this.nearSkins[z.body] : null
    const skin = detail ? this.closeSkins[z.body] : this.skins[z.body]
    const d = this.contactPose
    if (this.contactAt !== tick || this.contactBody !== z) {
      this.contactAt = tick; this.contactBody = z
      this.palette(z, 1, this.showCuts, d, 0)
      const rims = d[RIM * 4 + 7] ? RIM * 4 : -1
      skin.moved(rims); detail?.moved(rims)
    }
    // The close head and hands replace those triangles in the base body.
    // meet writes met only on success. Keep the nearer of the two meshes.
    const wear = worn(z.body, z.outfit).texels
    const found = skin.meet(d, 0, point.x, point.y, point.z, dir.x, dir.y, dir.z, wear, 0, limit)
    return detail?.meet(d, 0, point.x, point.y, point.z, dir.x, dir.y, dir.z, wear, 0, found ? met.away : limit) || found
  }
  forgetContact() { this.contactBody = undefined }

  private probe = { bone: 0, distance: 0 }
  private point = new THREE.Vector3()
  private surface: ZombieHit & { bone: number; intact: boolean } = { intact: false, id: 0, part: 'torso', bone: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0 }
  surfaceRay(list: readonly Drowned[], tick: number, o: THREE.Vector3, dir: THREE.Vector3, max: number) {
    const h = this.surface, p = this.point
    h.distance = Infinity
    for (const z of list) {
      if (!z.alive) continue
      const body = this.rig.bodies[z.body]
      // With Blood off visible limbs can block a ray even past the end
      // of their shortened simulation capsules.
      const intact = !this.showCuts && (z.gone[B.handL] || z.gone[B.handR] || z.gone[B.ballL] || z.gone[B.ballR])
      if (!intact && !sweep(z, body, o, dir, max + 0.06, this.probe, p, 0.03)) continue
      if (!this.contact(z, tick, o, dir, Math.min(max + 1e-7, h.distance))) continue
      const distance = met.away
      if (distance <= 0 || distance > max || distance >= h.distance) continue
      // A coat moves with the joint it hangs from. Fingers belong to the
      // wrist rather than the leg that precedes them in the bone table.
      let b = met.bone >= BONES ? body.swings[met.bone - BONES].on : met.bone
      if (b >= B.indexL) b = b < B.indexR ? B.handL : B.handR
      if (this.showCuts && z.gone[b]) continue
      h.distance = distance; h.id = z.id; h.bone = b; h.part = part(b); h.intact = !this.showCuts
      h.point.copy(o).addScaledVector(dir, distance)
      h.normal.fromArray(met.face).normalize()
    }
    return h.distance === Infinity ? null : h
  }

  /** alpha: how far between the last two steps. near: distance in metres to which the best level is used. */
  frame(list: readonly Shown[], alpha: number, camera: THREE.Camera, near: number, now: number, gore = true) {
    this.forgetContact(); this.showCuts = gore
    const d = this.data, bodies = this.rig.bodies, ball = this.ball; this.count.fill(0); this.below.fill(0); this.light = null; this.eye = camera
    camera.updateWorldMatrix(true, false); this.at.setFromMatrixPosition(camera.matrixWorld); this.sees.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const e = this.at, zoom = 1 / (Math.tan(SEEN.wide * Math.PI / 360) * camera.projectionMatrix.elements[5]); let used = 0, search = SEARCH
    for (let s = 0; s < list.length && s < this.rows; s++) {
      const z = list[s]; if (z.body < 0) continue
      const rest = bodies[z.body].rest, row = s * WIDE * 4, sz = z.size, wear = worn(z.body, z.outfit), x0 = z.wp[0], y0 = z.wp[1], z0 = z.wp[2]; used = s + 1
      const reach = this.palette(z, alpha, gore, d, row)
      const at = row + HURT * 4; if (gore) { if (z.wounds.fresh && search-- > 0) z.wounds.settle(this.skins[z.body], d, row, rest, sz, wear.texels); z.wounds.put(d, at, alpha) } else d.fill(0, at, at + (WOUNDS * EACH + GRID) * 4)
      const eyes = row + EYES * 4; d.set(wear.texels, row + WORN * 4); d[eyes] = z.gaze ? z.gaze[0] : 0; d[eyes + 1] = z.gaze ? z.gaze[1] : 0; d[eyes + 2] = gore ? wear.spill : 0; d[eyes + 3] = rest[MOUTH]
      const f = z.face; for (let k = 0; k < SHAPES.length; k++) d[row + FACE * 4 + k] = f ? f.was[k] + (f.now[k] - f.was[k]) * alpha : 0
      const r = ball[s * 4 + 3] = Math.sqrt(reach) + SEEN.flesh; ball[s * 4] = x0; ball[s * 4 + 1] = y0; ball[s * 4 + 2] = z0; let seen = true, shown = y0 + r > 0
      for (const p of this.sees.planes) { const n = p.normal, flat = n.x * x0 + n.z * z0 + p.constant + r; if (flat + n.y * y0 < 0) seen = false; if (flat - n.y * y0 < 0) shown = false } // the mirror is the floor, at height 0
      this.inView[s] = seen ? 1 : 0; this.inMirror[s] = shown ? 1 : 0
    }
    this.look(list, used); this.pick(list, used, zoom); this.tears.begin()
    // The mirror draws the beginning of the same lists that the shadows go through, so those that it shows come first.
    for (let turn = 0; turn < 2; turn++) for (let s = 0; s < used; s++) {
      const z = list[s], hidden = this.behind[s] === 1; if (z.body < 0 || (this.inMirror[s] === 1 && !hidden) !== (turn === 0)) continue
      const dist = long(ball[s * 4] - e.x, ball[s * 4 + 1] - e.y, ball[s * 4 + 2] - e.z) * zoom, was = this.last[s], level = this.last[s] = Math.min(this.lods - 1, dist < near * (was < 1 ? 1 + SEEN.keep : 1 - SEEN.keep) ? 0 : dist < near * SEEN.second * (was < 2 ? 1 + SEEN.keep : 1 - SEEN.keep) ? 1 : 2)
      if (gore && z.wounds.count && !z.gone[B.pelvis] && !z.fade && !hidden && (this.inView[s] || this.inMirror[s]) && (!level || this.picked[s])) {
        const row = s * WIDE * 4, skin = this.picked[s] ? this.closeSkins[z.body] : this.skins[z.body]
        this.tears.apply(s, skin, d, row, row + HURT * 4, row + CUT * 4, z.wounds, worn(z.body, z.outfit).texels, STIFF[z.body])
      }
      if (this.picked[s]) { const film = filmAt(dist); this.put(this.closest + z.body * 2, s, z, now, film); this.put(this.closest + z.body * 2 + 1, s, z, now, film) } else if (this.inView[s] && !hidden) this.put(z.body * this.lods + level, s, z, now)
      const k = this.fine + z.body * this.rough + Math.max(0, level - (this.lods - this.rough)); this.put(k, s, z, now); if (turn === 0) this.below[k]++
    }
    this.tears.finish()
    if (used) this.map.needsUpdate = true
    this.show()
  }
}
