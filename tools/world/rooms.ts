// Takes the pictures of the rooms that everything shiny shows: public/world/rooms-soft.webp. See src/world/rooms.ts.
// They are stored with loss, unlike the light maps: without it they take many times as much. A wall is lit by the light maps; these are seen only in what shines, over its own colour.
// node tools/world/rooms.ts [--out public/world] [--face 1024] [--quality 0.8]   after every bake, and when VIEWS in layout.ts changes. Two minutes without a graphics card.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import type { Browser } from 'playwright-core'
import { createServer } from 'vite'
import { launch } from '../browser.ts'
import { stamp } from './stamp.ts'

/** Of dev/world-rooms.ts, in the page. */
declare const take: (face: number, quality: number) => Promise<string>
const arg = (name: string, or: string) => {
  const i = process.argv.indexOf('--' + name)
  return i > 0 ? process.argv[i + 1] : or
}
const out = arg('out', 'public/world'),
  quality = Number(arg('quality', '0.8')),
  end = quality > 1 ? 'png' : 'webp'
mkdirSync(out, { recursive: true })
const shipped = realpathSync(out) === realpathSync('public/world') // however it is written, and through a link too
if (end === 'png' && shipped)
  throw new Error(
    'The game reads WebP. Without loss (--quality above 1) the pictures are PNG and only for looking at: give another folder with --out',
  )
const server = await createServer({
  server: { port: Number(arg('port', '5231')), watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
let bad = 0,
  browser: Browser | undefined
try {
  browser = await launch()
  const page = await browser.newPage()
  page.on('pageerror', e => {
    bad++
    console.log('ERROR', e.stack ?? e.message)
  })
  page.on('console', m => {
    if (m.type() === 'error') bad++
    console.log(m.text().slice(0, 600))
  }) // a shader that does not build says so there and throws nothing
  await page.goto(server.resolvedUrls!.local[0] + 'dev/world-rooms.html')
  while (!bad && !(await page.evaluate(() => document.body.dataset.ready === '1')))
    await new Promise(r => setTimeout(r, 500))
  if (bad) throw new Error('The page went wrong')
  page.setDefaultTimeout(0)
  const soft = await page.evaluate(([face, quality]) => take(face, quality), [Number(arg('face', '1024')), quality])
  if (bad) throw new Error('The page went wrong, so nothing is written')
  const name = 'rooms-soft.' + end,
    b = Buffer.from(soft, 'base64')
  writeFileSync(`${out}/${name}`, b)
  console.log(name, b.length)
  if (shipped) writeFileSync('tools/world/rooms.json', JSON.stringify({ map: stamp() }) + '\n')
} finally {
  await browser?.close()
  await server.close()
}
