// Writes sounds to files so that they can be looked at, or listened to: node tools/sound/render.ts <folder> [name ...]
// A name is a scene of dev/sound.ts, a cue of src/sound/cues.ts, or the start of one with a star: "voice.*". Without a
// name: every scene. For each it writes a WAV, and for all of them one picture with waveform and spectrum.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { lab as Lab } from '../../dev/sound.ts'
import { openDesk } from './browser.ts'
import { floats, wav } from './wav.ts'
// In the page: the desk, and what this leaves there for itself.
interface Left {
  pack: (x: Float32Array) => string
  rows: { name: string; x: Float32Array; rate: number }[]
  long: number
}
declare const lab: typeof Lab, pack: Left['pack'], rows: Left['rows'], window: Window & typeof globalThis & Left
declare let long: number
const [folder, ...asked] = process.argv.slice(2)
if (!folder) {
  console.error('usage: node tools/sound/render.ts <folder> [name ...]')
  process.exit(1)
}
mkdirSync(folder, { recursive: true })
const { page, errors, close } = await openDesk()
try {
  await page.evaluate(() => {
    window.pack = x => {
      const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength)
      let s = ''
      for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
      return btoa(s)
    }
    window.rows = []
    window.long = 0
  })
  const all = await page.evaluate(() => ({
    scenes: Object.keys(lab.SCENES),
    cues: Object.fromEntries(Object.entries(lab.CUES).map(([k, c]) => [k, c.n])),
  }))
  // A name that means nothing is a mistake, not an empty job.
  const names = (asked.length ? asked : all.scenes).flatMap(a => {
    const found = a.endsWith('*')
      ? [...all.scenes, ...Object.keys(all.cues)].filter(n => n.startsWith(a.slice(0, -1)))
      : []
    return found.length ? found : [a]
  })
  const unknown = names.filter(n => !all.scenes.includes(n) && !(n in all.cues))
  if (unknown.length || !names.length)
    throw new Error(
      `no scene and no cue is called ${unknown.join(', ') || asked.join(', ')}. Scenes: ${all.scenes.join(', ')}`,
    )
  for (const name of names) {
    if (all.scenes.includes(name)) {
      const { left, right, ...m } = await page.evaluate(async name => {
        const { left, right, ...m } = await lab.render(name)
        rows.push({ name, x: left, rate: 48000 })
        long = Math.max(long, left.length / 48000)
        return { ...m, left: pack(left), right: pack(right) }
      }, name)
      writeFileSync(join(folder, name + '.wav'), wav([floats(left), floats(right)], 48000))
      console.log(
        name.padEnd(16),
        Object.entries(m)
          .map(([k, v]) => `${k} ${+v.toFixed(2)}`)
          .join('  '),
      )
    } else
      for (let i = 0; i < Math.min(all.cues[name], asked.length === 1 && !asked[0].endsWith('*') ? 9 : 2); i++) {
        const t = await page.evaluate(
          ([name, i]) => {
            const t = lab.take(name, i),
              x = t.channels.map(c => c.map(v => v * t.gain))
            rows.push({ name: `${name} ${i}`, x: x[0], rate: t.rate })
            long = Math.max(long, x[0].length / t.rate)
            return { rate: t.rate, x: x.map(pack) }
          },
          [name, i] as const,
        )
        writeFileSync(join(folder, `${name}.${i}.wav`), wav(t.x.map(floats), t.rate))
      }
  }
  const png = await page.evaluate(() => lab.sheet(rows, long))
  writeFileSync(join(folder, 'sheet.png'), Buffer.from(png.split(',')[1], 'base64'))
  console.log(`${names.length} written to ${folder}, with sheet.png`)
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await close()
}
