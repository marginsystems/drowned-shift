// Pictures of a weapon in the hand from dev/player.html, at 1440 x 900: node tools/weapons/look.mjs <out folder> [weapon ...]
// CHROME=/path picks the browser. Each one at the hip, aimed, on the frame of a shot, in the middle of a reload, and sprinting.
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const [out = 'shots', ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5212 }, logLevel: 'warn' }); await server.listen()
const at = process.env.CHROME ?? ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p))
const browser = await chromium.launch({ ...(at ? { executablePath: at } : { channel: 'chrome' }), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const bad = []
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text()) })
  await page.goto('http://localhost:5212/dev/player.html?hold'); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  const guns = only.length ? only : await page.evaluate(() => Object.keys(window.dev.ctx.weapons.stats))
  const shot = name => page.screenshot({ path: `${out}/${name}.png` })
  for (const id of guns) {
    const go = (fn, arg) => page.evaluate(fn, arg)
    await go(id => { const { dev } = window; dev.keys.clear(); dev.ctx.player.reset(); dev.ctx.weapons.reset(); dev.ctx.weapons.give(id); dev.run(150) }, id)
    await shot(`${id}-1-hip`)
    await go(() => { const { dev } = window; dev.keys.press('aim'); dev.run(60) }); await shot(`${id}-2-aim`)
    await go(() => { const { dev } = window; dev.keys.press('fire'); dev.advance(1 / 60) }); await shot(`${id}-3-aim-fire`)
    await go(() => { const { dev } = window; dev.keys.clear(); dev.run(90); dev.keys.press('fire'); dev.advance(1 / 60) }); await shot(`${id}-4-hip-fire`)
    await go(() => { const { dev } = window; dev.run(3) }); await shot(`${id}-5-kick`)
    await go(() => { const { dev } = window; dev.keys.clear(); dev.run(60); dev.keys.tap('reload') })
    for (const [i, part] of [0.2, 0.45, 0.7].entries()) { await go(part => { const { dev } = window, w = dev.ctx.weapons; for (let i = 0; i < 600 && w.reloading < part; i++) dev.advance(1 / 60, false); dev.run(1) }, part); await shot(`${id}-6-reload-${i + 1}`) }
    await go(() => { const { dev } = window; dev.run(400); dev.keys.press('sprint'); dev.keys.input.move.y = 1; dev.run(40) }); await shot(`${id}-7-sprint`)
  }
  if (bad.length) throw new Error(bad.join('\n'))
  console.log('ok ', guns.join(' '))
} finally { await browser.close(); await server.close() }
