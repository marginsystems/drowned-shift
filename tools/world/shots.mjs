// Pictures of the map from the player's eye, with what each one costs. node tools/world/shots.mjs [out folder] [--quality low] [--only name] [--tide 0..1]
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const arg = (name, or) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : or }
const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'shots'
const quality = arg('quality', 'high'), tide = arg('tide', '0'), only = arg('only', ''), size = arg('size', '1440x900').split('x').map(Number)
// x, y (eye), z, yaw, pitch
export const VIEWS = {
  'packing-start': [-11, 1.65, -1.2, 0, 0], 'packing-windows': [-6, 1.65, -9.5, 0.55, 0], 'packing-back': [-20.5, 1.65, -15, -2.2, -0.05], 'packing-dock-door': [-10, 1.65, -6, -1.75, 0],
  'cold-door': [-17.2, 1.65, 2.4, 3.14, -0.02], 'cold-aisle': [-13.1, 1.65, 16.2, 0.15, 0], 'cold-window': [-6, 1.65, 9.7, 1.57, 0],
  'boiler-door': [-2.8, 1.65, 13, -1.4, 0.02], 'boiler-fire': [18.5, 1.65, 15.5, 1.35, 0], 'boiler-gantry': [20, 4.85, 9.1, 1.57, -0.12], 'boiler-nook': [4, 1.65, 7, 1.0, 0],
  'slipway-landing': [4, 4.85, 4, -0.75, -0.2], 'slipway-slip': [10, 1.65, -2, 0, -0.03], 'slipway-dock': [21, 1.65, -13, 2.6, 0], 'slipway-boat': [14.6, 1.65, 1.5, -0.5, 0],
}
// CHROME=/path picks the browser, else an installed Chrome or Chromium.
const at = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p))
const server = await createServer({ server: { port: 5230 }, logLevel: 'warn' }); await server.listen()
let browser
mkdirSync(out, { recursive: true })
try {
  browser = await chromium.launch({ ...(at ? { executablePath: at } : { channel: 'chrome' }), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  // Several pages share the views: loading is quick, drawing without a graphics card is not.
  const todo = Object.entries(VIEWS).filter(([name]) => !only || only.split(',').some(o => name.includes(o))), pages = Math.min(Number(arg('pages', '3')), todo.length)
  await Promise.all(Array.from({ length: pages }, async () => {
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } })
    page.on('pageerror', e => console.log('ERROR', e.message)); page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/ReadPixels|favicon/.test(m.text())) console.log(m.type(), m.text().slice(0, 600)) })
    await page.goto(`${server.resolvedUrls.local[0]}dev/world.html?hud=0&open=${arg('open', '1')}&tide=${tide}&quality=${quality}&at=0,1,0`)
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 300000 })
    for (let next; (next = todo.shift());) {
      const [name, p] = next
      await page.evaluate(p => window.pose(...p), p); await page.waitForTimeout(Number(arg('wait', '700')))
      await page.screenshot({ path: `${out}/${name}${quality === 'low' ? '-low' : ''}.png`, timeout: 120000 })
      console.log(name.padEnd(18), JSON.stringify(await page.evaluate(() => window.info())))
    }
  }))
} finally { await browser?.close(); await server.close() }
