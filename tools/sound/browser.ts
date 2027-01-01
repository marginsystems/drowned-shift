// The sound desk (dev/sound.html) in a real browser, for the test and for render.ts. CHROME=/path picks the browser.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser } from 'playwright-core'
import { createServer } from 'vite'
import type { Ctx } from '../../src/contract.ts'
import type { Crowd } from '../../src/sound/crowd.ts'
import type { Desk } from '../../src/sound/index.ts'
import type { Mixer } from '../../src/sound/mixer.ts'
/** What the tools reach into once the sound of a game is on. */
export type Awake = Ctx & { sound: Desk & { mixer: Mixer; crowd: Crowd } }
export async function openDesk() {
  let browser: Browser | undefined
  const root = fileURLToPath(new URL('../..', import.meta.url)),
    server = await createServer({
      root,
      configFile: false,
      logLevel: 'error',
      server: { port: 0, host: '127.0.0.1', watch: null },
      optimizeDeps: { include: ['three'] },
    }),
    close = async () => {
      await browser?.close()
      await server.close()
    }
  try {
    await server.listen()
    if (process.env.CHROME && !existsSync(process.env.CHROME))
      throw new Error(`CHROME is ${process.env.CHROME}, and there is nothing there`)
    const at =
      process.env.CHROME ??
      ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(
        p => existsSync(p) && !p.startsWith('/opt'),
      ) ??
      (existsSync('/opt/pw-browsers/chromium') ? chromium.executablePath() : undefined)
    browser = await chromium.launch({
      ...(at && existsSync(at)
        ? { executablePath: at }
        : existsSync('/opt/pw-browsers/chromium')
          ? {}
          : { channel: 'chrome' }),
      args: ['--mute-audio'],
    })
    const page = await browser.newPage(),
      errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto(`http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/dev/sound.html`)
    await page.waitForFunction(() => !!window.lab)
    return { page, errors, browser, close }
  } catch (e) {
    await close()
    throw e
  }
}
