// What a picture of 1024 dots for a whole gun is too coarse for: the grain of paint and metal, and hair scratches. One small tile for all guns,
// made here when the game loads. It bends the light a little and changes how dull the surface is. It has no colour, so without a light on it nothing shows.
import * as THREE from 'three'

const SIZE = 256
/** How often it repeats over the sheet of a gun: every 3 to 7 cm. */
export const REPEAT = 13

/** r, g: which way the surface leans. b: how dull it is. It has no seam, and it is the same each time. */
export function grain(): THREE.DataTexture {
  let seed = 1961
  const lot = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296
  }
  const high = new Float32Array(SIZE * SIZE),
    dull = new Float32Array(SIZE * SIZE),
    wrap = (i: number) => ((i % SIZE) + SIZE) % SIZE
  // Grain in three sizes, from soft bumps to dust.
  for (const [cells, much, matt] of [
    [24, 0.9, 0.35],
    [64, 0.55, 0.3],
    [128, 0.3, 0.35],
  ]) {
    const at = Float32Array.from({ length: cells * cells }, () => lot() * 2 - 1),
      k = cells / SIZE,
      s = (t: number) => t * t * (3 - 2 * t)
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const X = Math.floor(x * k),
          Y = Math.floor(y * k),
          u = s(x * k - X),
          v = s(y * k - Y),
          p = (i: number, j: number) => at[(j % cells) * cells + (i % cells)]
        const n = (p(X, Y) * (1 - u) + p(X + 1, Y) * u) * (1 - v) + (p(X, Y + 1) * (1 - u) + p(X + 1, Y + 1) * u) * v
        high[y * SIZE + x] += n * much
        dull[y * SIZE + x] += n * matt
      }
  }
  // Scratches, most of them along the gun one way or the other.
  for (let i = 0; i < 44; i++) {
    const across = lot() < 0.5 ? Math.PI / 2 : 0,
      way = across + (lot() - 0.5) * (lot() < 0.3 ? 2.4 : 0.5),
      long = 20 + lot() * lot() * 200,
      deep = 0.2 + lot() * lot() * 0.8,
      x = lot() * SIZE,
      y = lot() * SIZE
    for (let t = 0; t < long; t += 0.5) {
      const px = x + Math.cos(way) * t,
        py = y + Math.sin(way) * t,
        X = Math.floor(px),
        Y = Math.floor(py),
        end = Math.min(1, t / 8, (long - t) / 8) * 0.5
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const w = (dx ? px - X : 1 - px + X) * (dy ? py - Y : 1 - py + Y),
          j = wrap(Y + dy) * SIZE + wrap(X + dx)
        high[j] -= w * deep * end
        dull[j] -= w * end * 0.5
      }
    }
  }
  const out = new Uint8Array(SIZE * SIZE * 4),
    byte = (x: number) => Math.round(Math.min(1, Math.max(-1, x)) * 127 + 128)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const j = y * SIZE + x,
        o = j * 4
      out[o] = byte((high[y * SIZE + wrap(x - 1)] - high[y * SIZE + wrap(x + 1)]) * 0.6)
      out[o + 1] = byte((high[wrap(y - 1) * SIZE + x] - high[wrap(y + 1) * SIZE + x]) * 0.6)
      out[o + 2] = byte(dull[j])
      out[o + 3] = 255
    }
  const t = new THREE.DataTexture(out, SIZE, SIZE)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.name = 'grain'
  t.needsUpdate = true
  return t
}

/** Paint and wood lean a good deal. Smooth steel far less, or the rim of a light on a barrel looks like fur. */
export const GRAIN = /* glsl */ `
#include <normal_fragment_maps>
{
	vec3 gunHair = texture2D(gunGrain, vMapUv * ${REPEAT.toFixed(1)}).rgb * 2.0 - 1.0;
	float gunFine = mix(0.16, 0.06, metalnessFactor);
	normal = normalize(normal + (tbn[0] * gunHair.x + tbn[1] * gunHair.y) * gunFine);
	roughnessFactor = clamp(roughnessFactor + gunHair.z * 0.16, 0.05, 1.0);
}
`
