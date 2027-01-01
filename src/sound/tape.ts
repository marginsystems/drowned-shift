// What was recorded and not made: short cuts of real guns from public/sound/guns.bin, written by tools/sound/tape.py, which says what each is
// and where it comes from. It is plain arithmetic, so the worker, node and a test read it alike. Without the file every recipe does without it.
import type { Wave } from './dsp.ts'

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
  130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060,
  1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484,
  7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
]
const TURN = [-1, -1, -1, -1, 2, 4, 6, 8]
/** All cuts are at this rate. */
export const TAPE_RATE = 48000
type Entry = [first: number, samples: number, step: number, loudest?: number]
/** One cut, and which sample is the loudest: where metal meets metal. */
export interface Cut {
  x: Wave
  at: number
}

/** Every cut by its name. Throws if this is not such a file. */
export function read(file: ArrayBuffer): Map<string, Cut[]> {
  const head = new DataView(file).getUint32(0, true),
    table = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as Record<string, Entry[]>,
    data = new Uint8Array(file, 4 + head),
    cuts = new Map<string, Cut[]>()
  for (const [name, list] of Object.entries(table))
    cuts.set(
      name,
      list.map(([first, n, step, at = 0]) => {
        if (first + (step < 0 ? n : n / 2) > data.length) throw new Error(`${name} ends after the file`)
        const x: Wave = new Float32Array(n)
        // 8 bits a sample: the cube root of it.
        if (step < 0) {
          for (let i = 0; i < n; i++) x[i] = (((data[first + i] << 24) >> 24) / 127) ** 3
          return { x, at }
        }
        // 4 bits a sample, IMA ADPCM: how far to go from the last one, in steps that grow and shrink with the sound.
        let v = 0,
          k = step
        for (let i = 0; i < n; i++) {
          const c = i & 1 ? data[first + (i >> 1)] >> 4 : data[first + (i >> 1)] & 15,
            s = STEPS[k]
          let d = s >> 3
          if (c & 4) d += s
          if (c & 2) d += s >> 1
          if (c & 1) d += s >> 2
          v = Math.max(-32768, Math.min(32767, c & 8 ? v - d : v + d))
          k = Math.max(0, Math.min(88, k + TURN[c & 7]))
          x[i] = v / 32768
        }
        return { x, at }
      }),
    )
  return cuts
}

let cuts = new Map<string, Cut[]>()
/** Puts a tape in, or takes it out with null. A file that cannot be read counts as none. */
export function insert(file: ArrayBuffer | null) {
  cuts = new Map()
  if (file)
    try {
      cuts = read(file)
    } catch (e) {
      console.warn('sound/guns.bin cannot be read, so the guns are made without it', e)
    }
}
/** One of the recorded cuts of this name, in turn. Never change it: it belongs to everybody. */
export function cut(name: string, i: number): Cut | null {
  const l = cuts.get(name)
  return l ? l[i % l.length] : null
}
