// Opens the built game in a real browser and fails on any error. Run `npm run build` first. CHROME=/path picks the browser.
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server = await preview({ preview: { port: 5211 }, logLevel: 'warn' })
const own = ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p) && !p.startsWith('/opt'))
const at = process.env.CHROME ?? own
const browser = await chromium.launch({ ...(at ? { executablePath: at } : { channel: 'chrome' }), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const bad = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url) })
  await page.goto(server.resolvedUrls.local[0]); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 120000 })
  await page.waitForTimeout(1000)
  if (bad.length) throw new Error(bad.join('\n'))
  console.log('ok  loads and reaches the menu')
} finally { await browser.close(); await server.close() }
