// Takes the pictures of the rooms that everything shiny shows: public/world/rooms.webp and rooms-soft.webp. See src/world/rooms.ts.
// node tools/world/rooms.mjs [--out public/world] [--face 1024] [--quality 0.8]   after every bake, and when VIEWS in layout.ts changes. A quarter of an hour without a graphics card.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from '../browser.mjs'
import { stamp } from './stamp.mjs'

const arg = (name, or) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : or }
const out = arg('out', 'public/world'), server = await createServer({ server: { port: Number(arg('port', '5231')), watch: null, hmr: false }, logLevel: 'error' }); await server.listen()
const browser = await launch(), page = await browser.newPage()
let bad = 0
page.on('pageerror', e => { bad++; console.log('ERROR', e.stack ?? e.message) }); page.on('console', m => console.log(m.text().slice(0, 600)))
try {
  await page.goto(server.resolvedUrls.local[0] + 'dev/world-rooms.html'); while (!bad && !await page.evaluate(() => document.body.dataset.ready === '1')) await new Promise(r => setTimeout(r, 500))
  if (bad) throw new Error('The page went wrong')
  page.setDefaultTimeout(0)
  const [sharp, soft] = await page.evaluate(([face, quality]) => take(face, quality), [Number(arg('face', '1024')), Number(arg('quality', '0.8'))])
  if (bad) throw new Error('The page went wrong, so nothing is written')
  mkdirSync(out, { recursive: true })
  const end = Number(arg('quality', '0.8')) > 1 ? 'png' : 'webp'
  for (const [name, data] of [['rooms.' + end, sharp], ['rooms-soft.' + end, soft]]) { const b = Buffer.from(data, 'base64'); writeFileSync(`${out}/${name}`, b); console.log(name, b.length) }
  if (out === 'public/world') writeFileSync('tools/world/rooms.json', JSON.stringify({ map: stamp() }) + '\n')
} finally { await browser.close(); await server.close() }
