// Pictures that live on the graphics card and nowhere else. A picture is a megabyte as a file and up to eighty when it is unpacked, so one after the
// other is unpacked, sent and thrown away. The packed file stays: when the card was lost, fill() does the same once more.
import * as THREE from 'three'
import type { Assets } from '../contract.ts'

type Todo<T> = () => Promise<T>
/** One at a time, in the order they came. A file that fails does not hold up the next one. */
export function line(): <T>(job: Todo<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve()
  return <T>(job: Todo<T>) => {
    const p = last.then(job, job)
    last = p
    return p
  }
}

/** The part of a renderer that sends. */
type Card = Pick<THREE.WebGLRenderer, 'initTexture' | 'copyTextureToTexture'>
export interface Sent<T> {
  texture: T
  fill(): Promise<void>
}

/** One picture for one texture. `like` says what kind of texture it is, before it is sent. `width`: how wide it is on the card, when that is not as wide as the file. */
export async function picture(
  assets: Assets,
  card: Card,
  path: string,
  like: (t: THREE.Texture) => void,
  width?: () => number,
): Promise<Sent<THREE.Texture>> {
  const texture = new THREE.Texture()
  texture.flipY = false
  like(texture) // it is turned over while it is unpacked: WebGL leaves an ImageBitmap as it is
  let turn = 0
  async function fill() {
    const mine = ++turn,
      w = width?.(),
      image = await createImageBitmap(new Blob([await assets.binary(path)]), {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        ...(w ? { resizeWidth: w, resizeQuality: 'high' as const } : {}),
      })
    try {
      if (mine !== turn) return // the graphics card went a second time, and a newer one is at it
      texture.image = image
      texture.needsUpdate = true
      card.initTexture(texture)
    } finally {
      image.close()
    }
  }
  await fill()
  return { texture, fill }
}

/** Cuts the three atlases of a set into two array textures: colour with occlusion, and slope with roughness and metal. `fine` is how wide a layer of the second one is. */
export async function layers(
  assets: Assets,
  card: Card,
  name: string,
  count: number,
  size: number,
  fine: number,
): Promise<{ color: THREE.DataArrayTexture; shape: THREE.DataArrayTexture; fill(): Promise<void> }> {
  const make = (w: number, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(null, w, w, count)
    t.format = THREE.RGBAFormat
    t.type = THREE.UnsignedByteType
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.source.dataReady = false // it gets its room on the card at once, and its layers one by one
    return t
  }
  const color = make(size, true),
    shape = make(fine, false)
  let turn = 0
  async function fill() {
    const mine = ++turn,
      open: ImageBitmap[] = []
    const get = async (k: string) => {
        const im = await assets.pixels(`world/${name}-${k}.webp`)
        open.push(im)
        return im
      },
      drop = (im: ImageBitmap) => {
        im.close()
        open.splice(open.indexOf(im), 1)
      }
    const canvas = document.createElement('canvas'),
      g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!
    /** Cell i of an atlas of four in a row, w wide. */
    const read = (im: ImageBitmap, i: number, w: number) => {
      const from = im.width / 4
      g.drawImage(im, (i % 4) * from, Math.floor(i / 4) * from, from, from, 0, 0, w, w)
      return g.getImageData(0, 0, w, w).data
    }
    /** Every layer of t, one after the other through the same few bytes. */
    const send = (t: THREE.DataArrayTexture, there: number, draw: (i: number, out: Uint8Array) => void) => {
      const w = t.image.width,
        out = new Uint8Array(w * w * 4),
        at = new THREE.Vector3(),
        last = Math.min(count, there) - 1
      canvas.width = canvas.height = w
      t.needsUpdate = true
      card.initTexture(t)
      // three.js takes the bytes of a texture that the card has never seen straight from memory. So each layer gets a new one, around the same bytes, and
      // that one never gets a place on the card. A later three.js might give it one: then it is let go of.
      for (let i = 0; i <= last; i++) {
        const layer = new THREE.DataTexture(out, w, w)
        draw(i, out)
        t.generateMipmaps = i === last
        card.copyTextureToTexture(layer, t, null, at.setZ(i))
        layer.dispose()
      }
    }
    try {
      const arm = await get('arm'),
        tint = await get('color')
      if (mine !== turn) return // the graphics card went a second time, and a newer one is at it
      const there = 4 * Math.round(tint.height / (tint.width / 4))
      send(color, there, (i, out) => {
        const c = read(tint, i, size),
          a = read(arm, i, size),
          row = size * 4
        for (let y = 0; y < size; y++)
          for (let from = y * row, to = (size - 1 - y) * row, end = from + row; from < end; from += 4, to += 4) {
            out[to] = c[from]!
            out[to + 1] = c[from + 1]!
            out[to + 2] = c[from + 2]!
            out[to + 3] = a[from]!
          } // the first row of a texture is the bottom one
      })
      drop(tint)
      const slope = await get('slope'),
        across = 4 * Math.round(slope.height / 2 / (slope.width / 4)) // the slopes across lie under those along
      if (mine !== turn) return
      send(shape, there, (i, out) => {
        const x = read(slope, i, fine),
          z = read(slope, i + across, fine),
          a = read(arm, i, fine),
          row = fine * 4
        for (let y = 0; y < fine; y++)
          for (let from = y * row, to = (fine - 1 - y) * row, end = from + row; from < end; from += 4, to += 4) {
            out[to] = x[from]!
            out[to + 1] = z[from]!
            out[to + 2] = a[from + 1]!
            out[to + 3] = a[from + 2]!
          }
      })
    } finally {
      for (const im of open) im.close()
      canvas.width = canvas.height = 0
    }
  }
  await fill()
  return { color, shape, fill }
}
