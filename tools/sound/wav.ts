/** 16 bit, any number of channels. */
export const wav = (channels: readonly Float32Array[], rate: number) => {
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
/** Back from the text that a page sends its samples in. */
export const floats = (s: string) => {
  const b = Buffer.from(s, 'base64')
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
