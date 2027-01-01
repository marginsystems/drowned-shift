// They came out of the sea: water that runs down them close to the eye, and dark before a window.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { FILM, PALE, WAN, WATER } from '../../src/zombies/view.ts'

const view = readFileSync('src/zombies/view.ts', 'utf8'),
  index = readFileSync('src/zombies/index.ts', 'utf8')

/** The noise of the shader, in numbers: the same grains, blended the same way. Gives its slope and its height. */
function rise(p: number[], grain: (x: number, y: number, z: number) => number) {
  const i = p.map(Math.floor),
    f = p.map((v, k) => v - i[k]),
    u = f.map(t => t * t * (3 - 2 * t)),
    d = f.map(t => 6 * t * (1 - t)),
    at = (x: number, y: number, z: number) => grain(i[0] + x, i[1] + y, i[2] + z)
  const a = at(0, 0, 0),
    b = at(1, 0, 0),
    c = at(0, 1, 0),
    e = at(1, 1, 0),
    g = at(0, 0, 1),
    h = at(1, 0, 1),
    k = at(0, 1, 1),
    l = at(1, 1, 1),
    kx = b - a,
    ky = c - a,
    kz = g - a,
    xy = a - b - c + e,
    yz = a - c - g + k,
    zx = a - b - g + h,
    all = -a + b + c - e + g - h - k + l
  return [
    d[0] * (kx + xy * u[1] + zx * u[2] + all * u[1] * u[2]),
    d[1] * (ky + yz * u[2] + xy * u[0] + all * u[2] * u[0]),
    d[2] * (kz + zx * u[0] + yz * u[1] + all * u[0] * u[1]),
    a +
      kx * u[0] +
      ky * u[1] +
      kz * u[2] +
      xy * u[0] * u[1] +
      yz * u[1] * u[2] +
      zx * u[2] * u[0] +
      all * u[0] * u[1] * u[2],
  ]
}

describe('the film of water', () => {
  it('knows its own slope: what the shader works out in one go is what one gets from two heights side by side', () => {
    const text = WATER.replace(/\s+/g, ' ')
    for (const part of [
      'kx + xy * u.y + zx * u.z + all_ * u.y * u.z',
      'ky + yz * u.z + xy * u.x + all_ * u.z * u.x',
      'kz + zx * u.x + yz * u.y + all_ * u.x * u.y',
      'xy = a - b - c + e',
      'yz = a - c - g + k',
      'zx = a - b - g + h',
      'all_ = -a + b + c - e + g - h - k + l',
    ])
      expect(text).toContain(part) // the sums below
    const grain = (x: number, y: number, z: number) => {
      const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
      return s - Math.floor(s)
    }
    for (let n = 0; n < 200; n++) {
      const p = [n * 0.137 - 9, n * 0.291 + 3, n * 0.073 - 4],
        r = rise(p, grain)
      for (let k = 0; k < 3; k++) {
        const q = p.slice(),
          o = p.slice()
        q[k] += 1e-5
        o[k] -= 1e-5
        if (Math.floor(q[k]) !== Math.floor(o[k])) continue
        expect((rise(q, grain)[3] - rise(o, grain)[3]) / 2e-5).toBeCloseTo(r[k], 4)
      }
    }
  })

  it('is only there close to the eye, on what stands upright, and never on eyes, teeth, hair or weed', () => {
    const line = view.split('\n').filter(l => l.includes('film = water('))
    expect(line).toHaveLength(1)
    expect(line[0]).toMatch(/if \(wade > 0\.0 && \(vPiece < 4\.5 \|\| vPiece > 6\.5\)\)/)
    expect(view).toContain('float wade = max(vOne.x - floor(vOne.x + 0.5), 0.0) * 2.5;')
    expect(line[0]).toContain('vFace.y')
    expect(view).toMatch(/if \(close > 0\.0 && eye < 0\.5\) \{\n/)
    expect(view).toMatch(/close \*= .*\(1\.0 - tooth\)/)
    expect(line[0]).toContain('close * wade * min(1.0, 1.4 * vOne.w)') // the drier one is, the less
    expect(FILM.thin).toBeLessThan(FILM.wide)
    expect(FILM.wide).toBeLessThan(0.01) // in metres: a thread of water, not a hose
  })

  it('runs in the time of the game, and evenly between two steps when that time is slow', () => {
    expect(WATER).not.toMatch(/uniform|time/i)
    expect(view).toContain('water(vBind, vOne.z, pixel)')
    expect(index).toContain('ctx.now - (1 - alpha) * STEP')
    expect(index).not.toMatch(/performance|Date\./)
    const at = (now: number, alpha: number) => now - (1 - alpha) * STEP
    expect(at(1, 1)).toBeCloseTo(at(1 + STEP, 0), 12) // the end of one step is the beginning of the next
  })

  it('no names of the shader are taken twice, and brackets close', () => {
    for (const [open, close] of ['{}', '()', '[]']) expect(WATER.split(open).length).toBe(WATER.split(close).length)
    const mine = [...WATER.matchAll(/^(?:float|vec[234]) (\w+)\(/gm)].map(m => m[1]),
      three = THREE.ShaderLib.standard.fragmentShader + Object.values(THREE.ShaderChunk).join('\n')
    expect(mine).toEqual(expect.arrayContaining(['rise', 'runnel', 'water']))
    for (const name of mine) expect(three).not.toMatch(new RegExp(`(float|vec[234]) ${name}\\(`))
  })
})

it('before a window the outline comes first: less of the light of the room on the front, but the eyes, the wet edge and a shot stay as bright as they were', () => {
  expect(PALE.window).toBeGreaterThan(0.4)
  expect(PALE.window).toBeLessThan(0.8)
  const line = WAN.split('\n').find(l => l.includes('float before'))!
  expect(line).toContain('clamp(-vOne.y, 0.0, 1.0)')
  expect(WAN).not.toContain('totalEmissive')
  expect(line).toMatch(
    /lamp = \(reflectedLight\.directDiffuse \+ reflectedLight\.indirectDiffuse \* \(1\.0 - [\d.]+ \* before \* \(1\.0 - eye\)\)\)/,
  ) // the flash of a gun is direct light, and none of it is taken
})

it('however bright the lamp and wherever one stands, no light is taken off that is not there', () => {
  expect(WAN).not.toMatch(/outgoingLight -=/)
  expect(WAN).toContain(', wan) * calm - found)') // all of it in one place, as below
  const lights = [
    [0, 0, 0],
    [0.01, 0.006, 0.002],
    [1, 0.7, 0.3],
    [30, 18, 6],
    [400, 260, 90],
    [2, 3, 5],
  ]
  for (const direct of lights)
    for (const room of lights)
      for (const before of [0, 0.5, 1])
        for (const skin of [0, 1]) {
          const lamp = direct.map((d, k) => d + room[k] * (1 - PALE.window * before)),
            much = lamp[0] * 0.3 + lamp[1] * 0.6 + lamp[2] * 0.1,
            calm = skin ? 1 / (1 + PALE.tame * much) : 1,
            wan = PALE.much * skin
          for (let k = 0; k < 3; k++) {
            const out = (lamp[k] * (1 - wan) + much * PALE.tint[k] * wan) * calm
            expect(out).toBeGreaterThanOrEqual(0)
            if (!skin) {
              expect(out).toBeGreaterThanOrEqual(direct[k])
              if (!before) expect(out).toBeCloseTo(direct[k] + room[k], 9)
            }
          } // and cloth in the hall is as it was lit
        }
})

it('a bright light is held back on skin whatever its colour, a dim one is not, and cold light keeps its colour', () => {
  const calm = WAN.split('\n').find(l => l.includes('float calm'))!
  expect(calm).toContain('mix(1.0, 1.0 / (1.0 + ' + PALE.tame + ' * much), skin)')
  expect(calm.split('//')[0]).not.toMatch(/warm|wan/)
  expect(1 / (1 + PALE.tame * 0.1)).toBeGreaterThan(0.98)
  expect(1 / (1 + PALE.tame * 4)).toBeLessThan(0.65)
  expect(WAN).toContain('float warm = smoothstep(0.0, 0.5, (lamp.r - lamp.b) / max(lamp.r, 1e-4))') // 0 where there is no more red than blue, and then nothing of the colour is exchanged
})

it('a runnel shines only with light that is there: that of the room, and the storm as far as it lies on them', () => {
  const line = WAN.split('\n').filter(l => l.includes('outgoingLight += film.w'))
  expect(line).toHaveLength(1)
  const [room, sea] = line[0].slice(line[0].indexOf('(line.x')).split('+ line.y')
  expect(room).toContain('* mix(lamp,')
  expect(sea).toMatch(/^ \* storm \* min\(1\.0, 8\.0 \* dot\(found, /)
  expect(view).toContain('float storm = vOne.y < 0.0 ? max(0.45, -vOne.y) : 0.45 * (1.0 - vOne.y);') // and it goes as they dissolve
})

it('the noise of a compressed map is no eye: an eye glows, and all of them did a little, in patches', () => {
  const [, from, to] = /float eye = smoothstep\(([\d.]+), ([\d.]+), texelRoughness\.b\)/.exec(view)!.map(Number)
  expect(from).toBeGreaterThan(0.41)
  expect(to).toBeLessThan(0.95)
  expect(from).toBeLessThan(to) // thin flesh goes up to 0.4, an eye is 1
})
