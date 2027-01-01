import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { unpack } from '../../src/core/packed.ts'

const plain = new Uint8Array(300000).map((_, i) => (i * i) % 251),
  own = (b: Uint8Array) => new Uint8Array(b).buffer

describe('files from the build', () => {
  it('unpacks what the build has packed', async () => {
    const packed = own(gzipSync(plain, { level: 9 }))
    expect(packed.byteLength).toBeLessThan(plain.length / 2)
    expect(Buffer.from(await unpack(packed)).equals(Buffer.from(plain))).toBe(true)
  })
  it('leaves everything else alone', async () => {
    for (const b of [plain, new Uint8Array(0), new Uint8Array([0x1f]), new Uint8Array([0x67, 0x6c, 0x54, 0x46])]) {
      const data = own(b)
      expect(await unpack(data)).toBe(data)
    }
  })
  it('fails on a packed file that broke off, and does not hand out half of it', async () => {
    const packed = gzipSync(plain)
    await expect(unpack(own(packed.subarray(0, packed.length >> 1)))).rejects.toThrow()
  })
})
