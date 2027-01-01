import type * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { layers, line, picture } from '../../src/world/card.ts'
import type { Assets } from '../../src/contract.ts'

/** A picture that only knows how large it is, and what is in the cell that one looks at: a number for each file, and the cell itself. */
interface Fake {
  width: number
  height: number
  file: number
  closed: boolean
  close(): void
}
let open: Fake[] = [],
  most = 0,
  cell = 0
const bitmap = (file: number, width: number, height: number): Fake => {
  const im: Fake = {
    width,
    height,
    file,
    closed: false,
    close() {
      im.closed = true
      open = open.filter(o => o !== im)
    },
  }
  open.push(im)
  most = Math.max(
    most,
    open.reduce((a, o) => a + o.width * o.height * 4, 0),
  )
  return im
}
const global = globalThis as Record<string, unknown>,
  was = { createImageBitmap: global.createImageBitmap, document: global.document }
beforeEach(() => {
  open = []
  most = 0
  global.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => {
        let seen: Fake
        return {
          drawImage(im: Fake, x: number, y: number, w: number) {
            if (im.closed) throw new Error('closed')
            seen = im
            cell = (y / w) * 4 + x / w
          },
          getImageData(_x: number, _y: number, w: number, h: number) {
            const data = new Uint8ClampedArray(w * h * 4)
            for (let i = 0; i < data.length; i += 4) {
              data[i] = seen.file + cell
              data[i + 1] = seen.file + 100
              data[i + 2] = Math.floor(i / 4 / w)
              data[i + 3] = 255
            }
            return { data }
          },
        }
      },
    }),
  }
})
afterEach(() => {
  Object.assign(global, was)
})

/** Every file has four cells in a row. Two rows of them, and the slopes twice: across under along, so cell i of the one is cell i + 8 of the other. */
const FILES: Record<string, { file: number; width: number; height: number }> = {
  arm: { file: 10, width: 8, height: 4 },
  color: { file: 20, width: 16, height: 8 },
  slope: { file: 30, width: 8, height: 8 },
}
const assets = {
  pixels: async (path: string) => {
    const f = FILES[path.match(/-(\w+)\./)![1]!]!
    return bitmap(f.file, f.width, f.height)
  },
  binary: async () => new ArrayBuffer(8),
} as unknown as Assets
const card = () => {
  const said: { layer: number; mips: boolean; data: Uint8Array; to: THREE.Texture }[] = [],
    rooms: THREE.Texture[] = [],
    seen = new Set<THREE.Texture>(),
    left = new Set<THREE.Texture>()
  return {
    said,
    rooms,
    left,
    initTexture(t: THREE.Texture) {
      rooms.push(t)
      const im = t.image as Partial<Fake>
      if (im.closed) throw new Error('sent after it was closed')
    },
    copyTextureToTexture(from: THREE.Texture, to: THREE.Texture, _r: unknown, at: THREE.Vector3) {
      if (seen.has(from)) throw new Error('the card may still have what was in it before')
      seen.add(from)
      left.add(from)
      from.addEventListener('dispose', () => left.delete(from))
      said.push({ layer: at.z, mips: to.generateMipmaps, data: (from.image as { data: Uint8Array }).data.slice(), to })
    },
  }
}

describe('pictures on the graphics card', () => {
  it('sends a set layer by layer, and keeps nothing unpacked', async () => {
    const c = card(),
      s = await layers(assets, c as never, 'surfaces', 6, 4, 2)
    expect(open).toEqual([])
    expect(c.left.size).toBe(0)
    expect(s.color.image.data).toBe(null)
    expect(s.shape.image.data).toBe(null)
    // Six layers of each, and the small levels are made once, after the last.
    for (const t of [s.color, s.shape]) {
      const mine = c.said.filter(o => o.to === t)
      expect(mine.map(o => o.layer)).toEqual([0, 1, 2, 3, 4, 5])
      expect(mine.map(o => o.mips)).toEqual([false, false, false, false, false, true])
      expect(t.generateMipmaps).toBe(true)
    }
    expect(s.color.image.width).toBe(4)
    expect(s.shape.image.width).toBe(2)
    // Never more at a time than the colour and the small one beside it.
    const bytes = (f: { width: number; height: number }) => f.width * f.height * 4
    expect(most).toBe(bytes(FILES.color!) + bytes(FILES.arm!))
  })
  it('puts every channel where the shader reads it, and the lowest row first', async () => {
    const c = card(),
      s = await layers(assets, c as never, 'surfaces', 6, 4, 2),
      of = (t: THREE.Texture, layer: number) => [...c.said.find(o => o.to === t && o.layer === layer)!.data]
    expect(of(s.color, 5).slice(0, 4)).toEqual([25, 120, 3, 15]) // colour, colour, the last row of the picture, occlusion
    expect(of(s.color, 5).slice(-4)).toEqual([25, 120, 0, 15])
    expect(of(s.shape, 2).slice(0, 4)).toEqual([30 + 2, 30 + 2 + 8, 10 + 100, 1]) // along, across from the lower half, roughness, metal
  })
  it('does it all once more when the card was lost', async () => {
    const c = card(),
      s = await layers(assets, c as never, 'surfaces', 6, 4, 2),
      v = s.color.version
    c.said.length = 0
    await s.fill()
    expect(c.said.length).toBe(12)
    expect(s.color.version).toBeGreaterThan(v)
    expect(open).toEqual([])
  })
  it('sends one picture and closes it', async () => {
    let asked: unknown
    global.createImageBitmap = async (_b: Blob, o: unknown) => {
      asked = o
      return bitmap(1, 4, 4)
    }
    const c = card(),
      s = await picture(assets, c as never, 'world/sky.jpg', t => {
        t.anisotropy = 8
      })
    expect(asked).toEqual({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
    expect(c.rooms).toEqual([s.texture])
    expect(open).toEqual([])
    expect(s.texture.anisotropy).toBe(8)
    expect(s.texture.flipY).toBe(false) // or it might be turned over twice
    await s.fill()
    expect(c.rooms.length).toBe(2)
    expect(open).toEqual([])
  })
  it('lets the newest win when the card goes twice', async () => {
    const waiting: (() => void)[] = []
    global.createImageBitmap = () => new Promise(r => waiting.push(() => r(bitmap(1, 4, 4))))
    const settle = () => new Promise(r => setTimeout(r)),
      c = card(),
      first = picture(assets, c as never, 'a', () => {})
    await settle()
    waiting.pop()!()
    const s = await first
    const one = s.fill(),
      two = s.fill()
    await settle()
    waiting.pop()!()
    await two
    waiting.pop()!()
    await one
    expect(c.rooms.length).toBe(2)
    expect(open).toEqual([])
  })
  it('takes one after the other, and goes on after a failure', async () => {
    const next = line(),
      said: string[] = [],
      slow = (s: string) => async () => {
        said.push(s + ' begins')
        await new Promise(r => setTimeout(r, 1))
        said.push(s + ' ends')
      }
    const bad = next(async () => {
      throw new Error('no')
    })
    const all = [next(slow('a')), next(slow('b'))]
    await expect(bad).rejects.toThrow('no')
    await Promise.all(all)
    expect(said).toEqual(['a begins', 'a ends', 'b begins', 'b ends'])
  })
})
