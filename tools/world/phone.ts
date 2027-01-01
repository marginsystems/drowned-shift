// Builds the half-size textures and Basis ETC1S KTX2 light maps loaded on coarse-pointer (touch) devices.
// Run: node tools/world/phone.ts (needs ffmpeg on PATH and ktx2-encoder resolvable or via KTX2_ENCODER).
import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const WORLD_IN = 'public/world',
  WORLD_OUT = 'public/world/phone'
const STATIONS_IN = 'public/stations',
  STATIONS_OUT = 'public/stations/phone'

mkdirSync(WORLD_OUT, { recursive: true })
mkdirSync(STATIONS_OUT, { recursive: true })

/** Exact power-of-two area downscale keeps every tile cell inside its own boundary with zero cross-cell bleed. */
function webp(src: string, dst: string, w: number, h: number, quality: number) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-i',
      src,
      '-vf',
      `scale=${w}:${h}:flags=area`,
      '-c:v',
      'libwebp',
      '-quality',
      String(quality),
      '-compression_level',
      '6',
      dst,
    ],
    { stdio: 'inherit' },
  )
  console.log(`${dst}: ${(statSync(dst).size / 1e3).toFixed(1)} KB`)
}

// World atlases (256/cell for surfaces, 128/cell for props) and half-size signs.
webp(join(WORLD_IN, 'surfaces-color.webp'), join(WORLD_OUT, 'surfaces-color.webp'), 1024, 1280, 54)
webp(join(WORLD_IN, 'surfaces-arm.webp'), join(WORLD_OUT, 'surfaces-arm.webp'), 1024, 1280, 64)
webp(join(WORLD_IN, 'surfaces-slope.webp'), join(WORLD_OUT, 'surfaces-slope.webp'), 1024, 2560, 54)
webp(join(WORLD_IN, 'props-color.webp'), join(WORLD_OUT, 'props-color.webp'), 512, 640, 58)
webp(join(WORLD_IN, 'props-arm.webp'), join(WORLD_OUT, 'props-arm.webp'), 512, 640, 64)
webp(join(WORLD_IN, 'props-slope.webp'), join(WORLD_OUT, 'props-slope.webp'), 512, 1280, 58)
webp(join(WORLD_IN, 'signs.webp'), join(WORLD_OUT, 'signs.webp'), 1024, 512, 62)

// Station surfaces at 512x512.
for (const name of ['wood', 'wood_b', 'paint', 'paint_b', 'steel', 'steel_b']) {
  webp(join(STATIONS_IN, `${name}.webp`), join(STATIONS_OUT, `${name}.webp`), 512, 512, 66)
}

// Light maps: 1024x1024 Basis ETC1S linear KTX2, Y-flipped to match Three.js UV origin (flipY=false on compressed textures).
const mod = process.env.KTX2_ENCODER || 'ktx2-encoder'
interface Encoder {
  encodeToKTX2(
    rgba: Uint8Array,
    o: {
      isUASTC: boolean
      qualityLevel: number
      compressionLevel: number
      generateMipmap: boolean
      isPerceptual: boolean
      isSetKTX2SRGBTransferFunc: boolean
      isYFlip: boolean
      imageDecoder(buf: Uint8Array): Promise<{ width: number; height: number; data: Uint8Array }>
    },
  ): Promise<Uint8Array>
}
const { encodeToKTX2 } = (await import(mod)) as Encoder
for (const name of ['light-moon', 'light-lamps', 'light-live']) {
  const rgba = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      join(WORLD_IN, `${name}.webp`),
      '-vf',
      'scale=1024:1024:flags=area',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1',
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  )
  const ktx = await encodeToKTX2(new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength), {
    isUASTC: false,
    qualityLevel: 128,
    compressionLevel: 3,
    generateMipmap: false,
    isPerceptual: false,
    isSetKTX2SRGBTransferFunc: false,
    isYFlip: true,
    imageDecoder: async buf => ({ width: 1024, height: 1024, data: buf }),
  })
  const dst = join(WORLD_OUT, `${name}.ktx2`)
  writeFileSync(dst, ktx)
  console.log(`${dst}: ${(ktx.byteLength / 1e3).toFixed(1)} KB`)
}
