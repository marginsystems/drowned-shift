import * as THREE from 'three'

export const SHEET = { size: 512, edge: 16, layers: 4 }

export const FINE = { near: 2.5, far: 5 }

export function slopes(rgba: ArrayLike<number>, { size, edge, layers } = SHEET): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size * layers * 4),
    wrap = size - 1
  for (let l = 0, o = 0; l < layers; l++) {
    const top = l * (size + edge * 2) + edge,
      at = (x: number, y: number) => rgba[((top + (y & wrap)) * size + (x & wrap)) * 4]
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++, o += 4) {
        out[o] = 128 + Math.max(-127, Math.min(127, at(x + 1, y) - at(x - 1, y)))
        out[o + 1] = 128 + Math.max(-127, Math.min(127, at(x, y + 1) - at(x, y - 1)))
        out[o + 2] = at(x, y)
        out[o + 3] = 255
      }
  }
  return out
}

export async function readSheet(data: ArrayBuffer): Promise<THREE.DataArrayTexture> {
  const { size, edge, layers } = SHEET,
    picture = await createImageBitmap(new Blob([data])),
    high = (size + edge * 2) * layers
  if (picture.width !== size || picture.height !== high)
    throw new Error(`the fine surface is ${picture.width} x ${picture.height}`)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = high
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(picture, 0, 0)
  picture.close()
  return sheet(slopes(c.getImageData(0, 0, size, high).data), size, layers)
}

export function sheet(data: Uint8Array<ArrayBuffer>, size: number, layers: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(data, size, size, layers)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export const plainSheet = (): THREE.DataArrayTexture => sheet(new Uint8Array([128, 128, 128, 255]), 1, 1)

export const LAYERS = `
uniform highp sampler2DArray fineMap; uniform float fineOn, stiff;
/** Slope of one layer in the space of the bind pose, and its height. The steps across a pixel come from outside, for no branch may ask for them. */
vec4 fine(float layer, float tile, vec3 w, vec3 dx, vec3 dy) {
  vec3 p = vBind / tile; dx /= tile; dy /= tile; vec4 s = vec4(0.0);
  if (w.x > 0.02) { vec3 t = textureGrad(fineMap, vec3(p.zy, layer), dx.zy, dy.zy).xyz; s += w.x * vec4(0.0, t.y - 0.502, t.x - 0.502, t.z); }
  if (w.y > 0.02) { vec3 t = textureGrad(fineMap, vec3(p.xz, layer), dx.xz, dy.xz).xyz; s += w.y * vec4(t.x - 0.502, 0.0, t.y - 0.502, t.z); }
  if (w.z > 0.02) { vec3 t = textureGrad(fineMap, vec3(p.xy, layer), dx.xy, dy.xy).xyz; s += w.z * vec4(t.x - 0.502, t.y - 0.502, 0.0, t.z); }
  return s;
}
/** Tilts a normal by a slope that is known in the bind pose: how much higher the next pixel is follows from where on the body it lies. px and py: the steps
 *  across a pixel in the space of the camera. */
vec3 tilt(vec3 n, vec3 slope, vec3 dx, vec3 dy, vec3 px, vec3 py) {
  vec3 a = cross(py, n), b = cross(n, px); float det = dot(px, a); if (!gl_FrontFacing) det = -det;
  vec3 t = abs(det) * n - sign(det) * (dot(slope, dx) * a + dot(slope, dy) * b); float l = length(t); return l > 1e-12 ? t / l : n;
}
`
