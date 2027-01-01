import { smooth } from '../ease.ts'

export const FILM = { thin: 0.0022, wide: 0.0055, near: 2.4, far: 3.4 }

export const filmAt = (d: number): number => smooth((FILM.far - d) / (FILM.far - FILM.near))

export const WATER = `
vec4 rise(vec3 p) { vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  float a = grain(i), b = grain(i + vec3(1,0,0)), c = grain(i + vec3(0,1,0)), e = grain(i + vec3(1,1,0)), g = grain(i + vec3(0,0,1)), h = grain(i + vec3(1,0,1)), k = grain(i + vec3(0,1,1)), l = grain(i + vec3(1,1,1));
  float kx = b - a, ky = c - a, kz = g - a, xy = a - b - c + e, yz = a - c - g + k, zx = a - b - g + h, all_ = -a + b + c - e + g - h - k + l;
  return vec4(d * vec3(kx + xy * u.y + zx * u.z + all_ * u.y * u.z, ky + yz * u.z + xy * u.x + all_ * u.z * u.x, kz + zx * u.x + yz * u.y + all_ * u.x * u.y), a + kx * u.x + ky * u.y + kz * u.z + xy * u.x * u.y + yz * u.y * u.z + zx * u.z * u.x + all_ * u.x * u.y * u.z); }
vec4 runnel(vec3 p, vec3 by, float t, float wide) {
  vec4 n = rise(p * by + vec3(0.0, t, 0.0)); vec3 up = n.xyz * by; float steep = max(length(up), 1e-3), at = (n.w - 0.5) / steep / wide, d = abs(at); if (d >= 1.0) return vec4(0.0);
  float back = 1.0 - d * d; return vec4(-up / steep * at * 2.0 * back, back * back * smoothstep(0.0, 0.45, (up.x + 0.4 * up.z) / steep));
}
vec4 water(vec3 p, float t, float pixel) {
  float there = smoothstep(0.40, 0.62, lump(p * vec3(8.0, 1.6, 8.0) + 4.0)), bead = smoothstep(0.35, 0.75, lump(vec3(p.x * 30.0, p.y * 16.0 + t * 2.6, p.z * 30.0)));
  vec4 a = runnel(p, vec3(38.0, 2.6, 38.0), t * 0.24, max(${FILM.wide}, pixel * 1.5) * (0.35 + 0.65 * bead)) * there, b = runnel(p + 3.7, vec3(90.0, 5.5, 90.0), t * 0.4, ${FILM.thin} * (0.5 + 0.8 * bead)) * (0.35 + 0.65 * there) * (1.0 - smoothstep(0.0012, 0.0030, pixel));
  return a.w > b.w ? a : b;
}`
