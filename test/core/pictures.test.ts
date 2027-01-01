import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createPictures } from '../../src/core/pictures.ts'

/** A picture as the browser unpacks it, and how many are open. */
let open = 0,
  most = 0,
  made = 0
beforeEach(() => {
  open = most = made = 0
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, blob: async () => ({ url }) }))
  vi.stubGlobal('createImageBitmap', async () => {
    made++
    most = Math.max(most, ++open)
    let here = true
    return {
      width: 8,
      height: 8,
      close() {
        if (here) {
          here = false
          open--
        }
      },
    }
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})
/** Like the one of three.js: it tells the texture when it is on the card, once for each version of it. */
function card() {
  const has = new Map<THREE.Texture, number>()
  return {
    sent: 0,
    wipe() {
      has.clear()
    },
    drop(t: THREE.Texture) {
      has.delete(t)
    },
    initTexture(t: THREE.Texture) {
      if (has.get(t) === t.version) return
      if (!t.image) throw new Error('nothing to send')
      has.set(t, t.version)
      this.sent++
      t.onUpdate?.(t)
    },
  }
}
/** What GLTFLoader does with the loader that the plugin put there. */
async function read(pictures: ReturnType<typeof createPictures>, urls: string[]) {
  const parser = { textureLoader: new THREE.ImageBitmapLoader() }
  pictures.plugin(parser as never)
  return Promise.all(
    urls.map(
      url =>
        new Promise<THREE.Texture>((yes, no) => {
          parser.textureLoader.load(
            url,
            picture => {
              const t = new THREE.Texture(picture as never)
              t.needsUpdate = true
              yes(t)
            },
            undefined,
            no,
          )
        }),
    ),
  )
}
const rest = () =>
  new Promise(r => {
    setTimeout(r, 5)
  })
const model = (...maps: THREE.Texture[]) => {
  const g = new THREE.Group()
  for (const map of maps) g.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map })))
  return g
}

it('lets go of a picture as soon as it is on the card', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    [a, b] = await read(pictures, ['a', 'b'])
  pictures.watch(model(a!, b!))
  expect(open).toBe(2)
  gpu.initTexture(a!)
  expect(open).toBe(1)
  expect(a!.image).toBeNull()
  gpu.initTexture(b!)
  expect(open).toBe(0)
  gpu.initTexture(a!)
  expect(gpu.sent).toBe(2) // and it isn't asked for again
})
it('keeps a picture that two textures share until both are on the card', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    [a] = await read(pictures, ['a']),
    b = a!.clone()
  pictures.watch(model(a!, b))
  gpu.initTexture(a!)
  expect(open).toBe(1)
  gpu.initTexture(b)
  expect(open).toBe(0)
})
it('has all of them on the card again after it was lost, one after the other', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    list = await read(pictures, ['a', 'b', 'c'])
  pictures.watch(model(...list))
  for (const t of list) gpu.initTexture(t)
  gpu.wipe()
  open = most = made = 0
  await pictures.again()
  expect(gpu.sent).toBe(6)
  expect([made, most, open]).toEqual([3, 1, 0])
})
it('leaves it to the newer one when the card is lost once more in between', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    list = await read(pictures, ['a', 'b', 'c'])
  pictures.watch(model(...list))
  for (const t of list) gpu.initTexture(t)
  gpu.wipe()
  gpu.sent = open = 0
  await Promise.all([pictures.again(), pictures.again()])
  expect(gpu.sent).toBe(3)
  expect(open).toBe(0)
})
it('has the picture again for who took the texture off the card, and lets go of it once more when it is back there', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    [a] = await read(pictures, ['a'])
  pictures.watch(model(a!))
  a!.addEventListener('dispose', () => {
    gpu.drop(a!)
  })
  gpu.initTexture(a!)
  expect(open).toBe(0)
  a!.dispose()
  await rest()
  expect(open).toBe(1)
  gpu.initTexture(a!)
  expect([gpu.sent, open]).toEqual([2, 0])
})
it('says when whoever took textures off the card can draw with them again', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    some = await read(pictures, ['a', 'b', 'c'])
  for (const t of some) {
    pictures.watch(model(t))
    gpu.initTexture(t)
  }
  await pictures.ready()
  expect(some.every(t => t.image === null)).toBe(true) // nobody wants them, so there is nothing to wait for
  for (const t of some) t.dispose()
  await pictures.ready()
  expect(some.every(t => t.image !== null)).toBe(true)
})
it('tries again until it has it when a picture does not unpack for somebody who needs it once more', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    [a] = await read(pictures, ['a']),
    good = createImageBitmap
  pictures.watch(model(a!))
  gpu.initTexture(a!)
  vi.stubGlobal('createImageBitmap', async () => {
    throw new Error('no memory')
  })
  a!.dispose()
  await rest()
  expect(a!.image).toBeNull()
  vi.stubGlobal('createImageBitmap', good)
  await new Promise(r => {
    setTimeout(r, 1100)
  })
  expect(a!.image).not.toBeNull()
})
it('does not put back on the card what somebody took off it before the card was lost', async () => {
  const gpu = card(),
    pictures = createPictures(gpu as never),
    [a, b] = await read(pictures, ['a', 'b'])
  pictures.watch(model(a!, b!))
  for (const t of [a!, b!]) gpu.initTexture(t)
  a!.dispose()
  await rest()
  gpu.wipe()
  gpu.sent = 0
  await pictures.again()
  expect(gpu.sent).toBe(1)
  expect(open).toBe(1) // the one of a, for later
  gpu.initTexture(a!)
  expect(open).toBe(0)
})
it('says so when a picture cannot be read', async () => {
  vi.stubGlobal('createImageBitmap', async () => {
    throw new Error('broken')
  })
  await expect(read(createPictures(card() as never), ['a'])).rejects.toThrow('broken')
  vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }))
  await expect(read(createPictures(card() as never), ['a'])).rejects.toThrow('404')
})
