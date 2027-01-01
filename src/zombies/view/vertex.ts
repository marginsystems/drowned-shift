import { SHAPES } from '../face.ts'
import { PIECE } from '../outfits.ts'
import { RIMS, RIM_WIDTH } from '../skin.ts'
import { ACROSS, EYES, FACE, RIM, WORN } from './layout.ts'

const VERTEX = `
uniform highp sampler2D boneMap; attribute vec4 boneAt; attribute vec4 boneBy; attribute vec4 one; attribute vec4 piece; varying vec4 vOne; varying vec3 vBind; varying float vStump; varying vec3 vTone; varying vec3 vFace; varying vec4 vWorn; varying float vBare; varying float vPiece;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void pose(inout vec3 p, inout vec3 n) {
  vec3 sp = vec3(0.0), sn = vec3(0.0); vStump = 0.0; int row = int(one.x + 0.5);
  for (int i = 0; i < 4; i++) { float w = boneBy[i]; if (w <= 0.0) continue; int c = int(boneAt[i] + 0.5) * 2; vec4 q = texelFetch(boneMap, ivec2(c, row), 0), t = texelFetch(boneMap, ivec2(c + 1, row), 0); sp += w * (spin(q, p * t.w) + t.xyz); sn += w * spin(q, n); if (t.w < 0.01) vStump += w; }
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
  vWorn = texelFetch(boneMap, ivec2(${WORN} + int(piece.w + 0.5), row), 0); if (vWorn.a < 0.0) sp = texelFetch(boneMap, ivec2(1, row), 0).xyz;
  p = sp; n = dot(sn, sn) > 1e-6 ? sn : vec3(0.0, 1.0, 0.0);
}`

const LID = 0.0004

const SHAPED = `
#ifdef NEAR
uniform highp sampler2D faceMap; uniform int faceCount; uniform vec4 faceEyes[2];
void shape(inout vec3 p, inout vec3 n) {
  if (gl_VertexID >= faceCount) return;
  int row = int(one.x + 0.5); ivec2 at = ivec2((gl_VertexID % ${ACROSS}) * 2, (gl_VertexID / ${ACROSS}) * ${SHAPES.length});
  for (int k = 0; k < ${SHAPES.length}; k++) { float w = texelFetch(boneMap, ivec2(${FACE} + k / 4, row), 0)[k % 4]; if (w < 0.002) continue; p += w * texelFetch(faceMap, at + ivec2(0, k), 0).xyz; n += w * texelFetch(faceMap, at + ivec2(1, k), 0).xyz; }
  n = dot(n, n) > 1e-6 ? normalize(n) : normal;
  vec4 ball = position.x > 0.0 ? faceEyes[0] : faceEyes[1]; vec3 off = p - ball.xyz; float r = length(off), rest = distance(position, ball.xyz);
  p += off / max(r, 1e-4) * (max(ball.w + ${LID}, mix(rest, r, smoothstep(1.1, 1.4, rest / max(ball.w, 1e-4)))) - r) * smoothstep(0.0, 0.0015, distance(p, position));
}
#endif`

const BARE = `{ int row = int(one.x + 0.5); float mouth = texelFetch(boneMap, ivec2(${EYES}, row), 0).w; vBare = 0.0;
  if (texelFetch(boneMap, ivec2(${WORN + PIECE.head}, row), 0).a < 0.0) vBare = 0.75 * smoothstep(0.03, 0.06, position.y - mouth);
  if (texelFetch(boneMap, ivec2(${WORN + PIECE.loose}, row), 0).a < 0.0) vBare = max(vBare, 0.7 * smoothstep(0.03, 0.07, mouth - position.y)); }`

export function patchVertex(s: string, lit: boolean, near = false): string {
  return s
    .replace(
      '#include <common>',
      (near ? '#define NEAR\n' : '') + '#include <common>\n' + VERTEX + (near ? SHAPED : ''),
    )
    .replace(
      '#include <beginnormal_vertex>',
      !lit
        ? ''
        : 'vec3 posed = position, posedN = normal;' +
            (near ? ' shape(posed, posedN);' : '') +
            ' pose(posed, posedN);\nvec3 objectNormal = posedN;',
    )
    .replace(
      '#include <begin_vertex>',
      (lit ? '' : 'vec3 posed = position, posedN = vec3(0.0, 1.0, 0.0); pose(posed, posedN);\n') +
        'vec3 transformed = posed; vOne = vec4(one.xyz, fract(one.w) / 0.99); vBind = position; vPiece = piece.w; float own = mod(floor(one.w), 256.0) / 255.0; vFace = ' +
        (lit ? 'normal' : 'vec3(0.0)') +
        '; vTone = mix(vec3(1.14, 1.04, 0.9), vec3(0.88, 1.03, 1.12), fract(own * 7.0)) * mix(0.82, 1.14, fract(own * 13.0)); if (piece.w < 0.5) { vTone *= vWorn.rgb; vWorn.a = -1.0; }\n' +
        BARE,
    )
}
