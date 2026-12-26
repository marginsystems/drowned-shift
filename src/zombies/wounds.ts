// Where the shots went in, and what it looks like there. What is kept is a line in the bind pose: the place on the capsule that was hit, and the way of the shot.
// The capsule is not the skin, so the view moves the line to where it meets the mesh, see skin.ts. All of it is only seen: nothing in the simulation asks for it.
import { conj, rotate } from './motion.ts'
import { met, type Skin } from './skin.ts'
import { WOUND, WOUNDS } from './tuning.ts'

/** A shot that went in, one that came out, a blade, and what a blast tore off. */
export const enum Kind { In, Out, Cut, Torn }
/** Texels for each: (place, radius), (way into the body, kind and how near the bone is), (what is down there, how far it has run and soaked). */
export const EACH = 3
/** After them a grid over the bind pose, seen from the front: for each cell which of them can be seen there, one bit for each. A row of 16 cells is a texel. So a pixel asks only for those near it, and most ask for none. */
export const GRID = 16
/** Metres of the body in one pixel from which on a wound is drawn simply: 1440 x 900 at 2.8 m. */
const AFAR = 0.005
/** In how many pictures the place on the skin is looked for. */
const TRIES = 6
const WIDTH = 0.085, HEIGHT = 0.13, cells = new Uint8Array(GRID * 16)
/** What a wound reaches, in metres: round it, with what has soaked in, and in front of the skin and behind it. */
const REACH = { round: 0.03, soak: 0.07, front: 0.2, back: 0.14, run: 0.47, beside: 0.05, off: 0.224 }
const column = (x: number) => Math.max(0, Math.min(15, Math.floor(x / WIDTH + 8))), line = (y: number) => Math.max(0, Math.min(GRID - 1, Math.floor(y / HEIGHT)))
const Q = new Float32Array(4), V = new Float32Array(3)

export class Wounds {
  /** The line of each shot, as the simulation keeps it. Nothing that is drawn changes it. */
  data = new Float32Array(WOUNDS * EACH * 4); private next = 0; private on = new Uint8Array(WOUNDS); private run = new Float32Array(WOUNDS); private was = new Float32Array(WOUNDS); private soak = new Float32Array(WOUNDS)
  /** The same as the view has it, with the place on the skin. Only the view reads and changes these. fresh: one bit for each that is not on the skin yet, tries: how often it was looked for. */
  seen = new Float32Array(WOUNDS * EACH * 4); fresh = 0; private tries = new Uint8Array(WOUNDS)
  /** How many there are. The oldest makes room for a new one. */
  get count() { return Math.min(this.next, WOUNDS) }
  clear() { this.data.fill(0); this.seen.fill(0); this.next = this.fresh = 0; this.run.fill(0); this.was.fill(0); this.soak.fill(0) }
  /** b: the bone it is on. (x, y, z): the place on the capsule. (dx, dy, dz): the way in, of length 1. Both in the world. wq, wp: how the bones are now. bone: 0 only flesh .. 1 bone close under the skin. */
  add(b: number, rest: Float32Array, wq: Float32Array, wp: Float32Array, body: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, radius: number, kind: Kind, bone: number) {
    const k = this.next % WOUNDS, d = this.data, o = k * EACH * 4, v = b * 3; this.next++; if (this.next >= WOUNDS * 1000) this.next -= WOUNDS * 900
    conj(wq, b * 4, Q, 0); rotate(Q, 0, x - wp[v], y - wp[v + 1], z - wp[v + 2], V, 0); for (let i = 0; i < 3; i++) d[o + i] = rest[v + i] + V[i] / body; d[o + 3] = radius
    rotate(Q, 0, dx, dy, dz, d, o + 4); d[o + 7] = kind + Math.min(0.99, bone); rotate(Q, 0, 0, -1, 0, d, o + 8); d[o + 11] = 0; this.on[k] = b; this.run[k] = this.was[k] = this.soak[k] = this.tries[k] = 0; this.fresh |= 1 << k; for (let i = o; i < o + EACH * 4; i++) this.seen[i] = d[i]
  }
  /** The view does this: the line goes to where it meets the skin. bones, row: as they are drawn, size: how large the capsules are. If it goes past, as a capsule can be wider than what one sees, it is moved towards the body. One that meets nothing all the same is looked for again in the next pictures, when the body stands otherwise. */
  settle(skin: Skin, bones: Float32Array, row: number, rest: Float32Array, size: number) {
    const d = this.seen; skin.moved()
    for (let k = 0; k < WOUNDS; k++) {
      if (!(this.fresh & 1 << k)) continue; const o = k * EACH * 4, b = this.on[k], at = row + b * 8, v = b * 3, g = bones[at + 7]; this.fresh &= ~(1 << k); if (g <= 0) continue
      rotate(bones, at, rest[v] * g + (d[o] - rest[v]) * size, rest[v + 1] * g + (d[o + 1] - rest[v + 1]) * size, rest[v + 2] * g + (d[o + 2] - rest[v + 2]) * size, V, 0); let x = V[0] + bones[at + 4], y = V[1] + bones[at + 5], z = V[2] + bones[at + 6]
      rotate(bones, at, d[o + 4], d[o + 5], d[o + 6], V, 0); const dx = V[0], dy = V[1], dz = V[2]; let found = skin.meet(bones, row, x, y, z, dx, dy, dz)
      if (!found) { const c = skin.middle(bones, row, b), on = (c[0] - x) * dx + (c[1] - y) * dy + (c[2] - z) * dz, sx = c[0] - x - dx * on, sy = c[1] - y - dy * on, sz = c[2] - z - dz * on; for (let i = 0; i < 4 && !found; i++) { x += sx * 0.25; y += sy * 0.25; z += sz * 0.25; found = skin.meet(bones, row, x, y, z, dx, dy, dz) } }
      if (!found) { if (++this.tries[k] < TRIES) this.fresh |= 1 << k; continue }
      rotate(bones, at, d[o + 8], d[o + 9], d[o + 10], V, 0); const ux = V[0], uy = V[1], uz = V[2]; d[o] = met.place[0]; d[o + 1] = met.place[1]; d[o + 2] = met.place[2]; skin.back(bones, row, dx, dy, dz, d, o + 4); skin.back(bones, row, ux, uy, uz, d, o + 8)
    }
  }
  /** For a picture between the last two steps, so that it also runs evenly in slow motion. */
  put(out: Float32Array, at: number, alpha: number) {
    const g = at + WOUNDS * EACH * 4, n = this.count; out.set(this.seen, at); if (!n) { out.fill(0, g, g + GRID * 4); return } cells.fill(0)
    for (let k = 0; k < n; k++) {
      const o = at + k * EACH * 4, r = out[o + 3], ran = Math.min(0.99, this.was[k] + (this.run[k] - this.was[k]) * alpha), reach = r * 5 + REACH.round + REACH.soak * this.soak[k]; out[o + 11] = Math.floor(this.soak[k] * 255) + ran
      const x = out[o], y = out[o + 1], bx = out[o + 4], by = out[o + 5], bz = out[o + 6], cx = out[o + 8], cy = out[o + 9], cz = out[o + 10], px = reach * Math.sqrt(Math.max(0, 1 - bx * bx)), py = reach * Math.sqrt(Math.max(0, 1 - by * by)), F = REACH.front, H = REACH.back
      mark(k, x + Math.min(-F * bx, H * bx) - px, x + Math.max(-F * bx, H * bx) + px, y + Math.min(-F * by, H * by) - py, y + Math.max(-F * by, H * by) + py)
      // Where it runs: down, a little to both sides, and as deep as the body is there.
      let sx = cy * bz - cz * by, sy = cz * bx - cx * bz, sz = cx * by - cy * bx, l = Math.hypot(sx, sy, sz); if (l <= 0.15) { sx = cy - cz * 0.1; sy = cz * 0.3 - cx; sz = cx * 0.1 - cy * 0.3; l = Math.hypot(sx, sy, sz) || 1 } sx /= l; sy /= l; sz /= l
      const far = REACH.run * 1.35 * ran + 0.02, u = REACH.beside + r, qx = u * Math.abs(sx) + REACH.off * Math.abs(cy * sz - cz * sy), qy = u * Math.abs(sy) + REACH.off * Math.abs(cz * sx - cx * sz)
      mark(k, x + Math.min(0, cx * far) - qx, x + Math.max(0, cx * far) + qx, y + Math.min(0, cy * far) - qy, y + Math.max(0, cy * far) + qy)
    }
    for (let i = 0; i < GRID * 4; i++) out[g + i] = cells[i * 4] + cells[i * 4 + 1] * 64 + cells[i * 4 + 2] * 4096 + cells[i * 4 + 3] * 262144
  }
  /** Once a step. It runs as long as down is still where it was: from one that lies it no longer runs along the body. */
  step(wq: Float32Array, dt: number) {
    for (let k = 0, n = this.count; k < n; k++) {
      const o = k * EACH * 4, d = this.data; this.was[k] = this.run[k]; if (this.soak[k] >= 1) continue
      conj(wq, this.on[k] * 4, Q, 0); rotate(Q, 0, 0, -1, 0, V, 0); const same = V[0] * d[o + 8] + V[1] * d[o + 9] + V[2] * d[o + 10]
      this.run[k] += (1 - this.run[k]) * Math.min(1, dt / WOUND.run) * Math.max(0, same * 1.6 - 0.6); this.soak[k] = Math.min(1, this.soak[k] + dt / WOUND.soak)
      d[o + 11] = Math.floor(this.soak[k] * 255) + Math.min(0.99, this.run[k])
    }
  }
}

function mark(k: number, x0: number, x1: number, y0: number, y1: number) { const a = column(x0), b = column(x1); for (let j = line(y0), e = line(y1); j <= e; j++) for (let i = a; i <= b; i++) cells[j * 16 + i] |= 1 << k }

/** What the wounds leave of a place on the body. first: the texel where they begin, eyes: the one of the eyes, worn: the one of the skin. All lengths are metres in the bind pose.
 *  raw: open flesh. stain: blood on it. water: blood thinned by what runs out of them. bare: skin in a tear of the cloth. lip: the edge of that tear. deep: 0 at the rim of a hole .. 1 at its bottom. pit: how it slopes. */
export const hurtBy = (first: number, eyes: number, worn: number) => /* glsl */`
uniform highp sampler2D boneMap;
struct Torn { float raw, stain, water, bare, lip, deep, bone; vec3 pit; };
/** The way of the eye into the body, in the bind pose: known from what a pixel is there and in front of the camera. */
vec3 inward(vec3 bx, vec3 by, vec3 vx, vec3 vy, vec3 eye) {
  float e = dot(vx, vx), f = dot(vx, vy), g = dot(vy, vy), p = dot(eye, vx), q = dot(eye, vy), det = max(e * g - f * f, 1e-16); vec3 n = cross(vx, vy), m = cross(bx, by);
  vec3 w = bx * ((p * g - q * f) / det) + by * ((q * e - p * f) / det) + m * (dot(eye, n) / max(length(n) * length(m), 1e-16)); return w / max(length(w), 1e-6);
}
/** Blood that runs: threads that wind a little, thinner further down, with a drop at the end. u: across, v: down. */
void trickle(inout Torn w, vec3 side, float u, float v, float r, float seed, float ran, float pixel, float close, float more) {
  if (v > ${REACH.run} * more * ran) return;
  for (int j = 0; j < 3; j++) {
    float n = float(j), h = fract(seed * (7.3 + 3.1 * n) + 0.37 * n), long_ = (0.13 + 0.32 * fract(h * 9.7)) * more * ran, at = clamp(v / max(long_, 1e-3), 0.0, 1.0); if (v > long_ + 0.01) continue;
    float du = u - (h - 0.5) * 1.7 * r - (0.020 * (lump(vec3(v * 9.0, n * 5.0 + seed * 50.0, 1.0)) - 0.5) + 0.004 * (lump(vec3(v * 45.0, n * 3.0 + seed * 30.0, 4.0)) - 0.5)) * smoothstep(0.0, 0.06, v), wide = mix(0.0066, 0.0024, at) * more * (0.55 + 0.9 * fract(h * 5.3)) * (0.75 + 0.5 * lump(vec3(v * 60.0, seed * 20.0, n))) + 0.0022 * (1.0 - smoothstep(0.004, 0.022, abs(long_ - 0.006 - v)));
    float soft = max(pixel, 0.0009), here = (1.0 - smoothstep(wide - soft * 0.5, wide + soft, abs(du))) * (1.0 - smoothstep(long_ - soft, long_ + soft, v)) * smoothstep(-0.004, 0.004, v) * min(1.0, 1.6 * wide / soft);
    w.stain = max(w.stain, here * mix(1.0, 0.8, at)); w.pit += close * here * side * clamp(-du / wide, -1.0, 1.0) * 0.55;
    w.water = max(w.water, (1.0 - smoothstep(wide, wide * 4.0 + soft, abs(du))) * (1.0 - smoothstep(long_ * 0.8, long_ + 0.01, v)) * smoothstep(-0.004, 0.01, v) * 0.8);
  }
}
/** noise: any that the pixel has already, 0..1. */
Torn hurt(vec3 bx, vec3 by, vec3 vx, vec3 vy, float pixel, float close, float noise) {
  Torn w; float rough = vStump > 0.0 ? lump(vBind * 60.0) - 0.5 : 9.0; w.raw = w.stain = w.water = w.bare = w.lip = w.deep = w.bone = 0.0; w.pit = vec3(0.0);
  if (vStump > 0.0) { // Where a limb came off: a torn edge, flesh in lumps, and the end of the bone in the middle.
    vec3 p = vBind * 95.0; float h = lump(p), tear = vStump + rough * 0.16 + (lump(vBind * 28.0) - 0.5) * 0.22; w.raw = smoothstep(0.30, 0.42, tear); w.stain = smoothstep(0.0, 0.16, vStump + rough * 0.1); w.bone = smoothstep(0.84, 0.88, vStump + (h - 0.5) * 0.07);
    w.deep = w.raw * (0.10 + 0.55 * (1.0 - smoothstep(0.30, 0.55, h)) + 0.7 * smoothstep(0.62, 0.80, vStump) * (1.0 - w.bone)) + smoothstep(0.945, 0.965, vStump); w.bone *= 1.0 - smoothstep(0.945, 0.965, vStump);
    w.pit = -2.2 * close * w.raw * (1.0 - 0.6 * w.bone) * (vec3(lump(p + vec3(0.35, 0.0, 0.0)), lump(p + vec3(0.0, 0.35, 0.0)), lump(p + vec3(0.0, 0.0, 0.35))) - h);
  }
  int row = int(vOne.x + 0.5); bool strand = abs(vPiece - 5.5) < 1.0, metal = abs(vPiece - stiff) < 0.5, cloth = vPiece > 0.5 && !strand && !metal; vec3 out_ = vFace / max(length(vFace), 1e-4);
  ivec2 cell = ivec2(clamp(vec2(vBind.x / ${WIDTH} + 8.0, vBind.y / ${HEIGHT}), 0.0, 15.0)); int here_ = (int(texelFetch(boneMap, ivec2(${first + WOUNDS * EACH} + cell.y, row), 0)[cell.x >> 2]) >> (6 * (cell.x & 3))) & 63;
  // Two loops and not one with two ways through it: some renderers work out both ways for every pixel, but none goes on with a loop that nobody needs.
  for (int i = 0; i < ${WOUNDS} && here_ > 0 && pixel > ${AFAR}; i++, here_ >>= 1) { // From afar a dark spot, wet round it, and one streak: one thread cannot be told from another.
    if ((here_ & 1) == 0) continue; vec4 a = texelFetch(boneMap, ivec2(${first} + i * ${EACH}, row), 0), b = texelFetch(boneMap, ivec2(${first + 1} + i * ${EACH}, row), 0), c = texelFetch(boneMap, ivec2(${first + 2} + i * ${EACH}, row), 0); vec3 d = vBind - a.xyz;
    float t = dot(d, b.xyz); if (t < -${REACH.front} || t > ${REACH.back} || dot(out_, b.xyz) > 0.15) continue; float kind = floor(b.w), r = a.w, l = length(d - b.xyz * t), v = dot(d, c.xyz) - r * 0.3; bool wild = kind == 1.0 || kind == 3.0;
    float more = wild ? 1.35 : 1.0, round_ = cloth ? r * (wild ? 2.1 : 1.75) + 0.015 + (wild ? 0.075 : 0.055) * floor(c.w) / 255.0 * (0.7 + 0.6 * noise) : r * 1.35, spot = strand ? 0.0 : clamp((r * (metal ? 0.75 : 1.0) - l) / pixel + 0.7, 0.0, 1.0); w.raw = max(w.raw, spot); w.deep = max(w.deep, 0.45 * spot);
    float at = v / max(0.36 * more * fract(c.w), 1e-3), wide = (0.011 - 0.005 * at) * more, streak = v < 0.0 || at > 1.1 ? 0.0 : clamp((wide - abs(dot(d, cross(c.xyz, b.xyz)))) / pixel + 1.0, 0.0, 1.0) * min(1.0, 1.2 * wide / pixel) * clamp((1.1 - at) * 2.5, 0.0, 1.0);
    w.stain = max(w.stain, max((strand ? 0.5 : 0.86) * clamp((round_ - l) / max(pixel, round_ * 0.25) + 0.5, 0.0, 1.0), streak));
  }
  if (pixel > ${AFAR}) here_ = 0;
  for (int i = 0; i < ${WOUNDS} && here_ > 0; i++, here_ >>= 1) {
    if ((here_ & 1) == 0) continue; vec4 a = texelFetch(boneMap, ivec2(${first} + i * ${EACH}, row), 0); vec3 d = vBind - a.xyz; float dd = dot(d, d);
    vec4 c = texelFetch(boneMap, ivec2(${first + 2} + i * ${EACH}, row), 0); float under = dot(d, c.xyz); if (dd > 0.05 && (under < 0.0 || dd - under * under > 0.05)) continue;
    vec4 b = texelFetch(boneMap, ivec2(${first + 1} + i * ${EACH}, row), 0);
    float kind = floor(b.w), bone = fract(b.w), r = a.w, ran = fract(c.w), soaked = floor(c.w) / 255.0, seed = fract(dot(a.xyz, vec3(31.7, 17.3, 53.1)) * 7.0), t = dot(d, b.xyz), facing = -dot(out_, b.xyz); if (t < -${REACH.front} || t > ${REACH.back} || facing < -0.15) continue;
    bool wild = kind == 1.0 || kind == 3.0; vec3 p = d - b.xyz * t; float l = length(p), away = l;
    if (rough > 1.0) rough = lump(vBind * 60.0) - 0.5; // only for what is near it or below it
    if (l < r * 5.0 + ${REACH.round} + ${REACH.soak} * soaked) {
      vec3 eye_ = inward(bx, by, vx, vy, normalize(-vViewPosition)), e = eye_ - b.xyz * dot(eye_, b.xyz); float in_ = max(dot(eye_, b.xyz), 0.25);
      if (kind == 2.0) { vec3 side = cross(c.xyz, b.xyz); side = length(side) > 0.1 ? normalize(side) : vec3(1.0, 0.0, 0.0); float turn = (seed - 0.5) * 2.4; vec3 along = side * cos(turn) + cross(b.xyz, side) * sin(turn); away = length(p - along * clamp(dot(p, along), -r * 2.5, r * 2.5)); p -= along * dot(p, along) * 0.74; e -= along * dot(e, along) * 0.74; l = length(p); }
      float ragged = lump(vBind * (wild ? 62.0 : 110.0) + seed * 40.0) - 0.5 + (wild ? 0.35 * (lump(vBind * 190.0) - 0.5) : 0.0), R = r * (metal ? 0.75 : 1.0 + ragged * (wild ? 0.95 : 0.55)), high = r * (kind == 0.0 ? 1.7 : kind == 1.0 ? 1.0 : kind == 2.0 ? 2.0 : 0.8), soft = max(pixel, R * 0.08);
      if (!strand) {
        float here = 1.0 - smoothstep(R - soft, R + soft * 0.4, l);
        if (here > 0.0) { // Into the bowl: where does the eye meet it?
          e *= close; float rr = R * R, A = high * dot(e, e) / rr, B = 2.0 * high * dot(p, e) / rr + in_, C = high * max(1.0 - l * l / rr, 0.0), far = 2.0 * C / max(B + sqrt(B * B + 4.0 * A * C), 1e-5); vec3 on = p + e * far; float k = clamp(in_ * far / high, 0.0, 1.0), chip = lump((vBind + eye_ * far) * 170.0);
          // Bone is only its broken edge, here and there.
          if (here > w.raw || k > w.deep) { w.deep = max(w.deep * w.raw, k * here); float grit = lump((vBind + eye_ * far) * 75.0 + 9.0), layer = k + (chip - 0.5) * 0.35; w.bone = max(w.bone, here * smoothstep(1.0 - bone, 1.14 - bone, grit * 1.3 - 0.27) * smoothstep(0.30, 0.38, layer) * (1.0 - smoothstep(0.42, 0.56, layer))); }
          w.raw = max(w.raw, here); vec3 slope = 2.0 * high * on / rr; w.pit += close * here * slope * min(1.0, 2.2 / max(length(slope), 1e-4));
        }
        float lifted = smoothstep(R * 0.9, R * 1.08, l) * (1.0 - smoothstep(R * 1.08, R * 1.6, l)); w.pit -= close * lifted * (p / max(l, 1e-4)) * (wild ? 0.9 : 0.5); // flesh stands up round it
      }
      // Clothes are torn wider than what is under them, and threads hang into the tear.
      float edge = R; if (cloth) { float thread = lump(vec3(vBind.x * 420.0, vBind.y * 60.0, vBind.z * 420.0)) * 0.6 + lump(vec3(vBind.x * 60.0, vBind.y * 420.0, vBind.z * 60.0)) * 0.6 - 0.6; edge = (r * (wild ? 2.1 : 1.75) + 0.003) * (1.0 + ragged * 0.45 + thread * 0.5); float open_ = 1.0 - smoothstep(edge - soft, edge + soft * 0.5, l); w.bare = max(w.bare, open_); w.lip = max(w.lip, smoothstep(edge * 0.8, edge, l) * (1.0 - smoothstep(edge, edge * 1.12 + soft, l))); }
      float turned = smoothstep(-0.15, 0.6, facing), round_ = cloth ? edge + (0.012 + (wild ? 0.075 : 0.055) * soaked) * (1.0 + rough * 1.6) * turned : R * (1.35 + rough * 0.9); w.stain = max(w.stain, (strand ? 0.5 : cloth ? 0.86 : 0.95) * (1.0 - smoothstep(round_ * (cloth ? 0.8 : 0.72), round_ + soft, away)) * (cloth && l < edge ? 0.55 + 0.45 * smoothstep(0.35, 0.7, lump(vBind * 70.0 + 3.0) + 0.6 - 0.7 * l / edge) : 1.0)); // under the tear it is smeared
      w.water = max(w.water, 0.7 * turned * (1.0 - smoothstep(round_, round_ * 1.25 + 0.008, away)));
    }
    float v = under - r * 0.3; if (v > -0.01 && v < 0.62) { vec3 side = cross(c.xyz, b.xyz); float s = length(side); side = s > 0.15 ? side / s : normalize(cross(c.xyz, vec3(0.3, 0.1, 1.0))); float u = dot(d, side); if (abs(u) < ${REACH.beside} + r) trickle(w, side, u, v, r, seed, ran, pixel, close, wild ? 1.35 : 1.0); }
  }
  // What it brought with it: from the mouth down the front, wide below, and long dry.
  vec4 seen = texelFetch(boneMap, ivec2(${eyes}, row), 0); if (seen.z > 0.0 && vBind.z > 0.0 && vBind.y < seen.w + 0.05 && vBind.y > seen.w - 0.75 && abs(vBind.x) < 0.27) {
    if (rough > 1.0) rough = lump(vBind * 60.0) - 0.5;
    float under = seen.w - vBind.y, wide = 0.035 + 0.17 * smoothstep(0.0, 0.42, under) + rough * 0.09, thin_ = lump(vec3(vBind.x * 55.0, vBind.y * 7.0, vBind.z * 55.0));
    w.stain = max(w.stain, 0.85 * seen.z * smoothstep(-0.015, 0.03, under + rough * 0.03) * (1.0 - smoothstep(wide * 0.7, wide, abs(vBind.x))) * (1.0 - smoothstep(0.22, 0.62, under + (0.5 - thin_) * 0.3)));
  }
  return w;
}
/** The colours of it. */
void bleed(inout vec3 c, inout float shine, Torn w, float pixel, float noise) {
  if (w.raw + w.stain + w.water + w.bare <= 0.0) return;
  if (pixel > ${AFAR}) { c = mix(mix(c, vec3(0.030, 0.0032, 0.0028) * (0.8 + 0.5 * noise), w.stain * 0.93), vec3(0.018, 0.0024, 0.0022), w.raw); shine = mix(shine, 0.15, max(w.raw, w.stain * 0.8)); return; }
  float lumpy = lump(vBind * 130.0), fibre = lump(vBind * vec3(260.0, 90.0, 260.0)); vec3 skin = vec3(0.30, 0.31, 0.26) * texelFetch(boneMap, ivec2(${worn}, int(vOne.x + 0.5)), 0).rgb;
  c = mix(c, skin * mix(0.62, 0.35, w.lip) * (0.8 + 0.4 * lumpy), w.bare); c *= 1.0 - 0.35 * w.water; c = mix(c, c * vec3(1.05, 0.62, 0.52), 0.6 * w.water);
  c = mix(c, vec3(0.030, 0.0032, 0.0028) * (0.8 + 0.5 * lumpy), w.stain * 0.93); vec3 flesh = mix(mix(vec3(0.100, 0.020, 0.017), vec3(0.050, 0.0055, 0.0048), smoothstep(0.0, 0.3, w.deep)), vec3(0.0045, 0.0008, 0.0008), smoothstep(0.25, 0.7, w.deep)) * (0.25 + 0.9 * lumpy + 0.7 * fibre);
  c = mix(c, mix(flesh, vec3(0.20, 0.145, 0.095) * (0.3 + 0.9 * fibre), w.bone), w.raw); shine = mix(shine, 0.15, max(max(w.raw * (1.0 - 0.5 * w.bone), w.stain * 0.8), w.water * 0.6)); shine = mix(shine, 0.55, w.bare * (1.0 - w.raw) * (1.0 - w.stain));
}`
