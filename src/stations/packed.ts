interface Numbers extends ArrayLike<number> {
  byteLength: number
}

interface Packed {
  head: unknown
  take<T extends Numbers>(Kind: new (file: ArrayBuffer, at: number, n: number) => T, n: number): T
}

export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

export function unpack(file: ArrayBuffer): Packed {
  const size = new DataView(file).getUint32(0, true),
    head: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)))
  let at = 4 + size
  return {
    head,
    take(Kind, n) {
      const a = new Kind(file, at, n)
      at += Math.ceil(a.byteLength / 4) * 4
      return a
    },
  }
}
