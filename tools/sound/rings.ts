// What an overhaul does to the sound of a gun: node tools/sound/rings.ts. Each of them without rings and with one to three, the same burst
// in all four rooms: how loud, how high it peaks, what is left .75 s after the first shot, and the weight from low to high, as an ear weighs it.
// The scenes fire by themselves; all that the sound reads from the slot is which gun it is and its level.
import type { lab as Lab } from '../../dev/sound.ts'
import type { Weapons } from '../../src/contract.ts'
import { openDesk } from './browser.ts'
import { average, loudest, truePeak, weigh } from '../../src/sound/measure.ts'
import { Bands } from './bands.ts'
import { floats } from './wav.ts'
declare const lab: typeof Lab,
  pack: (x: Float32Array) => string,
  window: Window & typeof globalThis & { pack: typeof pack }
const { page, errors, close } = await openDesk(),
  dB = (v: number) => 10 * Math.log10(v + 1e-20)
await page.evaluate(() => {
  window.pack = x => {
    const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength)
    let s = ''
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
    return btoa(s)
  }
})
const run = async (name: string, id: string, level: number, sec: number) => {
  const m = await page.evaluate(
    async ([name, id, level, sec]) => {
      const m = await lab.render(name, {
        seconds: sec,
        only: s => {
          s.ctx.weapons.slots = [{ id, level }] as Weapons['slots']
          s.ctx.weapons.active = 0
          if (name === 'worst') {
            s.ctx.weapons.slots = ['lmg', 'smg', 'carbine'].map(id => ({ id, level })) as Weapons['slots']
            Object.defineProperty(s.ctx.weapons, 'active', { get: () => (s.ctx.now < 7 ? 0 : s.ctx.now < 13 ? 1 : 2) })
          }
        },
      })
      return { l: pack(m.left), r: pack(m.right) }
    },
    [name, id, level, sec] as const,
  )
  return [floats(m.l), floats(m.r)]
}
for (const id of ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare'])
  for (const level of [0, 1, 2, 3]) {
    const c = await run(`gun.${id}`, id, level, 6),
      ear = new Bands(
        weigh(
          c[0].map((v, i) => (v + c[1][i]) / 2),
          48000,
        ),
        48000,
      ),
      all = ear.range(20, 20000),
      e = [
        [20, 60],
        [60, 250],
        [250, 800],
        [800, 2000],
        [2000, 5000],
        [5000, 12000],
      ].map(([a, b]) => dB(ear.range(a, b) / all).toFixed(1)),
      at = Math.round(0.75 * 48000),
      late = c.map(x => x.subarray(at, at + 12000))
    console.log(
      id.padEnd(8),
      level,
      `average ${average(c, 48000).toFixed(1)}  loudest ${loudest(c, 48000, 0.4).toFixed(1)}  peak ${Math.max(...c.map(x => truePeak(x))).toFixed(1)}  after ${average(late, 48000).toFixed(1)}  | ${e.join(' ')}`,
    )
  }
for (const level of [0, 3]) {
  const c = await run('worst', 'lmg', level, 20)
  console.log(
    `the worst scene  ${level}  average ${average(c, 48000).toFixed(1)}  loudest ${loudest(c, 48000, 0.4).toFixed(1)}  peak ${Math.max(...c.map(x => truePeak(x))).toFixed(2)}`,
  )
}
await close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
