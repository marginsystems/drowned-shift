import { FINE, LAYERS } from '../fine.ts'
import { hurtBy } from '../wounds.ts'
import { EYE, EYEBALL } from './eyes.ts'
import { CUT, EYES, HURT, WORN } from './layout.ts'
import { CREEP, OPEN, SURE, WAN, WIDER } from './light.ts'
import { WATER } from './water.ts'

const NOISE = `
varying vec4 vOne; varying vec3 vBind; varying float vStump; varying vec3 vTone; varying vec3 vFace; varying vec4 vWorn; varying float vBare; varying float vPiece;
float grain(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grain(i), grain(i + vec3(1,0,0)), f.x), mix(grain(i + vec3(0,1,0)), grain(i + vec3(1,1,0)), f.x), f.y), mix(mix(grain(i + vec3(0,0,1)), grain(i + vec3(1,0,1)), f.x), mix(grain(i + vec3(0,1,1)), grain(i + vec3(1,1,1)), f.x), f.y), f.z); }`

const DISSOLVE = 'if (vOne.y > 0.0 && lump(vBind * 34.0) * 0.8 + lump(vBind * 9.0) * 0.2 < vOne.y * 1.05) discard;'

const CLOSE = `
            close *= (1.0 - open.x) * (1.0 - torn.bare) * (1.0 - tooth); vec3 slope = vec3(0.0); vec4 film = vec4(0.0); float lean = 0.0;
            if (close > 0.0 && eye < 0.5) {
              vec3 w = vFace * vFace; w *= w; w /= max(w.x + w.y + w.z, 1e-6); float high, deep;
              if (vPiece < 0.5) { vec4 a = fine(0.0, 0.085, w, acrossX, acrossY), b = fine(0.0, 0.028, w, acrossX, acrossY); slope = a.xyz * 2.0 + b.xyz * 1.5; high = a.w * 0.6 + b.w * 0.4; deep = 0.8; }
              else if (vPiece > 4.5 && vPiece < 6.5) { vec4 a = fine(3.0, 0.07, w, acrossX, acrossY); slope = a.xyz * 3.5; high = a.w; deep = 1.3; }
              else if (abs(vPiece - stiff) < 0.5) { vec4 a = fine(0.0, 0.16, w, acrossX, acrossY); slope = a.xyz * 1.4; high = a.w; deep = 0.6; }
              else { vec4 a = fine(2.0, 0.42, w, acrossX, acrossY), b = fine(1.0, 0.075, w, acrossX, acrossY); slope = a.xyz * 9.0 + b.xyz * 1.3; high = a.w * 0.55 + b.w * 0.45; deep = 0.9; }
              slope *= close; diffuseColor.rgb *= 1.0 + close * deep * (high - 0.55); roughnessFactor = clamp(roughnessFactor + close * (0.5 - high) * 0.35, 0.12, 1.0);
              float wade = max(vOne.x - floor(vOne.x + 0.5), 0.0) * 2.5;
              if (wade > 0.0 && (vPiece < 4.5 || vPiece > 6.5)) { film = water(vBind, vOne.z, pixel) * (close * wade * min(1.0, 1.4 * vOne.w) * (1.0 - smoothstep(0.35, 0.75, abs(vFace.y) / max(length(vFace), 1e-4)))); slope = mix(slope, film.xyz * 1.1, film.w); roughnessFactor = mix(roughnessFactor, 0.07 + min(0.2, pixel * 40.0), film.w); diffuseColor.rgb *= 1.0 - 0.3 * film.w; }
            }
            if (close > 0.0) roughnessFactor = mix(roughnessFactor, 0.05, close * eye);
            #ifdef NEAR
            if (abs(vPiece - 6.0) < 0.5) roughnessFactor = max(roughnessFactor, 0.5);
            #endif`

const SURFACE = `#include <roughnessmap_fragment>
            float tooth = 0.0, hollow = 1.0;
            #if defined(NEAR) && defined(USE_ROUGHNESSMAP)
              float thread = max(fwidth(texelRoughness.r), 0.02), eye = smoothstep(0.78, 0.95, texelRoughness.b); tooth = smoothstep(0.5, 0.6, texelRoughness.b) * (1.0 - eye); thin = texelRoughness.b < 0.5 ? saturate(texelRoughness.b * 3.4 - 0.36) : 0.0;
              if (abs(vPiece - 5.5) < 1.0) { diffuseColor.a = clamp((texelRoughness.r - 0.42) / thread + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard; hollow = vPiece > 5.5 ? 0.06 : 0.35; } else hollow = max(smoothstep(0.04, 0.4, texelRoughness.r), min(vBare * 1.4, 1.0));
            #elif defined(USE_ROUGHNESSMAP)
              float eye = smoothstep(0.5, 0.9, texelRoughness.b);
            #else
              float eye = 0.0;
            #endif
            float run = lump(vec3(vBind.x * 46.0, vBind.y * 5.0 + vOne.z * 0.55, vBind.z * 46.0)), flesh = 1.0 - step(0.5, vPiece);
            diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vWorn.rgb, clamp(vWorn.a, 0.0, 1.0));
            roughnessFactor = max(roughnessFactor, mix(0.30, 0.40, flesh)); diffuseColor.rgb *= vTone * (1.0 - 0.25 * vOne.w * (1.0 - 0.8 * flesh)); creep = mix(0.12, 0.3, flesh);
            float iris = 0.0, pupil = 0.0, close = fineOn * (1.0 - smoothstep(${FINE.near.toFixed(1)}, ${FINE.far.toFixed(1)}, length(vViewPosition)));
            if (eye > 0.05) {
              vec2 gaze = texelFetch(boneMap, ivec2(${EYES}, int(vOne.x + 0.5)), 0).xy; float ahead = dot(vFace, vec3(sin(gaze.x) * cos(gaze.y), sin(gaze.y), cos(gaze.x) * cos(gaze.y))) / max(length(vFace), 1e-4); iris = eye * smoothstep(0.80, 0.86, ahead); pupil = eye * smoothstep(0.965, 0.98, ahead);
              if (close > 0.0) eyeball(diffuseColor.rgb, ahead, vFace / max(length(vFace), 1e-4), iris, pupil, eye, close); else {
              diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.34, 0.20, 0.15), vec3(0.62, 0.58, 0.50), smoothstep(0.35, 0.85, ahead)) * (0.75 + 0.5 * lump(vBind * 900.0)), eye);
              diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.16, 0.21, 0.21), iris * 0.75), vec3(0.01), pupil * 0.92); }
            }
            vec3 acrossX = dFdx(vBind), acrossY = dFdy(vBind), seenX = dFdx(-vViewPosition), seenY = dFdy(-vViewPosition);
            float pixel = max(length(acrossX), length(acrossY)); Torn torn = hurt(acrossX, acrossY, seenX, seenY, pixel, 1.0 - smoothstep(3.0, 5.0, length(vViewPosition)), run); vec2 open = vec2(torn.raw, torn.stain);
            bleed(diffuseColor.rgb, roughnessFactor, torn, pixel, run); eye *= 1.0 - open.x; hollow *= 1.0 - 0.95 * max(open.x, torn.bare); creep = mix(creep, 0.3, open.x);${CLOSE}`

const SLOPES =
  '#include <normal_fragment_maps>\n#ifdef NEAR\nif (abs(vPiece - 5.5) < 1.0) { vec3 to = normalize(vViewPosition); normal = normalize(normal + ((vPiece > 5.5 ? 0.9 : 0.2) + 2.0 * max(0.0, -dot(normal, to))) * to); }\n#endif\nif ((close > 0.0 || dot(torn.pit, torn.pit) > 1e-6) && eye < 0.5) { lean = normal.x; normal = tilt(normal, slope + torn.pit, acrossX, acrossY, seenX, seenY); lean = normal.x - lean; }'

const GLOW = `#include <emissivemap_fragment>
            float glint = pow(max(dot(normalize(vViewPosition), normal), 0.0), 3.0); totalEmissiveRadiance += eye * glint * vec3(0.50, 0.60, 0.54) * (1.0 - smoothstep(2.0, 16.0, length(vViewPosition))) * mix((1.0 - 0.6 * iris) * (1.0 - pupil) * ${EYE.low.toFixed(2)} * (1.0 - 0.85 * close), 1.0, smoothstep(${EYE.near.toFixed(1)}, ${EYE.far.toFixed(1)}, length(vViewPosition)));
            float storm = vOne.y < 0.0 ? max(0.45, -vOne.y) : 0.45 * (1.0 - vOne.y);
            { float edge = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0), over = 0.55 + 0.45 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); totalEmissiveRadiance += storm * (1.0 - tooth) * hollow * mix(vec3(0.40, 0.44, 0.47), vec3(0.30, 0.47, 0.60), clamp(-vOne.y, 0.0, 1.0)) * (edge * edge * edge * edge * over * over * (0.30 + 0.45 * film.w)); }`

export const patchShadow = (s: string): string =>
  s
    .replace('#include <common>', '#include <common>\n' + NOISE)
    .replace('#include <clipping_planes_fragment>', DISSOLVE + '\n#include <clipping_planes_fragment>')

export const patchFragment = (s: string, near: boolean): string =>
  s
    .replace(
      '#include <common>',
      `#include <common>\n${near ? '#define NEAR' : ''}\nfloat creep = 0.15, thin = 0.0;\n` +
        NOISE +
        LAYERS +
        WATER +
        hurtBy(HURT, EYES, WORN, CUT) +
        EYEBALL,
    )
    .replace('#include <lights_physical_pars_fragment>', CREEP)
    .replace('#include <normal_fragment_begin>', SURE)
    .replace('#include <aomap_fragment>', near ? WIDER : OPEN)
    .replace('#include <clipping_planes_fragment>', DISSOLVE + '\n#include <clipping_planes_fragment>')
    .replace('#include <roughnessmap_fragment>', SURFACE)
    .replace('#include <normal_fragment_maps>', SLOPES)
    .replace('#include <opaque_fragment>', WAN)
    .replace('#include <emissivemap_fragment>', GLOW)
