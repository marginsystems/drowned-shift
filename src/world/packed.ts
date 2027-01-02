import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export interface Stream {
  to: number
  count: number
  stride: number
  how: 'plain' | 'steps' | 'places' | 'triangles'
  from: number
  long: number
  low?: number[]
  wide?: number[]
}

export interface PackedHead {
  size: number
  streams: Stream[]
}

const FULL = 65535

export function toSteps(values: Uint16Array, lanes: number): Uint8Array {
  const count = values.length / lanes,
    steps = new Uint8Array(values.length * 2)
  for (let lane = 0; lane < lanes; lane++) {
    const low = lane * 2 * count,
      high = low + count
    let was = 0
    for (let i = 0; i < count; i++) {
      const now = values[i * lanes + lane],
        step = ((now - was) << 16) >> 16,
        folded = (step << 1) ^ (step >> 15)
      steps[low + i] = folded
      steps[high + i] = folded >> 8
      was = now
    }
  }
  return steps
}

export function fromSteps(steps: Uint8Array, lanes: number): Uint16Array {
  const count = steps.length / 2 / lanes,
    values = new Uint16Array(count * lanes)
  for (let lane = 0; lane < lanes; lane++) {
    const low = lane * 2 * count,
      high = low + count
    let was = 0
    for (let i = 0; i < count; i++) {
      const folded = steps[low + i] | (steps[high + i] << 8)
      was = (was + ((folded >>> 1) ^ -(folded & 1))) & FULL
      values[i * lanes + lane] = was
    }
  }
  return values
}

export async function unpackRooms(packed: ArrayBuffer): Promise<ArrayBuffer> {
  await MeshoptDecoder.ready
  const head = new DataView(packed).getUint32(0, true),
    { size, streams } = JSON.parse(new TextDecoder().decode(new Uint8Array(packed, 4, head))) as PackedHead,
    rooms = new ArrayBuffer(size)
  for (const { to, count, stride, how, from, long, low = [], wide = [] } of streams) {
    const data = new Uint8Array(packed, 4 + head + from, long),
      here = new Uint8Array(rooms, to, count * stride)
    if (how === 'plain') here.set(data)
    else if (how === 'triangles') MeshoptDecoder.decodeIndexBuffer(here, count, stride, data)
    else if (how === 'steps') new Uint16Array(rooms, to, (count * stride) / 2).set(fromSteps(data, stride / 2))
    else {
      const places = new Float32Array(rooms, to, count * 3),
        steps = fromSteps(data, 3)
      for (let i = 0; i < places.length; i++) places[i] = low[i % 3] + (steps[i] / FULL) * wide[i % 3]
    }
  }
  return rooms
}
