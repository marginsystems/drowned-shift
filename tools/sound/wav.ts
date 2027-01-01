export const wav = (channels: readonly Float32Array[], rate: number): Buffer<ArrayBuffer> => {
  const n = channels[0].length,
    k = channels.length,
    b = Buffer.alloc(44 + n * k * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n * k * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(k, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * k * 2, 28)
  b.writeUInt16LE(k * 2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * k * 2, 40)
  for (let i = 0; i < n; i++)
    for (let c = 0; c < k; c++)
      b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), 44 + (i * k + c) * 2)
  return b
}

declare global {
  interface Window {
    pack: typeof pack
  }
}

export function pack(x: Float32Array): string {
  const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength)
  let s = ''
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
  return btoa(s)
}

export const floats = (s: string): Float32Array<ArrayBuffer> => {
  const b = Buffer.from(s, 'base64')
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
