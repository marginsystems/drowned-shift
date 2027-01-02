import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { fromSteps, toSteps, unpackRooms } from '../../src/world/packed.ts'
import { openRooms, spans, triangles, type Room } from '../../tools/world/thinned.ts'

const whole = openRooms(),
  packed = readFileSync('public/world/phone/cannery.bin')
const file = await unpackRooms(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength)),
  head = new DataView(file).getUint32(0, true),
  base = 4 + head,
  info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as typeof whole.info & { of: string }
const places = (m: Room, from: ArrayBuffer, at: number) =>
  new Float32Array(from.slice(at + m.p, at + m.p + m.vertices * 12))

describe('the rooms for phones', () => {
  it('were made from the building that is there: after a bake run tools/world/phone-rooms.ts', () => {
    expect(info.of).toBe(createHash('sha256').update(whole.raw).digest('hex').slice(0, 16))
    expect(info.meshes.map(m => m.name)).toEqual(whole.info.meshes.map(m => m.name))
  })
  it('brings numbers back from their steps, over the edge as well', () => {
    const values = Uint16Array.from([0, 65535, 1, 3, 65535, 0, 32768, 9, 0, 40000])
    expect(fromSteps(toSteps(values, 2), 2)).toEqual(values)
    expect(fromSteps(toSteps(values, 1), 1)).toEqual(values)
  })
  it('take less than half to send, and keep their size to a centimetre', () => {
    const sent = (data: Uint8Array) => gzipSync(data, { level: 9 }).length
    expect(sent(packed)).toBeLessThan(sent(whole.raw) / 2)
    for (const [i, m] of info.meshes.entries()) {
      const was = whole.info.meshes[i],
        now = spans(places(m, file, base)),
        then = spans(places(was, whole.file, whole.base))
      for (let k = 0; k < 3; k++) {
        expect(Math.abs(now.low[k] - then.low[k])).toBeLessThan(0.01)
        expect(Math.abs(now.wide[k] - then.wide[k])).toBeLessThan(0.02)
      }
    }
  })
  it('leave doors and glass whole, and every triangle points at a corner', () => {
    for (const [i, m] of info.meshes.entries()) {
      const was = whole.info.meshes[i],
        list = triangles(m, file, base)
      expect(list.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(m.vertices)
      if (/door|glass/.test(m.name)) expect(m.triangles).toBe(was.triangles)
      else expect(m.triangles).toBeLessThan(was.triangles)
    }
  })
  it('keep the light of every place', () => {
    const { width, height, depth, moon } = info.probes,
      long = width * height * depth * 16
    expect(
      Buffer.from(file, base + moon, long).equals(Buffer.from(whole.file, whole.base + whole.info.probes.moon, long)),
    ).toBe(true)
  })
})
