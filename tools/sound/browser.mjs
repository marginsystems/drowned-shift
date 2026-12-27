// The sound desk (dev/sound.html) in a real browser, for the test and for render.mjs. CHROME=/path picks the browser.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
export async function openDesk() {
  let browser; const root = fileURLToPath(new URL('../..', import.meta.url)), server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, host: '127.0.0.1', watch: null }, optimizeDeps: { include: ['three'] } }), close = async () => { await browser?.close(); await server.close() }
  try {
    await server.listen()
    if (process.env.CHROME && !existsSync(process.env.CHROME)) throw new Error(`CHROME is ${process.env.CHROME}, and there is nothing there`)
    const at = process.env.CHROME ?? ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p) && !p.startsWith('/opt')) ?? (existsSync('/opt/pw-browsers/chromium') ? chromium.executablePath() : undefined)
    browser = await chromium.launch({ ...(at && existsSync(at) ? { executablePath: at } : existsSync('/opt/pw-browsers/chromium') ? {} : { channel: 'chrome' }), args: ['--mute-audio'] })
    const page = await browser.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/dev/sound.html`); await page.waitForFunction(() => !!window.lab)
    return { page, errors, browser, close }
  } catch (e) { await close(); throw e }
}
