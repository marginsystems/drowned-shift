import type { Wave } from './dsp.ts'

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
  130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060,
  1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484,
  7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
]

const PLAIN = -1

const TURN = [-1, -1, -1, -1, 2, 4, 6, 8]

export const TAPE_RATE = 48000
type Entry = [first: number, samples: number, step: number, loudest?: number]

const isWhole = (x: unknown): x is number => Number.isInteger(x)

function isEntry(x: unknown): x is Entry {
  if (!Array.isArray(x) || (x.length !== 3 && x.length !== 4) || !x.every(isWhole)) return false
  const [first, samples, step, loudest = 0] = x
  return first >= 0 && samples > 0 && step >= PLAIN && step < STEPS.length && loudest >= 0 && loudest < samples
}

function contents(text: string): [name: string, entries: Entry[]][] {
  const table: unknown = JSON.parse(text)
  if (typeof table !== 'object' || table === null || Array.isArray(table))
    throw new Error('the table of the tape is no table')
  return Object.entries(table).map(([name, list]: [string, unknown]) => {
    if (!Array.isArray(list) || !list.length || !list.every(isEntry))
      throw new Error(`${name} has no list of places on the tape`)
    return [name, list]
  })
}

export interface Cut {
  x: Wave
  at: number
}

export function read(file: ArrayBuffer): Map<string, Cut[]> {
  const head = new DataView(file).getUint32(0, true),
    table = contents(new TextDecoder().decode(new Uint8Array(file, 4, head))),
    data = new Uint8Array(file, 4 + head),
    cuts = new Map<string, Cut[]>()
  for (const [name, list] of table)
    cuts.set(
      name,
      list.map(([first, n, step, at = 0]) => {
        if (first + (step === PLAIN ? n : n / 2) > data.length) throw new Error(`${name} ends after the file`)
        const x: Wave = new Float32Array(n)

        if (step === PLAIN) {
          for (let i = 0; i < n; i++) x[i] = (((data[first + i] << 24) >> 24) / 127) ** 3
          return { x, at }
        }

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

export function insert(file: ArrayBuffer | null): void {
  cuts = new Map()
  if (file)
    try {
      cuts = read(file)
    } catch (e) {
      console.warn('sound/guns.bin cannot be read, so the guns are made without it', e)
    }
}

export function cut(name: string, i: number): Cut | null {
  const l = cuts.get(name)
  return l ? l[i % l.length] : null
}
