// The net of the gate, painted twine by twine: three strands laid round each other, tied in knots, with the relief of both.
// What is painted is a square piece that repeats. It is seen through between the twines.
import * as THREE from 'three'
import { clamp, mix, noise, smooth } from './build.ts'

/** A piece is so many metres wide and has so many meshes in a row. A twine is so thick, in metres. */
export const TWINE = { piece: 0.4, meshes: 2, thick: 0.0105 }
/** Seen through where the alpha is under this. */
export const HOLE = 0.4

type P = readonly [x: number, y: number, z: number]
/** size pixels in a row. Gives the colour with what is covered in its fourth byte, and the relief as a normal map. Pure. */
export function twine(size: number): { colour: Uint8Array; normal: Uint8Array } {
  const all = size * size,
    high = new Float32Array(all).fill(-1),
    tone = new Float32Array(all * 3),
    r = (TWINE.thick / 2 / TWINE.piece) * size,
    wrap = (n: number) => ((n % size) + size) % size
  /** One twine along a way: later ones lie over earlier ones where they are higher. */
  function lay(way: P[], thick: number, colour: P, seed: number) {
    let along = seed * 7
    for (let i = 1; i < way.length; i++) {
      const [ax, ay, az] = way[i - 1],
        [bx, by, bz] = way[i],
        dx = bx - ax,
        dy = by - ay,
        l = Math.hypot(dx, dy) || 1e-6,
        R = thick * 1.12
      for (let y = Math.floor(Math.min(ay, by) - R); y <= Math.max(ay, by) + R; y++)
        for (let x = Math.floor(Math.min(ax, bx) - R); x <= Math.max(ax, bx) + R; x++) {
          const t = clamp(((x - ax) * dx + (y - ay) * dy) / (l * l)),
            px = x - ax - dx * t,
            py = y - ay - dy * t,
            off = Math.hypot(px, py) * Math.sign(px * dy - py * dx || 1),
            e = off / thick
          // Three strands, laid: each comes over the top as a slanted ridge. A few fibres stand off.
          const s = along + l * t,
            turn = s / (thick * 2.5) + Math.asin(clamp(e, -1, 1)) / Math.PI,
            strand = Math.abs((turn - Math.floor(turn)) * 2 - 1),
            rim = 1 - 0.1 * smooth(1 - strand, 0.55, 1) + (noise(Math.round(s * 1.7) * 3.1 + seed) - 0.5) * 0.09
          if (Math.abs(e) > rim) continue
          const groove = smooth(strand, 0.72, 1),
            z = mix(az, bz, t) + thick * Math.sqrt(Math.max(0, 1 - e * e)) * (1 - 0.3 * groove),
            k = wrap(y) * size + wrap(x)
          if (z <= high[k]) continue
          high[k] = z
          const fibre =
              0.8 + 0.4 * noise(Math.floor(turn * 3) * 13.7 + Math.floor(((off / thick) * 1.3 + s * 0.05) * 5) * 3.3),
            dark = (1 - 0.62 * groove) * (0.45 + 0.55 * Math.sqrt(Math.max(0, 1 - e * e))) * fibre
          for (let c = 0; c < 3; c++) tone[k * 3 + c] = colour[c] * dark
        }
      along += l
    }
  }
  const n = TWINE.meshes,
    step = size / n / 2,
    knots = n * 2
  /** The knots sit a little beside where they should. */
  const at = (i: number, j: number): [number, number] => {
    const a = ((i % knots) + knots) % knots,
      b = ((j % knots) + knots) % knots,
      s = a * 5.3 + b * 9.7
    return [(i + (noise(s) - 0.5) * 0.16) * step, (j + (noise(s + 40) - 0.5) * 0.16) * step]
  }
  // Tarred once, green under it, bleached by the sea. One mesh in each piece has been mended with orange.
  const colour = (s: number, mended = false): P => {
    const f = mix(0.86, 1.14, noise(s))
    return mended
      ? [138 * f, 80 * f, 42 * f]
      : [mix(98, 112, noise(s + 3)) * f, mix(100, 108, noise(s + 9)) * f, mix(68, 80, noise(s + 17)) * f]
  }
  for (let j = 0; j < knots; j++)
    for (let i = 0; i < knots; i++)
      if ((i + j) % 2 === 0)
        for (const d of [-1, 1]) {
          const [ax, ay] = at(i, j),
            [bx, by] = at(i + d, j + 1),
            s = i * 11 + j * 17 + d * 3,
            sag = (noise(s + 5) - 0.5) * 0.07 * step,
            way: P[] = []
          for (let k = 0; k <= 8; k++) {
            const t = k / 8,
              o = Math.sin(t * Math.PI) * sag
            way.push([mix(ax, bx, t) + o * d, mix(ay, by, t) - o, 0])
          }
          lay(way, r, colour(s, i === 1 && j === 1), s)
        }
  // The knot of a net: a loop of one twine, and the other one round its neck and under itself.
  for (let j = 0; j < knots; j++)
    for (let i = 0; i < knots; i++)
      if ((i + j) % 2 === 0) {
        const [x, y] = at(i, j),
          s = i * 23 + j * 31,
          c = colour(s, i === 1 && j === 1),
          a = colour(s + 4),
          lean = (noise(s) - 0.5) * 0.5,
          put = (list: readonly (readonly [number, number, number])[]): P[] =>
            list.map(([u, v, z]) => [
              x + (u * Math.cos(lean) - v * Math.sin(lean)) * r,
              y + (u * Math.sin(lean) + v * Math.cos(lean)) * r,
              z * r,
            ])
        lay(
          put([
            [-1.9, -2.1, 0.3],
            [-1.5, -0.6, 0.9],
            [-0.9, 0.7, 1.2],
            [0, 1.25, 1.3],
            [0.9, 0.7, 1.2],
            [1.5, -0.6, 0.9],
            [1.9, -2.1, 0.3],
          ]),
          r * 0.95,
          a,
          s,
        )
        lay(
          put([
            [-2, 1.9, 0.3],
            [-1.7, 0.7, 1.1],
            [-0.6, -0.25, 1.9],
            [0.6, -0.35, 2.05],
            [1.7, 0.2, 1.5],
            [2, 1.9, 0.3],
          ]),
          r * 0.95,
          c,
          s + 1,
        )
        lay(
          put([
            [-1.7, -0.9, 0.6],
            [-0.5, -1.35, 1.35],
            [0.6, -1.3, 1.4],
            [1.7, -0.8, 0.7],
          ]),
          r * 0.9,
          c,
          s + 2,
        )
      }
  const colours = new Uint8Array(all * 4),
    normal = new Uint8Array(all * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = y * size + x,
        here = high[k],
        on = here > -1,
        z = (a: number, b: number) => {
          const v = high[wrap(b) * size + wrap(a)]
          return v > -1 ? v : on ? Math.min(here, 0) : 0
        }
      // Colour runs a little way into the holes, or their edges would be black from afar.
      let from = k
      if (!on) {
        let best = 99
        for (let b = -2; b <= 2; b++)
          for (let a = -2; a <= 2; a++) {
            const q = wrap(y + b) * size + wrap(x + a)
            if (high[q] > -1 && a * a + b * b < best) {
              best = a * a + b * b
              from = q
            }
          }
      }
      const got = high[from] > -1
      for (let c = 0; c < 3; c++) colours[k * 4 + c] = Math.min(255, got ? tone[from * 3 + c] : [70, 74, 48][c])
      colours[k * 4 + 3] = on ? 255 : 0
      const nx = on ? (z(x - 1, y) - z(x + 1, y)) / 2 : 0,
        ny = on ? (z(x, y - 1) - z(x, y + 1)) / 2 : 0,
        l = Math.hypot(nx, ny, 1)
      normal[k * 4] = 127.5 + (127.5 * nx) / l
      normal[k * 4 + 1] = 127.5 + (127.5 * ny) / l
      normal[k * 4 + 2] = 127.5 + 127.5 / l
      normal[k * 4 + 3] = 255
    }
  return { colour: colours, normal }
}

/** Smaller and smaller copies of a picture. With `keep`, each has as much of it covered as the first one: thin twine would be gone from ten metres else. */
export function smaller(
  data: Uint8Array,
  size: number,
  keep: boolean,
): { data: Uint8Array; width: number; height: number }[] {
  const out = [{ data, width: size, height: size }],
    covered = (d: Uint8Array, by: number) => {
      let n = 0
      for (let i = 3; i < d.length; i += 4) if (d[i] * by >= HOLE * 255) n++
      return n / (d.length / 4)
    },
    whole = keep ? covered(data, 1) : 0
  for (let s = size, d = data; s > 1; s /= 2) {
    const h = s / 2,
      next = new Uint8Array(h * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < h; x++) {
        let r = 0,
          g = 0,
          b = 0,
          a = 0,
          w = 0
        for (const o of [0, 4, s * 4, s * 4 + 4]) {
          const i = (y * 2 * s + x * 2) * 4 + o,
            k = keep ? d[i + 3] + 1 : 1
          r += d[i] * k
          g += d[i + 1] * k
          b += d[i + 2] * k
          a += d[i + 3]
          w += k
        }
        const i = (y * h + x) * 4
        next[i] = r / w
        next[i + 1] = g / w
        next[i + 2] = b / w
        next[i + 3] = a / 4
      }
    d = next
    if (keep) {
      let lo = 0.5,
        hi = 16
      for (let i = 0; i < 14; i++) {
        const by = (lo + hi) / 2
        if (covered(next, by) < whole) lo = by
        else hi = by
      }
      out.push({ data: next.map((v, i) => (i % 4 === 3 ? Math.min(255, v * hi) : v)), width: h, height: h })
    } else out.push({ data: next, width: h, height: h })
  }
  return out
}

/** The two textures of a net. */
export function netting(size: number): { map: THREE.Texture; normalMap: THREE.Texture } {
  const { colour, normal } = twine(size),
    of = (data: Uint8Array, keep: boolean) => {
      const t = new THREE.DataTexture(data, size, size)
      t.mipmaps = smaller(data, size, keep) as unknown as THREE.TextureImageData[]
      t.generateMipmaps = false
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.magFilter = THREE.LinearFilter
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      if (keep) t.colorSpace = THREE.SRGBColorSpace
      t.needsUpdate = true
      return t
    }
  return { map: of(colour, true), normalMap: of(normal, false) }
}
