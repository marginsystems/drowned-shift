import { beforeEach, describe, expect, it, vi } from 'vitest'
import { count } from '../../tools/limits.ts'

const FLAT = 0x0de1,
  CUBE = 0x8513,
  LAYERS = 0x8c1a,
  DEEP = 0x806f,
  RGBA8 = 0x8058,
  HALF = 0x881a,
  MB = 1048576
const batch = {
  multiDrawElementsWEBGL() {},
  multiDrawArraysWEBGL() {},
  multiDrawElementsInstancedWEBGL() {},
  multiDrawArraysInstancedWEBGL() {},
}
let gl: Record<string, (...a: unknown[]) => unknown>,
  look: { __card(): { pictures: number; unknown: string[] }; __drawn: { triangles: number; largest: number } }
beforeEach(() => {
  const names = [
    'bindTexture',
    'texStorage2D',
    'texStorage3D',
    'texImage2D',
    'texImage3D',
    'generateMipmap',
    'compressedTexImage2D',
    'compressedTexImage3D',
    'copyTexImage2D',
    'deleteTexture',
    'framebufferTexture2D',
    'framebufferTextureLayer',
    'drawArrays',
    'drawArraysInstanced',
    'drawElements',
    'drawElementsInstanced',
    'drawRangeElements',
  ]
  class Fake {}
  for (const n of names) (Fake.prototype as Record<string, unknown>)[n] = () => {}
  ;(Fake.prototype as Record<string, unknown>).getExtension = (n: string) =>
    n === 'WEBGL_multi_draw' ? { ...batch } : null
  const window = {}
  vi.stubGlobal('WebGL2RenderingContext', Fake)
  vi.stubGlobal('window', window)
  count()
  vi.unstubAllGlobals()
  gl = new Fake() as typeof gl
  look = window as typeof look
})
const whole = 4 / 3 // what a picture has with all its smaller levels

describe('the size of what is on the graphics card', () => {
  it('is the same whichever way a picture gets there', () => {
    const image = { width: 1024, height: 1024 },
      ways: (() => void)[] = [
        () => gl.texStorage2D!(FLAT, 11, RGBA8, 1024, 1024),
        () => {
          gl.texStorage2D!(FLAT, 11, RGBA8, 1024, 1024)
          gl.generateMipmap!(FLAT)
        },
        () => {
          gl.texImage2D!(FLAT, 0, RGBA8, 1024, 1024, 0, 0, 0, null)
          gl.generateMipmap!(FLAT)
        },
        () => {
          gl.texImage2D!(FLAT, 0, RGBA8, 0, 0, image)
          gl.generateMipmap!(FLAT)
        },
        () => {
          for (let i = 0; i < 11; i++) gl.texImage2D!(FLAT, i, RGBA8, 0, 0, { width: 1024 >> i, height: 1024 >> i })
        },
      ]
    for (const [i, way] of ways.entries()) {
      const t = {}
      gl.bindTexture!(FLAT, t)
      way()
      expect(look.__card().pictures, `way ${i}`).toBeCloseTo(4 * whole, 3)
      gl.deleteTexture!(t)
      expect(look.__card().pictures).toBe(0)
    }
  })
  it('has the smaller levels only where there are some, all sides of a cube and all layers', () => {
    gl.bindTexture!(FLAT, {})
    gl.texImage2D!(FLAT, 0, RGBA8, 512, 512, 0, 0, 0, null)
    gl.texImage2D!(FLAT, 0, HALF, 512, 512, 0, 0, 0, null)
    expect(look.__card().pictures).toBe(2) // the second time in the place of the first
    gl.bindTexture!(CUBE, {})
    for (let i = 0; i < 6; i++) gl.texImage2D!(0x8515 + i, 0, RGBA8, 0, 0, { width: 512, height: 512 })
    expect(look.__card().pictures).toBe(8)
    gl.bindTexture!(CUBE, {})
    gl.texStorage2D!(CUBE, 1, RGBA8, 512, 512)
    expect(look.__card().pictures).toBe(14)
    gl.bindTexture!(LAYERS, {})
    gl.texStorage3D!(LAYERS, 1, RGBA8, 512, 512, 10)
    gl.generateMipmap!(LAYERS)
    expect(look.__card().pictures).toBe(24)
    const deep = {}
    gl.bindTexture!(DEEP, deep)
    gl.texImage3D!(DEEP, 0, RGBA8, 1, 1, 8, 0, 0, 0, null)
    gl.generateMipmap!(DEEP)
    expect((look.__card().pictures - 24) * MB).toBe(4 * (8 + 4 + 2 + 1)) // the depth gets smaller too
  })
  it('leaves out what is drawn into, and says what it does not know', () => {
    const [a, b] = [{}, {}]
    for (const t of [a, b]) {
      gl.bindTexture!(FLAT, t)
      gl.texStorage2D!(FLAT, 1, RGBA8, 512, 512)
    }
    gl.framebufferTexture2D!(0, 0, FLAT, a, 0)
    expect(look.__card().pictures).toBe(1)
    gl.framebufferTextureLayer!(0, 0x8ce0, b, 0, 3)
    expect(look.__card()).toEqual({ pictures: 0, unknown: [] })
    gl.bindTexture!(FLAT, {})
    gl.texStorage2D!(FLAT, 1, 0x1234, (8 * MB) / 1024, 1)
    look.__card()
    gl.compressedTexImage2D!(FLAT)
    expect(look.__card().unknown.sort()).toEqual(['0x1234', 'compressedTexImage2D'])
  })
})
it('counts every triangle, one copy of what is drawn many times for a piece, and a batch as a whole', () => {
  const T = 4,
    had = () => {
      const { triangles, largest } = look.__drawn
      look.__drawn.triangles = look.__drawn.largest = 0
      return [triangles, largest]
    }
  gl.drawElementsInstanced!(T, 300, 0, 0, 5000)
  expect(had()).toEqual([500000, 100])
  gl.drawArraysInstanced!(T, 0, 30, 7)
  expect(had()).toEqual([70, 10])
  gl.drawElements!(T, 900, 0, 0)
  gl.drawArrays!(T, 0, 600)
  gl.drawArrays!(1, 0, 60000)
  gl.drawArrays!(5, 0, 4)
  expect(had()).toEqual([502, 300]) // lines have none, a strip of 4 points has two
  const e = gl.getExtension!('WEBGL_multi_draw') as Record<keyof typeof batch, (...a: unknown[]) => void>
  e.multiDrawElementsWEBGL(T, new Int32Array([999, 300, 600]), 1, 0, null, 0, 2)
  expect(had()).toEqual([300, 300])
  e.multiDrawArraysWEBGL(T, null, 0, [300, 300], 0, 2)
  expect(had()).toEqual([200, 200])
  e.multiDrawElementsInstancedWEBGL(T, [300, 600], 0, 0, null, 0, [9, 2, 3], 1, 2)
  expect(had()).toEqual([800, 300])
  e.multiDrawArraysInstancedWEBGL(T, null, 0, [300, 600], 0, [2, 3], 0, 2)
  expect(had()).toEqual([800, 300])
})
