import { smooth } from '../ease.ts'

export const EYE = { near: 0.6, far: 4, low: 0.06 }

export const eyeFade = (d: number): number => EYE.low + (1 - EYE.low) * smooth((d - EYE.near) / (EYE.far - EYE.near))

export const EYEBALL = `
void eyeball(inout vec3 c, float ahead, vec3 way, inout float iris, inout float pupil, float eye, float close) {
  float inner = eye * smoothstep(0.895, 0.915, ahead), hole = eye * smoothstep(0.984, 0.990, ahead), turn = atan(way.y, way.x), fibre = lump(vec3(turn * 9.0, ahead * 30.0, 3.0)) * 0.6 + lump(vec3(turn * 23.0, ahead * 12.0, 7.0)) * 0.4;
  float line = 1.0 - smoothstep(0.0, 0.055, abs(lump(vBind * vec3(300.0, 700.0, 300.0) + 2.0 * lump(vBind * 500.0)) - 0.5)), out_ = 1.0 - smoothstep(0.70, 0.93, ahead);
  vec3 white = c * mix(vec3(0.56, 0.52, 0.43), vec3(0.42, 0.25, 0.19), out_) * (0.85 + 0.3 * lump(vBind * 900.0)); white = mix(white, vec3(0.17, 0.018, 0.014), line * (0.25 + 0.65 * out_));
  vec3 ring = mix(vec3(0.09, 0.115, 0.11), vec3(0.25, 0.28, 0.25), fibre) * mix(0.22, 1.0, smoothstep(0.905, 0.945, ahead)) * mix(1.0, 0.75, smoothstep(0.965, 0.985, ahead));
  vec3 seen = mix(mix(white, ring, inner), vec3(0.012, 0.014, 0.014), hole * 0.95); seen = mix(seen, vec3(0.30, 0.33, 0.31), 0.06 * inner);
  seen *= (1.0 - 0.8 * smoothstep(0.0, 0.36, way.y)) * mix(1.25, 0.55, out_); c = mix(c, seen, eye * max(close, 0.001)); iris = mix(iris, inner, close); pupil = mix(pupil, hole, close);
}`
